# ruff: noqa: B008 - Depends() and Body() in argument defaults are how FastAPI declares inputs
"""Sending a safe or unclear assessment to a doctor (docs/pending.md SD-3). Draft, awaiting clinician review.

"Sent" is a SEPARATE state, kept in case_sends. It is deliberately NOT a thread status: the thread stays `open`, so
- a later red flag escalates exactly as before (threads.escalate only moves an `open` thread);
- the AI chat stays available, and no chat, check-in or matcher reply says "escalated";
- no existing reply gets a value that an older app would refuse.

Sending decides nothing about safety: the gate runs on the stored answers, and a red flag escalates instead of being "sent".
No typed words are accepted when sending, and the server adds no text for the patient (except the fixed referral on a red flag).
A doctor sends at most one reply to a sent case (more messages: SD-11). Which doctor may see and answer it: visibility.py (SD-4).
"""

import re
from collections.abc import Callable
from datetime import UTC, datetime
from typing import Any

from fastapi import Body, Depends, FastAPI
from sqlalchemy import Connection, Engine, func, insert, select, update
from sqlalchemy.exc import IntegrityError

from app import db, followup, store, threads
from app.report import referral_for
from app.visibility import visible_to

NOT_SENT, SENT, REPLIED, ESCALATED = "not_sent", "sent", "replied", "escalated"

# A doctor's 3D annotation on a reply (Taha's decision, 2026-12-05). Same checks as isValidAnnotation in
# mobile/src/chat/annotation.ts. The note is the reply text, so the reply filter still decides what the patient sees.
ANNOTATION_MAX_PINS, ANNOTATION_NOTE_MAX = 8, 280
_ANNOTATION_ID = re.compile(r"[A-Za-z0-9_. ()-]{1,80}")


def annotation_of(body: dict[str, Any], text: Any, error: Callable) -> dict[str, Any] | None:
    """The optional `annotation` of a reply body, as a normalized copy; None when the key is absent.
    A wrong shape, or a note longer than ANNOTATION_NOTE_MAX, is `422 ANNOTATION_MALFORMED`."""
    if "annotation" not in body:
        return None
    a = body["annotation"]
    ids = a.get("structureIds") if isinstance(a, dict) else None
    ok = (isinstance(a, dict) and set(a) == {"layer", "structureIds"} and a["layer"] in ("muscle", "bone")
          and isinstance(ids, list) and 1 <= len(ids) <= ANNOTATION_MAX_PINS
          and all(isinstance(x, str) and _ANNOTATION_ID.fullmatch(x) for x in ids) and len(set(ids)) == len(ids)
          and isinstance(text, str) and len(text) <= ANNOTATION_NOTE_MAX)
    if not ok:
        raise error(422, "ANNOTATION_MALFORMED",
                    f"annotation needs layer (muscle or bone) and 1 to {ANNOTATION_MAX_PINS} different structureIds; "
                    f"an annotated reply is at most {ANNOTATION_NOTE_MAX} characters.")
    return {"structureIds": list(ids), "layer": a["layer"]}


def get_send(c: Connection, intake_id: str):
    return c.execute(select(db.case_sends).where(db.case_sends.c.intake_id == intake_id)).mappings().first()


def state_of(c: Connection, intake_id: str) -> dict[str, Any]:
    """A red flag always wins: once the thread has left `open`, the state is "escalated"."""
    row, thread = get_send(c, intake_id), threads.get_thread(c, intake_id)
    if thread is not None and thread["status"] != threads.OPEN:
        state = ESCALATED
    elif row is None:
        state = NOT_SENT
    else:
        state = REPLIED if row["replied_at"] else SENT
    return {"intakeId": intake_id, "state": state, "sentAt": threads.iso(row["sent_at"]) if row else None,
            "repliedAt": threads.iso(row["replied_at"]) if row else None}


def _escalate_if_red_flag(c: Connection, intake_id: str, patient_id: str, gate: dict[str, Any], source: str) -> None:
    if gate["verdict"] == "RED_FLAG":  # the gate's own verdict; escalating twice changes nothing
        threads.escalate_open_thread(c, intake_id, patient_id, gate, {"source": source, "detected": []}, {"send": True},
                                     reuse_gate=True)


def send_in(c: Connection, intake_id: str, patient_id: str, region: str, error: Callable) -> dict[str, Any]:
    """Send the patient's own assessment inside the caller's transaction. The caller has checked that it is theirs."""
    thread = threads.get_thread(c, intake_id)
    if store.is_unfinished(c, intake_id) and (thread is None or thread["status"] == threads.OPEN):  # SD-6
        raise error(409, "NOT_FINISHED", "Please finish the safety questions before sending.")
    if not store.current_answers(c, intake_id):
        raise error(409, "NOTHING_TO_SEND", "This assessment has no answers on the server yet.")
    gate = store.run_gate(c, intake_id, "case_send")
    _escalate_if_red_flag(c, intake_id, patient_id, gate, "send")
    result = state_of(c, intake_id)
    if result["state"] == NOT_SENT:
        c.execute(insert(db.case_sends).values(intake_id=intake_id, patient_id=patient_id, sent_at=datetime.now(UTC)))
        result = state_of(c, intake_id)
    return {**result, "gate": {"verdict": gate["verdict"], "level": gate.get("level")},
            "message": referral_for(region) if result["state"] == ESCALATED else None}


def add_routes(app: FastAPI, engine: Engine, *, patient: Callable, doctor: Callable, current_user: Callable,
               readable_intake: Callable, error: Callable, whole_number: Callable) -> None:

    def send_once(intake_id: str, user: dict[str, Any]) -> dict[str, Any]:
        with engine.begin() as c:
            region = readable_intake(c, intake_id, user)["region"]
            return send_in(c, intake_id, user["id"], region, error)

    @app.post("/intakes/{intake_id}/send")
    def send(intake_id: str, user: dict[str, Any] = Depends(patient)) -> dict[str, Any]:
        """The patient's own assessment, to a doctor. Safe to repeat: it is sent once. A red flag is never "sent": it escalates."""
        try:
            return send_once(intake_id, user)
        except IntegrityError:  # two copies arrived together: the second pass finds the row the first one committed
            return send_once(intake_id, user)

    @app.get("/intakes/{intake_id}/send")
    def send_state(intake_id: str, user: dict[str, Any] = Depends(current_user)) -> dict[str, Any]:
        with engine.connect() as c:
            readable_intake(c, intake_id, user)
            return state_of(c, intake_id)

    @app.get("/doctor/sent")
    def sent_cases(limit: str | None = None, offset: str | None = None,
                   user: dict[str, Any] = Depends(doctor)) -> dict[str, Any]:
        """Cases patients sent, newest first. `limit` 1 to 200 (default 50), `total` counts all."""
        cap, skip = whole_number(limit, "limit", 1, 200), whole_number(offset, "offset", 0)
        table = db.case_sends
        mine = visible_to(user["id"], table.c.intake_id)
        with engine.connect() as c:
            rows = c.execute(select(table).where(mine).order_by(table.c.sent_at.desc(), table.c.intake_id)
                             .limit(cap or 50).offset(skip or 0)).mappings().all()
            cases = []
            for row in rows:
                verdict = c.execute(select(db.audit_log.c.verdict).where(db.audit_log.c.intake_id == row["intake_id"])
                                    .order_by(db.audit_log.c.id.desc()).limit(1)).scalar_one_or_none()
                cases.append({**state_of(c, row["intake_id"]), "patientId": row["patient_id"],
                              "patientName": threads.patient_name(c, row["patient_id"]),
                              "region": store.intake_region(c, row["intake_id"]), "lastGateVerdict": verdict,
                              **threads.waiting_signal(c, row["intake_id"])})
            return {"cases": cases, "total": c.execute(select(func.count()).select_from(table).where(mine)).scalar_one()}

    @app.post("/doctor/sent/{intake_id}/reply")
    def reply(intake_id: str, body: dict[str, Any] = Body(...), user: dict[str, Any] = Depends(doctor)) -> dict[str, Any]:
        """The doctor's own words, filtered like every approved reply (SD-1). The gate runs first: a red flag escalates."""
        text = body.get("replyText")
        with engine.begin() as c:
            readable_intake(c, intake_id, user)
            row = get_send(c, intake_id)
            if row is None:
                raise error(404, "CASE_NOT_SENT", "The patient has not sent this assessment.")
            if not isinstance(text, str) or not text.strip() or len(text) > threads.MAX_REPLY:
                raise error(422, "REPLY_MALFORMED", f"replyText must be 1 to {threads.MAX_REPLY} characters.")
            annotation = annotation_of(body, text, error)
            gate = store.run_gate(c, intake_id, "sent_case_reply")
            _escalate_if_red_flag(c, intake_id, row["patient_id"], gate, "sent_case_reply")
            escalated = state_of(c, intake_id)["state"] == ESCALATED
            if not escalated:
                reasons = threads.reply_warnings(text)
                if reasons:
                    raise error(422, "REPLY_BLOCKED",
                                f"This reply cannot be sent to a patient ({', '.join(reasons)}). Reword it.")
                claimed = c.execute(update(db.case_sends)
                                    .where(db.case_sends.c.intake_id == intake_id, db.case_sends.c.replied_at.is_(None))
                                    .values(replied_at=datetime.now(UTC), replied_by=user["id"]))
                if claimed.rowcount != 1:
                    raise error(409, "ALREADY_REPLIED", "This case has already been answered.")
                threads.ensure_thread(c, intake_id, row["patient_id"])
                meta: dict[str, Any] = {"sentCase": True, "approvedBy": user["id"]}
                if annotation is not None:
                    meta["annotation"] = annotation
                threads.add_message(c, intake_id, "doctor", "reply", text.strip(), meta)
                store.record_doctor_action(c, intake_id, user["id"], "replied_to_sent_case")
                followup.ensure_after_reply(c, intake_id, user["id"])
            result = state_of(c, intake_id)
        if escalated:  # raised outside the block, so an escalation made just now is saved, not rolled back
            raise error(409, "CASE_ESCALATED", "This case now has a danger sign. Answer it in the escalated thread.")
        return result

    @app.post("/doctor/sent/{intake_id}/followups")
    def follow_up(intake_id: str, body: dict[str, Any] = Body(...), user: dict[str, Any] = Depends(doctor)) -> dict[str, Any]:
        """A further reply to a sent case that already has its first reply. `lastSeenMessageId` is the newest patient message the
        doctor has read: if the patient wrote since, nothing is sent (`409 STALE_THREAD`). The text filter and the gate apply as
        for the first reply. The same lastSeenMessageId and words again store nothing twice."""
        with engine.begin() as c:
            readable_intake(c, intake_id, user)  # who may open the case comes first, before anything about the body
            text, seen = body.get("replyText"), body.get("lastSeenMessageId")
            if set(body) - {"annotation"} != {"replyText", "lastSeenMessageId"} or not isinstance(text, str) or not text.strip() \
                    or len(text) > threads.MAX_REPLY or not isinstance(seen, int) or isinstance(seen, bool) or seen < 0:
                raise error(422, "FOLLOWUP_MALFORMED", f"Send replyText (1 to {threads.MAX_REPLY} characters) and lastSeenMessageId.")
            annotation = annotation_of(body, text, error)
            row = get_send(c, intake_id)
            if row is None:
                raise error(404, "CASE_NOT_SENT", "The patient has not sent this assessment.")
            if row["replied_at"] is None:
                raise error(409, "NO_FIRST_REPLY", "Send the first reply first.")
            if state_of(c, intake_id)["state"] == ESCALATED:
                raise error(409, "CASE_ESCALATED", "This case has a danger sign. Answer it in the escalated thread.")
            if threads.newest_patient_message_id(c, intake_id) > seen:
                raise error(409, "STALE_THREAD", "The patient wrote since you last read the thread. Read it, then reply.")
            reasons = threads.reply_warnings(text)
            if reasons:
                raise error(422, "REPLY_BLOCKED", f"This reply cannot be sent to a patient ({', '.join(reasons)}). Reword it.")
            doctor_messages = [m for m in threads.messages(c, intake_id) if m["role"] == "doctor"]
            last = doctor_messages[-1] if doctor_messages else None
            if last and last["meta"].get("followUp") and last["meta"].get("lastSeen") == seen and last["text"] == text.strip() \
                    and last["meta"].get("annotation") == annotation:
                return state_of(c, intake_id)  # the same reply again: nothing is stored twice
            gate = store.run_gate(c, intake_id, "sent_case_followup")
            _escalate_if_red_flag(c, intake_id, row["patient_id"], gate, "sent_case_followup")
            escalated = state_of(c, intake_id)["state"] == ESCALATED
            if not escalated:
                meta = {"sentCase": True, "followUp": True, "lastSeen": seen, "approvedBy": user["id"]}
                if annotation is not None:
                    meta["annotation"] = annotation
                threads.add_message(c, intake_id, "doctor", "reply", text.strip(), meta)
                store.record_doctor_action(c, intake_id, user["id"], "followed_up_sent_case")
                followup.ensure_after_reply(c, intake_id, user["id"])
            result = state_of(c, intake_id)
        if escalated:  # raised outside the block, so the escalation made just now is saved, not rolled back
            raise error(409, "CASE_ESCALATED", "This case now has a danger sign. Answer it in the escalated thread.")
        return result
