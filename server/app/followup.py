# ruff: noqa: B008 - Depends() and Body() in argument defaults are how FastAPI declares inputs
"""Scheduled follow-up check-ins for a consultation. Draft, awaiting clinician review.

A doctor who has a case may ask the patient to check in again after 24, 48 or 72 hours. A doctor's reply also makes
one due at once (hours=0), so the existing "how are you now?" check-in still follows a reply. This module only records
WHEN a check-in is due and whether it was done. The check-in itself is app/checkin.py: the same fixed questions, the
same gate, the same audit. Nothing here decides, changes or skips a safety result.
"""

from collections.abc import Callable
from datetime import UTC, datetime, timedelta
from typing import Any

from fastapi import Body, Depends, FastAPI
from sqlalchemy import Connection, Engine, insert, select, update

from app import db, store, threads

HOURS = (24, 48, 72)


def _now() -> datetime:
    return datetime.now(UTC)


def _utc(value: datetime) -> datetime:
    return value if value.tzinfo else value.replace(tzinfo=UTC)


def get(c: Connection, intake_id: str):
    return c.execute(select(db.follow_ups).where(db.follow_ups.c.intake_id == intake_id)).mappings().first()


def ensure_after_reply(c: Connection, intake_id: str, doctor_id: str) -> None:
    """A doctor replied: a check-in is due now. An open schedule the doctor set is kept; a completed one starts again,
    so a patient who already checked in is asked again after the next reply."""
    row, now = get(c, intake_id), _now()
    if row is None:
        c.execute(insert(db.follow_ups).values(
            intake_id=intake_id, due_at=now, hours=0, set_by=doctor_id, set_at=now))
    elif row["completed_at"] is not None:
        c.execute(update(db.follow_ups).where(db.follow_ups.c.intake_id == intake_id)
                  .values(due_at=now, hours=0, set_by=doctor_id, set_at=now,
                          completed_at=None, completed_check_in=None))


def schedule(c: Connection, intake_id: str, doctor_id: str, hours: int) -> dict[str, Any]:
    """Set (or replace) the next check-in. Replacing a completed one makes it due again."""
    if hours not in HOURS:
        raise ValueError("hours must be 24, 48 or 72.")
    now = _now()
    if get(c, intake_id) is None:
        c.execute(insert(db.follow_ups).values(
            intake_id=intake_id, due_at=now + timedelta(hours=hours), hours=hours, set_by=doctor_id, set_at=now))
    else:
        c.execute(update(db.follow_ups).where(db.follow_ups.c.intake_id == intake_id)
                  .values(due_at=now + timedelta(hours=hours), hours=hours, set_by=doctor_id, set_at=now,
                          completed_at=None, completed_check_in=None))
    return state(c, intake_id)


def mark_completed(c: Connection, intake_id: str, check_in_client_id: str) -> None:
    """The patient sent a check-in: the due one is done. A check-in with no scheduled row changes nothing."""
    c.execute(update(db.follow_ups)
              .where(db.follow_ups.c.intake_id == intake_id, db.follow_ups.c.completed_at.is_(None))
              .values(completed_at=_now(), completed_check_in=check_in_client_id))


def _last_check_in(c: Connection, intake_id: str) -> dict[str, Any] | None:
    row = c.execute(select(db.check_ins).where(db.check_ins.c.intake_id == intake_id)
                    .order_by(db.check_ins.c.id.desc()).limit(1)).mappings().first()
    if row is None:
        return None
    return {"checkInId": row["client_id"], "status": row["status"], "gateVerdict": row["gate_verdict"],
            "at": threads.iso(row["created_at"])}


def state(c: Connection, intake_id: str) -> dict[str, Any]:
    """What the phone needs: whether a check-in is scheduled, whether it is due, and the last check-in."""
    row, last = get(c, intake_id), _last_check_in(c, intake_id)
    if row is None:
        return {"intakeId": intake_id, "scheduled": False, "due": False, "dueAt": None, "hours": None,
                "completedAt": None, "lastCheckIn": last}
    due = row["completed_at"] is None and _now() >= _utc(row["due_at"])
    return {"intakeId": intake_id, "scheduled": True, "due": due, "dueAt": threads.iso(row["due_at"]),
            "hours": row["hours"], "completedAt": threads.iso(row["completed_at"]), "lastCheckIn": last}


def summary(c: Connection, patient_id: str) -> list[dict[str, Any]]:
    """Every scheduled follow-up of this patient's intakes, for the My Care list."""
    ids = c.execute(select(db.follow_ups.c.intake_id)
                    .join(db.intakes, db.intakes.c.id == db.follow_ups.c.intake_id)
                    .where(db.intakes.c.patient_id == patient_id)).scalars().all()
    return [state(c, intake_id) for intake_id in ids]


# ---------------------------------------------------------------- routes


def add_routes(app: FastAPI, engine: Engine, *, patient: Callable, doctor: Callable, current_user: Callable,
               readable_intake: Callable, error: Callable, case_state: Callable) -> None:
    @app.get("/intakes/{intake_id}/follow-up")
    def get_follow_up(intake_id: str, user: dict[str, Any] = Depends(current_user)) -> dict[str, Any]:
        """The scheduled check-in of this intake. The patient reads their own; a doctor reads any."""
        with engine.connect() as c:
            readable_intake(c, intake_id, user)
            return state(c, intake_id)

    @app.get("/follow-ups/summary")
    def follow_up_summary(user: dict[str, Any] = Depends(patient)) -> dict[str, Any]:
        """Every follow-up of the patient's own assessments, for the My Care badge."""
        with engine.connect() as c:
            return {"followUps": summary(c, user["id"])}

    @app.post("/doctor/threads/{intake_id}/follow-up")
    def schedule_follow_up(intake_id: str, body: dict[str, Any] = Body(...),
                           user: dict[str, Any] = Depends(doctor)) -> dict[str, Any]:
        """A doctor asks the patient to check in again after 24, 48 or 72 hours. Only a case the patient sent."""
        with engine.begin() as c:
            readable_intake(c, intake_id, user)
            hours = body.get("hours")
            if not isinstance(hours, int) or isinstance(hours, bool) or hours not in HOURS:
                raise error(422, "FOLLOWUP_MALFORMED", "hours must be 24, 48 or 72.")
            case = case_state(c, intake_id)["state"]
            if case == "not_sent":
                raise error(409, "CASE_NOT_SENT", "The patient has not sent this assessment.")
            if case == "escalated":
                raise error(409, "CASE_ESCALATED", "This case has a danger sign. Answer it in the escalated conversation.")
            result = schedule(c, intake_id, user["id"], hours)
            store.record_doctor_action(c, intake_id, user["id"], "scheduled_followup")
            return result
