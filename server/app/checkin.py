# ruff: noqa: B008 - Depends() and Body() in argument defaults are how FastAPI declares inputs
"""Follow-up check-in: "how are you now?" Draft, awaiting clinician review.

The patient says better / same / worse and re-answers the fixed safety questions. Every answer goes through
the SAME answer store and the SAME gate (store.run_gate) as the app's own answers, so there is no second
safety path. A free-text note is read by the same phrase detector as chat: a danger in it is saved as a
danger answer and, written last, wins over an explicit "no".

A RED_FLAG escalates the chat thread (once) exactly as in chat. A later check-in that says "no" does not
undo an escalation: a thread only moves forward, and the doctor decides.

Timing (when a check-in is offered, how often) is a clinical decision for Zaid and the doctor, so the server
does not limit it. Replies are fixed sentences.
"""

from collections.abc import Callable
from typing import Any

from fastapi import Body, Depends, FastAPI
from sqlalchemy import Connection, Engine, insert, select

from app import db, phrase_detector, store, threads
from app.gate import CONTENT_VERSION, QUESTIONS, is_valid_answer
from app.report import REFERRAL
from app.session_gate import CANONICAL_IDS
from app.text_filter import safe_patient_text

STATUSES = ("better", "same", "worse")
MAX_NOTE = 1000
MAX_ANSWERS = 30
# The questions the app should re-ask at a check-in: the always-asked hard stops.
ASK_AGAIN = [q["questionId"] for q in QUESTIONS if q["tier"] == "hardStop" and q["required"]]

FINISH = "Please answer the safety questions again so we can check how you are."
WORSE = "Since you feel worse, please talk to a doctor about your shoulder."
FINE = "Thank you. Keep moving only as far as comfortable, and talk to a doctor if it gets worse."


def problems(body: Any) -> list[str]:
    """Why a check-in request cannot be accepted (empty list means fine)."""
    if not isinstance(body, dict):
        return ["The body must be an object."]
    out = []
    client_id = body.get("checkInId")
    if not isinstance(client_id, str) or not 0 < len(client_id.strip()) <= 100:
        out.append("checkInId is required (1 to 100 characters).")
    if body.get("status") not in STATUSES:
        out.append("status must be better, same or worse.")
    note = body.get("note", "")
    if not isinstance(note, str) or len(note) > MAX_NOTE:
        out.append(f"note must be text of at most {MAX_NOTE} characters.")
    answers = body.get("answers", [])
    if not isinstance(answers, list) or len(answers) > MAX_ANSWERS:
        out.append(f"answers must be a list of at most {MAX_ANSWERS} answers.")
    else:
        ids = [a.get("questionId") if isinstance(a, dict) else None for a in answers]
        if any(i not in CANONICAL_IDS for i in ids):
            out.append("Every answer must be for a canonical safety question.")
        elif len(set(ids)) != len(ids):
            out.append("Each question can be answered once per check-in.")
        elif not all(is_valid_answer(a) for a in answers):
            out.append("Every answer must be valid for its question.")
    return out


def _message(gate: dict[str, Any], status: str) -> str:
    if gate["verdict"] == "RED_FLAG":
        return REFERRAL
    if gate["verdict"] == "CLARIFY":
        return FINISH
    return WORSE if status == "worse" else FINE


def _find(c: Connection, intake_id: str, client_id: str) -> dict[str, Any] | None:
    row = c.execute(select(db.check_ins).where(
        db.check_ins.c.intake_id == intake_id, db.check_ins.c.client_id == client_id)).mappings().first()
    return dict(row) if row else None


def check_ins(c: Connection, intake_id: str) -> list[dict[str, Any]]:
    """Every check-in for the intake, oldest first."""
    return [
        {"id": r["id"], "checkInId": r["client_id"], "status": r["status"], "note": r["note"],
         "gateVerdict": r["gate_verdict"], "at": threads.iso(r["created_at"])}
        for r in c.execute(select(db.check_ins).where(db.check_ins.c.intake_id == intake_id)
                           .order_by(db.check_ins.c.id)).mappings()
    ]


def _escalate_if_open(c: Connection, intake_id: str, patient_id: str, gate: dict[str, Any], trigger: dict[str, Any]) -> str:
    """Escalate the chat thread once, exactly as chat does. Returns the thread status."""
    thread = threads.ensure_thread(c, intake_id, patient_id)
    if thread["status"] == threads.OPEN:
        reason = {"verdict": gate["verdict"], "level": gate.get("level"),
                  "firedRules": [r["ruleId"] for r in gate["firedRules"]], "trigger": trigger}
        if threads.escalate(c, intake_id, reason):
            soap, reply = threads.build_soap(c, intake_id, threads.get_thread(c, intake_id))  # type: ignore[arg-type]
            threads.add_draft(c, intake_id, "ai", "draft", soap, reply)
            threads.add_message(c, intake_id, "assistant", "escalation", REFERRAL, {"gate": gate["verdict"], "checkIn": True})
    return threads.get_thread(c, intake_id)["status"]  # type: ignore[index]


def handle_check_in(c: Connection, intake_id: str, patient_id: str, body: dict[str, Any]) -> dict[str, Any]:
    client_id, status, note = body["checkInId"].strip(), body["status"], body.get("note", "")
    answers = body.get("answers", [])
    request = store.request_hash({"checkInId": client_id, "status": status, "note": note, "answers": answers})

    previous = _find(c, intake_id, client_id)
    if previous is not None:  # the app retried: same result, nothing stored twice
        if previous["request_hash"] != request:
            raise ValueError("checkInId was already used for a different check-in.")
        gate = store.run_gate(c, intake_id, "check_in_retry")
        thread = threads.get_thread(c, intake_id)
        return _result("duplicate", client_id, status, gate, thread["status"] if thread else threads.OPEN, answers)

    for answer in answers:  # the patient's own answers, stored exactly like /sync/answers
        store.add_answer_event(c, {
            "idempotencyKey": f"checkin-{intake_id}-{client_id}-{answer['questionId']}",
            "intakeId": intake_id, "contentVersion": CONTENT_VERSION, "answer": answer})
    hits = phrase_detector.detect(note)  # danger in the note: saved last, so it wins over an explicit "no"
    for hit in hits:
        store.add_answer_event(c, {
            "idempotencyKey": f"checkin-{intake_id}-{client_id}-note-{hit.question_id}",
            "intakeId": intake_id, "contentVersion": CONTENT_VERSION,
            "answer": {"questionId": hit.question_id, "type": next(q["type"] for q in QUESTIONS if q["questionId"] == hit.question_id),
                       "value": hit.value, "state": "answered"}})

    gate = store.run_gate(c, intake_id, "check_in")  # the same gate, audited
    c.execute(insert(db.check_ins).values(
        intake_id=intake_id, client_id=client_id, status=status, note=note, request_hash=request,
        gate_verdict=gate["verdict"]))
    thread_status = (_escalate_if_open(c, intake_id, patient_id, gate, {"checkIn": client_id, "detected": [h.question_id for h in hits]})
                     if gate["verdict"] == "RED_FLAG" else (threads.get_thread(c, intake_id) or {"status": threads.OPEN})["status"])
    return _result("stored", client_id, status, gate, thread_status, answers)


def _result(outcome: str, client_id: str, status: str, gate: dict[str, Any], thread_status: str,
            answers: list[dict[str, Any]]) -> dict[str, Any]:
    answered = {a["questionId"] for a in answers}
    return {
        "status": outcome,
        "checkInId": client_id,
        "gate": {"verdict": gate["verdict"], "level": gate.get("level")},
        "escalated": thread_status != threads.OPEN,
        "threadStatus": thread_status,
        "message": safe_patient_text(_message(gate, status)),
        "askAgain": [q for q in ASK_AGAIN if q not in answered],
    }



# ---------------------------------------------------------------- routes


def add_routes(app: FastAPI, engine: Engine, *, patient: Callable, current_user: Callable,
               readable_intake: Callable, error: Callable) -> None:
    @app.post("/intakes/{intake_id}/check-in")
    def post_check_in(intake_id: str, body: dict[str, Any] = Body(...), user: dict[str, Any] = Depends(patient)) -> dict[str, Any]:
        """A follow-up check-in. Its answers and the gate run are the same as for any other answer."""
        issues = problems(body)
        if issues:
            raise error(422, "CHECKIN_MALFORMED", " ".join(issues))
        with engine.begin() as c:
            readable_intake(c, intake_id, user)
            try:
                return handle_check_in(c, intake_id, user["id"], body)
            except ValueError as conflict:
                raise error(409, "IDEMPOTENCY_KEY_REUSED", str(conflict)) from conflict

    @app.get("/intakes/{intake_id}/check-ins")
    def list_check_ins(intake_id: str, user: dict[str, Any] = Depends(current_user)) -> dict[str, Any]:
        """Every check-in, oldest first. The patient reads their own; a doctor reads any."""
        with engine.begin() as c:
            readable_intake(c, intake_id, user)
            if user["role"] == "doctor":
                store.record_doctor_action(c, intake_id, user["id"], "viewed_check_ins")
            return {"intakeId": intake_id, "checkIns": check_ins(c, intake_id)}
