# ruff: noqa: B008 - Depends() and Body() in argument defaults are how FastAPI declares inputs
"""Early upload, server side (docs/pending.md SD-6; design: section 7b). Draft, awaiting clinician review.

The phone can create an assessment at the START and send each answer as it is saved. Such an assessment is "in_progress" until
the phone finalizes it. While it is in progress it can only escalate, never clear:

- a red flag is returned and escalated at once, as before;
- the gate result can never be SAFE (store.run_gate holds it at CLARIFY, and the audit log records the held result);
- it cannot be sent to a doctor, and the AI chat does not run on it.

Only an assessment started here is ever "in_progress". Every other one is "not_recorded" and behaves as it always did, which
covers everything uploaded before this and by a phone that uploads at the end. "not_recorded" never means "finished".

Finalizing says "this is everything": the phone sends its current answers and the key of its last context snapshot, and the
server accepts only if it holds exactly the same. Completion is beside the gate output; the gate output format is unchanged.
An unfinished assessment expires 30 days after it starts (D11). Expiry never changes the gate verdict or marks a record complete.
"""

import json
from collections.abc import Callable
from datetime import UTC, datetime, timedelta
from typing import Any

from fastapi import Body, Depends, FastAPI
from sqlalchemy import Connection, Engine, insert, select, update
from sqlalchemy.exc import IntegrityError

from app import db, store, threads
from app.gate import bank_for

IN_PROGRESS, COMPLETE, NOT_RECORDED, EXPIRED = "in_progress", "complete", "not_recorded", "expired"
RETENTION = timedelta(days=30)


def expired(row, at: datetime | None = None) -> bool:
    """Unfinished early uploads expire 30 days after they were started; completed and legacy records do not."""
    if row is None or row["completed_at"] is not None:
        return False
    started = row["started_at"]
    if started.tzinfo is None:
        started = started.replace(tzinfo=UTC)
    at = at or datetime.now(UTC)
    return at >= started + RETENTION


def view(c: Connection, intake_id: str) -> dict[str, Any]:
    row = store.progress_row(c, intake_id)
    if row is None:
        state = NOT_RECORDED
    else:
        state = COMPLETE if row["completed_at"] else EXPIRED if expired(row) else IN_PROGRESS
    return {"intakeId": intake_id, "completion": state, "startedAt": threads.iso(row["started_at"]) if row else None,
            "completedAt": threads.iso(row["completed_at"]) if row else None}


def refuse_if_expired(c: Connection, intake_id: str, error) -> None:
    if expired(store.progress_row(c, intake_id)):
        raise error(410, "INTAKE_EXPIRED", "This unfinished assessment expired after 30 days. Start a new assessment to continue.")


def _same(value: Any) -> str:
    """A value as JSON text, so that true is never taken for 1 or "1"."""
    return json.dumps(value, sort_keys=True, ensure_ascii=False)


def _listed(answers: Any) -> dict[str, tuple[str, str]] | None:
    """The finalize list as {questionId: (value, state)}. None if any part is malformed or a question is listed twice."""
    if not isinstance(answers, list):
        return None
    out: dict[str, tuple[str, str]] = {}
    for item in answers:
        if not (isinstance(item, dict) and set(item) == {"questionId", "value", "state"} and isinstance(item["questionId"], str)
                and isinstance(item["state"], str)) or item["questionId"] in out:
            return None
        out[item["questionId"]] = (_same(item["value"]), item["state"])
    return out


def _latest_context_key(c: Connection, intake_id: str) -> str | None:
    table = db.context_events
    return c.execute(select(table.c.idempotency_key).where(table.c.intake_id == intake_id)
                     .order_by(table.c.seq.desc()).limit(1)).scalar_one_or_none()


def add_routes(app: FastAPI, engine: Engine, *, patient: Callable, current_user: Callable, readable_intake: Callable,
               error: Callable) -> None:

    def start_once(intake_id: str, region: str, content_version: str, user: dict[str, Any]) -> dict[str, Any]:
        with engine.begin() as c:
            intake = store.get_intake(c, intake_id)
            if intake is None:
                store.create_intake(c, intake_id, user["id"], content_version, region)
                c.execute(insert(db.intake_progress).values(intake_id=intake_id, started_at=datetime.now(UTC)))
                return view(c, intake_id)
            if intake["patient_id"] != user["id"]:
                raise error(403, "NOT_YOUR_INTAKE", "This intake does not belong to your account.")
            if intake["region"] != region:
                raise error(409, "REGION_MISMATCH", "This intake was started for a different body region.")
            if store.progress_row(c, intake_id) is None:
                raise error(409, "ALREADY_UPLOADED", "This assessment is already on the server and was not started this way.")
            return view(c, intake_id)  # a retry changes nothing, also after finalizing

    @app.post("/intakes/{intake_id}/start")
    def start(intake_id: str, body: dict[str, Any] = Body(...), user: dict[str, Any] = Depends(patient)) -> dict[str, Any]:
        """Create the server record at the start. `region` is required: nothing here is ever assumed to be the shoulder."""
        region, version = body.get("region"), body.get("contentVersion")
        if set(body) != {"region", "contentVersion"} or not isinstance(region, str) or not isinstance(version, str) \
                or not 0 < len(intake_id.strip()) <= 200:
            raise error(422, "START_MALFORMED", "Send region and contentVersion.")
        bank = bank_for(region)
        if bank is None:
            raise error(422, "REGION_UNSUPPORTED", "The server has no safety questions for this region; nothing was stored.")
        if version != bank.content_version:
            raise error(409, "CONTENT_VERSION_MISMATCH",
                        f"Server safety content for {region} is {bank.content_version}. Update the app.")
        try:
            return start_once(intake_id, region, version, user)
        except IntegrityError:  # two copies arrived together: the second pass finds what the first one committed
            return start_once(intake_id, region, version, user)

    @app.post("/intakes/{intake_id}/finalize")
    def finalize(intake_id: str, body: dict[str, Any] = Body(...), user: dict[str, Any] = Depends(patient)) -> dict[str, Any]:
        """`{answers: [{questionId, value, state}], contextKey}`: the phone's CURRENT answers, and the idempotencyKey of the
        last context snapshot it made (null if it made none). Typed words are never sent here."""
        listed, key = _listed(body.get("answers")), body.get("contextKey")
        if set(body) != {"answers", "contextKey"} or listed is None or not (key is None or isinstance(key, str)):
            raise error(422, "FINALIZE_MALFORMED", "Send answers [{questionId, value, state}] and contextKey.")
        with engine.begin() as c:
            readable_intake(c, intake_id, user)
            row = store.progress_row(c, intake_id)
            if row is None:
                raise error(409, "NOT_STARTED", "This assessment was not started for early upload.")
            refuse_if_expired(c, intake_id, error)
            held = {a["questionId"]: (_same(a.get("value")), a.get("state")) for a in store.current_answers(c, intake_id)}
            if listed != held or key != _latest_context_key(c, intake_id):
                raise error(409, "UPLOAD_INCOMPLETE",
                            "The server does not hold the same answers. Send what is missing, then try again.")
            if row["completed_at"] is None:
                table = db.intake_progress
                c.execute(update(table).where(table.c.intake_id == intake_id, table.c.completed_at.is_(None))
                          .values(completed_at=datetime.now(UTC)))
            gate = store.run_gate(c, intake_id, "finalize")
            if gate["verdict"] == "RED_FLAG":
                threads.escalate_open_thread(c, intake_id, user["id"], gate, {"source": "finalize", "detected": []},
                                             {"finalize": True}, reuse_gate=True)
            return {**view(c, intake_id), "gate": {"verdict": gate["verdict"], "level": gate.get("level")}}

    @app.get("/intakes/{intake_id}/completion")
    def completion(intake_id: str, user: dict[str, Any] = Depends(current_user)) -> dict[str, Any]:
        with engine.connect() as c:
            readable_intake(c, intake_id, user, allow_expired=True)
            return view(c, intake_id)
