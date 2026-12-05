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

from app import db, followup, phrase_detector, store, threads
from app.gate import Bank, bank_for, is_valid_answer
from app.report import referral_for
from app.session_gate import canonical_ids
from app.text_filter import fallback_for, safe_patient_text

STATUSES = ("better", "same", "worse")
MAX_NOTE = 1000
MAX_ANSWERS = 30


def ask_again_for(bank: Bank) -> list[str]:
    """The questions the app should re-ask at a check-in: the always-asked hard stops of the intake's own bank."""
    return [q["questionId"] for q in bank.questions if q["tier"] == "hardStop" and q["required"]]


ASK_AGAIN = ask_again_for(bank_for("shoulder"))  # the shoulder's list, kept by this name

FINISH = "Please answer the safety questions again so we can check how you are."
WORSE = "Since you feel worse, please talk to a doctor about your shoulder."
WORSE_GENERIC = "Since you feel worse, please talk to a doctor about this area."
FINE = "Thank you. Keep moving only as far as comfortable, and talk to a doctor if it gets worse."


def problems(body: Any, bank: Bank | None = None) -> list[str]:
    """Why a check-in request cannot be accepted (empty list means fine).

    With no bank only the shape of the request is checked; with the intake's bank each answer must also be for one of THAT bank's questions
    and valid for it (a shoulder answer is not a knee answer).
    """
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
        known = canonical_ids(bank or bank_for("shoulder"))
        if bank is not None and any(i not in known for i in ids):
            out.append("Every answer must be for a canonical safety question.")
        elif len(set(map(str, ids))) != len(ids):
            out.append("Each question can be answered once per check-in.")
        elif bank is not None and not all(is_valid_answer(a, bank) for a in answers):
            out.append("Every answer must be valid for its question.")
    return out


def _message(gate: dict[str, Any], status: str, region: str = "shoulder") -> str:
    if gate["verdict"] == "RED_FLAG":
        return referral_for(region)
    if gate["verdict"] == "CLARIFY":
        return FINISH
    return (WORSE if region == "shoulder" else WORSE_GENERIC) if status == "worse" else FINE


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


def handle_check_in(c: Connection, intake_id: str, patient_id: str, body: dict[str, Any]) -> dict[str, Any]:
    client_id, status, note = body["checkInId"].strip(), body["status"], body.get("note", "")
    answers = body.get("answers", [])
    region = store.intake_region(c, intake_id)  # the intake's own region: its bank, its phrases, its wording
    bank = bank_for(region)
    if bank is None:  # cannot happen through the route (it refuses a region with no bank); never judged by another region's bank
        raise ValueError("this intake has no safety bank")
    request = store.request_hash({"checkInId": client_id, "status": status, "note": note, "answers": answers})

    previous = _find(c, intake_id, client_id)
    if previous is not None:  # the app retried: same result, nothing stored twice
        if previous["request_hash"] != request:
            raise ValueError("checkInId was already used for a different check-in.")
        gate = store.run_gate(c, intake_id, "check_in_retry")
        thread = threads.get_thread(c, intake_id)
        return _result("duplicate", client_id, status, gate, thread["status"] if thread else threads.OPEN, answers, region=region)

    for answer in answers:  # the patient's own answers, stored exactly like /sync/answers
        store.add_answer_event(c, {
            "idempotencyKey": f"checkin-{intake_id}-{client_id}-{answer['questionId']}",
            "intakeId": intake_id, "contentVersion": bank.content_version, "answer": answer})
    hits = phrase_detector.detect(note, region)  # danger in the note: recorded and opens the fixed question; never an answer (formats v3)
    opened = store.record_detector_hits(c, intake_id, "check_in", client_id, hits)

    gate = store.run_gate(c, intake_id, "check_in")  # the same gate, audited
    c.execute(insert(db.check_ins).values(
        intake_id=intake_id, client_id=client_id, status=status, note=note, request_hash=request,
        gate_verdict=gate["verdict"]))
    followup.mark_completed(c, intake_id, client_id)  # the scheduled follow-up, if any, is done
    # a new danger sign on a case already flagged; before the first escalation below, so that one is not counted twice
    threads.note_new_danger(c, intake_id, gate, {"checkIn": client_id, "detected": opened},
                            entered={a["questionId"] for a in answers}, typed=bool(opened))
    thread_status = (threads.escalate_open_thread(c, intake_id, patient_id, gate, {"checkIn": client_id, "detected": opened}, {"checkIn": True})
                     if gate["verdict"] == "RED_FLAG" else (threads.get_thread(c, intake_id) or {"status": threads.OPEN})["status"])
    return _result("stored", client_id, status, gate, thread_status, answers, opened, region)


def _result(outcome: str, client_id: str, status: str, gate: dict[str, Any], thread_status: str,
            answers: list[dict[str, Any]], opened: list[str] | None = None, region: str = "shoulder") -> dict[str, Any]:
    answered = {a["questionId"] for a in answers}
    ask_again = ask_again_for(bank_for(region))
    return {
        "status": outcome,
        "checkInId": client_id,
        "gate": {"verdict": gate["verdict"], "level": gate.get("level")},
        "escalated": thread_status != threads.OPEN,
        "threadStatus": thread_status,
        "message": safe_patient_text(_message(gate, status, region), fallback_for(region)),
        # a question the note opened is asked again even if this check-in also ticked "no" for it; the hit came after
        "askAgain": [*(opened or []), *(q for q in ask_again if q not in answered and q not in (opened or []))],
    }



# ---------------------------------------------------------------- routes


def add_routes(app: FastAPI, engine: Engine, *, patient: Callable, current_user: Callable,
               readable_intake: Callable, error: Callable) -> None:
    @app.post("/intakes/{intake_id}/check-in")
    def post_check_in(intake_id: str, body: dict[str, Any] = Body(...), user: dict[str, Any] = Depends(patient)) -> dict[str, Any]:
        """A follow-up check-in. Its answers and the gate run are the same as for any other answer."""
        issues = problems(body)  # the shape first: a malformed request is a 422 before anything is looked up
        if issues:
            raise error(422, "CHECKIN_MALFORMED", " ".join(issues))
        with engine.begin() as c:
            intake = readable_intake(c, intake_id, user)
            region = intake.get("region", store.DEFAULT_REGION)
            bank = bank_for(region)
            if bank is None or not phrase_detector.supports(region):  # no bank, or nothing to catch a typed danger in the note: stay off
                raise error(409, "REGION_NOT_ENABLED", store.NO_PHRASE_LIST_MESSAGE)
            issues = problems(body, bank)  # then the answers against the intake's OWN bank
            if issues:
                raise error(422, "CHECKIN_MALFORMED", " ".join(issues))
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
