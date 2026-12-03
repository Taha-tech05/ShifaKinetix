"""Patient chat: one message in, one safe reply out. Draft, awaiting clinician review.

For every patient message, in this order:

  1. store the message (append-only);
  2. run the phrase detector BEFORE any model; a hit is recorded (append-only) and is NOT an answer (shared/formats.md,
     version 3): it opens the matching fixed question, which the gate sees as "not sure" until the patient answers it;
  3. if the thread is already escalated: record the evidence and re-run the gate (audited), but
     generate NOTHING new: a fixed notice only. No agent, no model, no suggestions;
  4. otherwise run the supervisor agent. Its gate runs first and again after every tool, and every
     gate run is written to the audit log;
  5. a RED_FLAG escalates the thread once: fixed referral text, an AI draft for the doctor, and the
     whole history is kept.

Replies are fixed sentences or the question bank's own wording, then passed through the patient text
filter. The language model (if one is configured) can only pick the next tool; it never writes a reply.
"""

import json
from datetime import UTC, datetime, timedelta
from typing import Any

from sqlalchemy import Connection, func, select

from app import case_send, db, phrase_detector, store, threads
from app.agent import build_agent, run_turn
from app.gate import QUESTIONS, bank_for
from app.report import REFERRAL, referral_for, unclear_for  # noqa: F401 - REFERRAL is still read as chat.REFERRAL
from app.text_filter import fallback_for, safe_patient_text

MAX_TEXT = phrase_detector.MAX_TEXT
NOTICE = (
    "A doctor has been asked to look at your messages. Please wait for their reply, "
    "and seek urgent care if you feel worse."
)
FINISH_FIRST = "Please finish the safety questions before continuing."
DOCTOR_MESSAGE_NOTICE = ("Your message was saved. A doctor may read it late, or not at all. If you need help now, do not wait: "
                         "see a doctor or call Rescue 1122.")  # draft wording (docs/review/sd11-messages.md), awaiting approval
MESSAGES_PER_HOUR = 30  # a storage and abuse guard for messages to a doctor, not a medical value
DOCTOR_MESSAGE_MAX = 1000  # characters in one message to a doctor: software policy, not a medical value (DEC-9)


def at_emergency_level(thread: dict[str, Any] | None) -> bool:
    """True when the thread was escalated at the Emergency care level. No message box is offered there."""
    return thread is not None and thread["status"] != threads.OPEN and (thread["escalation"] or {}).get("level") == "EMERGENCY"


class NotSent(Exception):
    """A message to the doctor on a case that was not sent to one."""


class RateLimited(Exception):
    """Too many messages in the last hour."""


class LanguageNotEnabled(Exception):
    """A message to the doctor in a language whose phrase list is not ready (phrase_detector.READY_LANGUAGES)."""


class EmergencyCare(Exception):
    """A message to the doctor on a thread escalated at the Emergency care level: the only action there is to call 1122."""


class MessageIdReused(Exception):
    """The same clientMessageId arrived with other words."""


NOTED = "Thank you, I have noted that. Please continue in the app, and talk to a doctor if you are worried."
NEXT_MOVEMENT = "Next, please try the guided movement shown in the app. Move only as far as comfortable. Stop if pain is sharp or severe."
_WORDING = {q["questionId"]: q for q in QUESTIONS}  # the shoulder bank (kept by this name); another region reads its own: _wording_for


def _wording_for(region: str) -> dict[str, Any]:
    """The question wording of the intake's own bank. A region with no bank has none (and never gets the shoulder's)."""
    bank = bank_for(region)
    return bank.by_id if bank else {}


def _reply_text(state: dict[str, Any], region: str = "shoulder") -> str:
    """The patient-visible reply for what the agent says should happen next. Always fixed text."""
    pending = state.get("pending") or {}
    action = pending.get("action")
    if action == "ask_question":
        question = _wording_for(region)[pending["questionId"]]
        return (question.get("clarification") if pending.get("clarification") else None) or question["wording"]
    if action == "ask_movement":
        return NEXT_MOVEMENT
    if action == "unclear":
        return unclear_for(region)
    if action == "show_report":
        patient = state["report"]["patient"]
        muscles = ", ".join(m.replace("_", " ") for m in patient["musclesThatMayBeInvolved"])
        return f"{patient['guidance']} Muscles that may be involved: {muscles}." if muscles else patient["guidance"]
    return NOTED


def _patient_reply(state: dict[str, Any], region: str = "shoulder") -> str:
    """What the patient reads. A question's own wording (and its clarification) comes verbatim from the question bank: fixed,
    reviewed content that the phone shows without any filter, so the chat shows it the same way. Everything else is filtered."""
    text = _reply_text(state, region)
    return text if (state.get("pending") or {}).get("action") == "ask_question" else safe_patient_text(text, fallback_for(region))


def _open_question(c: Connection, intake_id: str, state: dict[str, Any], opened: list[str]) -> None:
    """A question a phrase hit opened is asked straight away, in the question bank's own wording, until the patient answers it."""
    waiting = store.open_detector_questions(c, intake_id)
    pending = state.get("pending") or {}
    if not waiting or (pending.get("action") == "ask_question" and pending.get("questionId") in waiting):
        return
    first = next((q for q in opened if q in waiting), min(waiting))
    state["pending"] = {"action": "ask_question", "questionId": first, "clarification": False}


def _escalate(c: Connection, intake_id: str, thread: dict[str, Any], gate: dict[str, Any], message_id: int,
              hits: list[phrase_detector.Hit], region: str = "shoulder") -> str:
    """Escalate once: mark the thread and make the AI draft for the doctor. History is never touched."""
    trigger = {"messageId": message_id, "detected": [h.question_id for h in hits]}
    reason = {"verdict": gate["verdict"], "level": gate.get("level"),
              "firedRules": [r["ruleId"] for r in gate["firedRules"]], "trigger": trigger}
    if threads.escalate(c, intake_id, reason):
        soap, reply = threads.build_soap(c, intake_id, threads.get_thread(c, intake_id))  # type: ignore[arg-type]
        threads.add_draft(c, intake_id, "ai", "draft", soap, reply)
    return referral_for(region)


def handle_patient_message(c: Connection, intake_id: str, patient_id: str, text: str, lang: str | None = None,
                           extra: dict[str, Any] | None = None) -> dict[str, Any]:
    thread = threads.ensure_thread(c, intake_id, patient_id)
    message_id = threads.add_message(c, intake_id, "patient", "message", text, {**({"lang": lang} if lang else {}), **(extra or {})})
    region = store.intake_region(c, intake_id)  # the intake's own region: its bank, its phrases, its movements, its wording
    hits = phrase_detector.detect(text, region)
    written = store.record_detector_hits(c, intake_id, "chat", message_id, hits)  # recorded, never saved as an answer

    if thread["status"] != threads.OPEN:  # escalated: evidence and audit continue, new AI content does not
        gate = store.run_gate(c, intake_id, "chat_message_after_escalation")
        if hits and threads.note_new_danger(c, intake_id, gate, {"messageId": message_id, "detected": written}, typed=True,
                                            tell_patient=False):  # a new danger sign after a doctor's reply
            reply = safe_patient_text(referral_for(region), fallback_for(region))
            threads.add_message(c, intake_id, "assistant", "escalation", reply, {"gate": gate["verdict"]})
            return _result(threads.ESCALATED, reply, "escalation", gate, {"action": "escalate", "message": reply}, written)
        if gate["verdict"] == "RED_FLAG" and threads.first_message_since_upload_escalation(c, intake_id):
            # An upload escalated the thread before the patient wrote anything: their first message gets the same fixed
            # referral reply as an escalation made by chat (the phone relies on this reply). Still no agent and no model.
            reply = safe_patient_text(referral_for(region), fallback_for(region))
            threads.add_message(c, intake_id, "assistant", "escalation", reply, {"gate": gate["verdict"]})
            return _result(thread["status"], reply, "escalation", gate, {"action": "escalate", "message": reply}, written)
        reply = NOTICE
        threads.add_message(c, intake_id, "assistant", "notice", reply, {"gate": gate["verdict"]})
        return _result(thread["status"], reply, "notice", gate, None, written)

    answers, movements = store.gate_inputs(c, intake_id)
    state: dict[str, Any] | None = None
    unfinished = store.is_unfinished(c, intake_id)  # SD-6: the gate and escalation work; the agent and any model do not
    if unfinished:
        gate = store.run_gate(c, intake_id, "chat_message_unfinished")  # never SAFE while unfinished
        state = {"gate": gate, "pending": {"action": "escalate"} if gate["verdict"] == "RED_FLAG" else None}
    elif answers is not None:
        try:
            agent = build_agent(store.DbAuditLog(c, "chat_message"))
            state = run_turn(agent, intake_id, answers, movements, store.current_context(c, intake_id).get("regionId"), region=region,
                             message=text, reviewed=store.reviewed_followups(c, intake_id))
        except (ValueError, TypeError):
            state = None  # malformed movement results: fail closed below
    if state is None:
        gate = store.run_gate(c, intake_id, "chat_message")  # malformed stored data fails closed to RED_FLAG
        state = {"gate": gate, "pending": {"action": "escalate"}}

    gate = store.hold_for_open_hits(state["gate"], store.open_detector_questions(c, intake_id))
    if answers is not None and not unfinished and gate["verdict"] != state["gate"]["verdict"]:
        # the agent has already logged its own (SAFE) result; the log must end with the result the server answers with
        store.DbAuditLog(c, "chat_message_held").record(intake_id, gate, answers)
    if (state.get("pending") or {}).get("action") != "escalate" and gate["verdict"] != "RED_FLAG":
        _open_question(c, intake_id, state, written)
    if (state.get("pending") or {}).get("action") == "escalate":
        reply = safe_patient_text(_escalate(c, intake_id, thread, gate, message_id, hits, region), fallback_for(region))
        threads.add_message(c, intake_id, "assistant", "escalation", reply, {"gate": gate["verdict"]})
        return _result(threads.ESCALATED, reply, "escalation", gate, state.get("pending"), written)

    waiting = unfinished and (state.get("pending") or {}).get("action") != "ask_question"  # a phrase hit's question comes first
    reply = safe_patient_text(FINISH_FIRST, fallback_for(region)) if waiting else _patient_reply(state, region)
    threads.add_message(c, intake_id, "assistant", "message", reply, {"gate": gate["verdict"]})
    return _result(threads.OPEN, reply, "message", gate, state.get("pending"), written)


AI_LABEL = "AI-generated, not a diagnosis"  # shown by the phone next to every chat reply


def _result(status: str, reply: str, kind: str, gate: dict[str, Any], pending: dict[str, Any] | None,
            detected: list[str]) -> dict[str, Any]:
    return {
        "aiLabel": AI_LABEL,
        "threadStatus": status,
        "escalated": status != threads.OPEN,
        "reply": {"text": reply, "kind": kind},
        "gate": {"verdict": gate["verdict"], "level": gate.get("level")},
        "next": pending,
        "detected": detected,
    }


def _previous(c: Connection, intake_id: str, client_id: str):
    """The patient message already stored under this clientMessageId, or None. The id is letters, digits, _ and - only."""
    table = db.chat_messages
    rows = c.execute(select(table).where(table.c.intake_id == intake_id, table.c.role == "patient",
                                         table.c.meta_json.like(f'%"clientMessageId": "{client_id}"%'))
                     .order_by(table.c.id)).mappings().all()
    return next((r for r in rows if json.loads(r["meta_json"]).get("clientMessageId") == client_id), None)


def _retry_result(c: Connection, intake_id: str, previous, region: str) -> dict[str, Any]:
    """The reply to a message that was stored already. Nothing new is stored. `next` and `detected` are not reconstructed."""
    table = db.chat_messages
    reply = c.execute(select(table).where(table.c.intake_id == intake_id, table.c.role == "assistant", table.c.id > previous["id"])
                      .order_by(table.c.id).limit(1)).mappings().first()
    gate = store.run_gate(c, intake_id, "chat_message_retry")
    thread = threads.get_thread(c, intake_id)
    status = thread["status"] if thread else threads.OPEN
    text = reply["text"] if reply else safe_patient_text(NOTICE, fallback_for(region))
    return _result(status, text, reply["kind"] if reply else "notice", gate, None, [])


def _recent_patient_messages(c: Connection, intake_id: str) -> int:
    since = datetime.now(UTC) - timedelta(hours=1)
    table = db.chat_messages
    return c.execute(select(func.count()).select_from(table).where(table.c.intake_id == intake_id, table.c.role == "patient",
                                                                    table.c.created_at >= since)).scalar_one()


def _to_doctor(c: Connection, intake_id: str, patient_id: str, text: str, lang: str | None, extra: dict[str, Any],
               region: str) -> dict[str, Any]:
    """A message to the doctor on a case that was sent while it was safe or unclear (still `open`). No agent and no model:
    the phrase check, the gate and escalation work as for any message, and the reply is a fixed notice."""
    if case_send.get_send(c, intake_id) is None:
        raise NotSent()
    thread = threads.ensure_thread(c, intake_id, patient_id)
    hits = phrase_detector.detect(text, region)
    if not hits and _recent_patient_messages(c, intake_id) >= MESSAGES_PER_HOUR:
        raise RateLimited()  # a danger phrase is never refused: it goes on to be recorded and escalated
    message_id = threads.add_message(c, intake_id, "patient", "message", text,
                                     {**({"lang": lang} if lang else {}), "to": "doctor", **extra})
    written = store.record_detector_hits(c, intake_id, "chat", message_id, hits)  # recorded, never saved as an answer
    gate = store.run_gate(c, intake_id, "doctor_message")  # includes the hold for an open question; never SAFE while unfinished
    state: dict[str, Any] = {"gate": gate, "pending": {"action": "escalate"} if gate["verdict"] == "RED_FLAG" else None}
    if state["pending"]:
        reply = safe_patient_text(_escalate(c, intake_id, thread, gate, message_id, hits, region), fallback_for(region))
        threads.add_message(c, intake_id, "assistant", "escalation", reply, {"gate": gate["verdict"]})
        return _result(threads.ESCALATED, reply, "escalation", gate, state["pending"], written)
    _open_question(c, intake_id, state, written)  # a phrase hit asks its fixed question, in the bank's own wording
    asking = (state.get("pending") or {}).get("action") == "ask_question"
    reply = _patient_reply(state, region) if asking else safe_patient_text(DOCTOR_MESSAGE_NOTICE, fallback_for(region))
    kind = "message" if asking else "notice"
    threads.add_message(c, intake_id, "assistant", kind, reply, {"gate": gate["verdict"]})
    return _result(threads.OPEN, reply, kind, gate, state.get("pending"), written)


def handle_message(c: Connection, intake_id: str, patient_id: str, text: str, lang: str | None = None, to: str | None = None,
                   client_id: str | None = None) -> dict[str, Any]:
    """The chat route's entry. `to="doctor"` on an open thread of a sent case is a message to the doctor. On an escalated or
    replied thread every message already goes to the doctor, so `to` changes nothing there. `client_id` makes a retry store
    nothing twice (the same id with other words is refused)."""
    region = store.intake_region(c, intake_id)
    if client_id is not None:
        previous = _previous(c, intake_id, client_id)
        if previous is not None:
            if previous["text"] != text:
                raise MessageIdReused()
            return _retry_result(c, intake_id, previous, region)
    extra = {"clientMessageId": client_id} if client_id else {}
    thread = threads.get_thread(c, intake_id)
    if to == "doctor":  # a message that was stored already was answered above; these refuse a NEW one, before anything is stored
        if lang not in phrase_detector.READY_LANGUAGES:
            raise LanguageNotEnabled()
        if at_emergency_level(thread):
            raise EmergencyCare()
    if to == "doctor" and (thread is None or thread["status"] == threads.OPEN):
        return _to_doctor(c, intake_id, patient_id, text, lang, extra, region)
    return handle_patient_message(c, intake_id, patient_id, text, lang, extra)
