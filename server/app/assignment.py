# ruff: noqa: B008 - Depends() and Body() in argument defaults are how FastAPI declares inputs
"""The patient chooses a doctor, or any available doctor, and a doctor takes an offered case (docs/pending.md SD-4).

Draft, awaiting clinician review. The access rule itself is in visibility.py.

- Choosing also sends the assessment (SD-3), in the same transaction, so one acknowledged call means the server has the case
  for that choice. The gate runs first: a red flag escalates and is never "sent".
- A chosen doctor cannot be changed. "Any available doctor" can be narrowed to one doctor until somebody takes the case.
- Only a listed, available demo doctor can be chosen or can take a case (doctors.py). Refusals are made BEFORE the gate runs,
  so a refusal never rolls back a gate run and its audit row.
- Only the assigned doctor can Acknowledge, and only a case with a danger sign waiting for a reply (visibility.py).
- A doctor can take a case ONLY if the patient asked for any available doctor. So no doctor can take a red flag nobody has
  made a choice about and hide it from the others.
- The patient is never told which account took an "any" case.
"""

from collections.abc import Callable
from datetime import datetime
from typing import Any

from fastapi import Body, Depends, FastAPI
from sqlalchemy import Connection, Engine, insert, select, update
from sqlalchemy.exc import IntegrityError

from app import case_send, db, doctors, store, threads, visibility

ANY, DOCTOR = "any", "doctor"


def get_assignment(c: Connection, intake_id: str):
    return c.execute(select(db.case_assignments).where(db.case_assignments.c.intake_id == intake_id)).mappings().first()


def view(c: Connection, intake_id: str, user: dict[str, Any]) -> dict[str, Any]:
    """`choice` is what the patient picked: null, "any" or "doctor". `doctorId` is set only when they picked one."""
    row = get_assignment(c, intake_id)
    choice = row["choice"] if row else None
    out = {"intakeId": intake_id, "choice": choice, "doctorId": row["doctor_id"] if choice == DOCTOR else None}
    if user["role"] == "doctor":
        out["assignedToYou"] = row is not None and row["doctor_id"] == user["id"]
        # Keep the action button consistent with the same availability check enforced by POST /take.
        # Otherwise an unavailable demo doctor sees a Take action that the server must reject.
        out["canTake"] = choice == ANY and row["doctor_id"] is None and doctors.is_available(c, user["id"])
        thread = threads.get_thread(c, intake_id)
        waiting = thread is not None and thread["status"] == threads.ESCALATED
        out["acknowledgedAt"] = threads.iso(row["acknowledged_at"]) if row else None
        out["canAcknowledge"] = waiting and out["assignedToYou"] and row["acknowledged_at"] is None
        out["openToAll"] = row is not None and row["opened_to_all_at"] is not None
    return out


def _same_choice(row, doctor_id: str | None) -> bool:
    if doctor_id is None:
        return row["choice"] == ANY
    return row["choice"] == DOCTOR and row["doctor_id"] == doctor_id


def _clock_at_assignment(c: Connection, intake_id: str, at: datetime) -> datetime | None:
    """A case already waiting with a danger sign: its first clock starts now, the later of the sign and the assignment."""
    thread = threads.get_thread(c, intake_id)
    return at if thread is not None and thread["status"] == threads.ESCALATED else None


def add_routes(app: FastAPI, engine: Engine, *, patient: Callable, doctor: Callable, current_user: Callable,
               readable_intake: Callable, error: Callable) -> None:

    def record_choice(c: Connection, intake_id: str, patient_id: str, doctor_id: str | None) -> None:
        table, now = db.case_assignments, visibility.now()
        choice = DOCTOR if doctor_id else ANY
        row = get_assignment(c, intake_id)
        clock = _clock_at_assignment(c, intake_id, now) if doctor_id else None
        if row is None:
            c.execute(insert(table).values(intake_id=intake_id, patient_id=patient_id, choice=choice, doctor_id=doctor_id,
                                           chosen_at=now, assigned_at=now if doctor_id else None, clock_from=clock))
            return
        if _same_choice(row, doctor_id):
            return  # a retry changes nothing
        if row["choice"] == ANY and doctor_id:
            claimed = c.execute(update(table).where(table.c.intake_id == intake_id, table.c.doctor_id.is_(None))
                                .values(choice=DOCTOR, doctor_id=doctor_id, chosen_at=now, assigned_at=now, clock_from=clock))
            if claimed.rowcount == 1:
                return
        raise cannot_change()

    def cannot_change():
        return error(409, "ALREADY_ASSIGNED", "This assessment already has a doctor. The choice cannot be changed.")

    def refuse_choice(c: Connection, intake_id: str, doctor_id: str | None) -> None:
        """The refusals, made before anything is written."""
        row = get_assignment(c, intake_id)
        if row is not None:
            if _same_choice(row, doctor_id):
                return  # a retry, even if the doctor has become unavailable since
            if row["choice"] != ANY or doctor_id is None or row["doctor_id"] is not None:
                raise cannot_change()
        if doctor_id is not None:
            found = doctors.entry(c, doctor_id)
            if found is None:
                raise error(422, "DOCTOR_UNKNOWN", "No doctor with this id in the list.")
            if not found["available"]:
                raise error(409, "DOCTOR_UNAVAILABLE", "This doctor is not available. Choose another.")

    def assign_once(intake_id: str, doctor_id: str | None, user: dict[str, Any]) -> dict[str, Any]:
        with engine.begin() as c:
            region = readable_intake(c, intake_id, user)["region"]
            refuse_choice(c, intake_id, doctor_id)
            sent = case_send.send_in(c, intake_id, user["id"], region, error)
            record_choice(c, intake_id, user["id"], doctor_id)  # a refusal here also undoes the send above
            return {**sent, **view(c, intake_id, user)}

    @app.post("/intakes/{intake_id}/assignment")
    def assign(intake_id: str, body: dict[str, Any] = Body(...), user: dict[str, Any] = Depends(patient)) -> dict[str, Any]:
        """`{"doctorId": "..."}` for one doctor, `{"doctorId": null}` for any available doctor. The key must be there."""
        doctor_id = body.get("doctorId")
        if set(body) != {"doctorId"} or not (doctor_id is None or (isinstance(doctor_id, str) and 0 < len(doctor_id) <= 100)):
            raise error(422, "ASSIGNMENT_MALFORMED", 'Send {"doctorId": "..."} or {"doctorId": null}.')
        try:
            return assign_once(intake_id, doctor_id, user)
        except IntegrityError:  # two copies arrived together: the second pass sees what the first one committed
            return assign_once(intake_id, doctor_id, user)

    @app.get("/intakes/{intake_id}/assignment")
    def read_assignment(intake_id: str, user: dict[str, Any] = Depends(current_user)) -> dict[str, Any]:
        with engine.connect() as c:
            readable_intake(c, intake_id, user)
            return view(c, intake_id, user)

    @app.post("/doctor/cases/{intake_id}/take")
    def take(intake_id: str, user: dict[str, Any] = Depends(doctor)) -> dict[str, Any]:
        """Take a case offered to any available doctor. One doctor wins; after that the others cannot open it."""
        table = db.case_assignments
        with engine.begin() as c:
            readable_intake(c, intake_id, user)  # refuses a case another doctor already holds
            row = get_assignment(c, intake_id)
            if row is not None and row["doctor_id"] == user["id"]:
                return view(c, intake_id, user)
            if row is None or row["choice"] != ANY:
                raise error(409, "NOT_OFFERED", "The patient has not asked for any available doctor.")
            if not doctors.is_available(c, user["id"]):
                raise error(409, "DOCTOR_UNAVAILABLE", "Only an available demo doctor can take a case.")
            at = visibility.now()
            claimed = c.execute(update(table).where(table.c.intake_id == intake_id, table.c.doctor_id.is_(None))
                                .values(doctor_id=user["id"], assigned_at=at, clock_from=_clock_at_assignment(c, intake_id, at)))
            if claimed.rowcount != 1:
                raise error(409, "ALREADY_TAKEN", "Another doctor has taken this case.")
            store.record_doctor_action(c, intake_id, user["id"], "took_case")
            return view(c, intake_id, user)

    @app.post("/doctor/cases/{intake_id}/acknowledge")
    def acknowledge(intake_id: str, user: dict[str, Any] = Depends(doctor)) -> dict[str, Any]:
        """The assigned doctor's own tap on a case with a danger sign. Opening or listing a case never does this.
        It is not a reply, and it does not hide a case that has already been shown to every doctor."""
        table = db.case_assignments
        with engine.begin() as c:
            readable_intake(c, intake_id, user)
            row = get_assignment(c, intake_id)
            if row is None or row["doctor_id"] != user["id"]:
                raise error(409, "NOT_ASSIGNED_TO_YOU", "Only the assigned doctor can acknowledge this case.")
            thread = threads.get_thread(c, intake_id)
            if thread is None or thread["status"] != threads.ESCALATED:
                raise error(409, "NOTHING_TO_ACKNOWLEDGE", "This case has no danger sign waiting for a reply.")
            if row["acknowledged_at"] is None:  # a second tap changes nothing
                at = visibility.now()
                c.execute(update(table).where(table.c.intake_id == intake_id, table.c.acknowledged_at.is_(None))
                          .values(acknowledged_at=at, first_acknowledged_at=row["first_acknowledged_at"] or at))
                store.record_doctor_action(c, intake_id, user["id"], "acknowledged_case")
            return view(c, intake_id, user)
