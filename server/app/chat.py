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
filter. During these steps the language model (if one is configured) can only pick the next tool. After the explanation, the patient
AI chat answers questions with the model: typed words pass app/prompt_guard.py first, and the reply must pass it and the filter.
"""

import json
from datetime import UTC, datetime, timedelta
from typing import Any

from sqlalchemy import Connection, func, select

from app import (
    case_send,
    db,
    phrase_detector,
    prompt_guard,
    question_muscles,
    store,
    threads,
)
from app.agent import answer_patient_question, build_agent, run_turn
from app.chat_questions import (
    FOLLOWUP_BANKS,
    intake_questions,
    normalize_answer,
    question_for,
    questions_for,
)
from app.gate import QUESTIONS, bank_for
from app.narrowing import narrow
from app.report import REFERRAL, referral_for, unclear_for  # noqa: F401 - REFERRAL is still read as chat.REFERRAL
from app.text_filter import blocked_reasons, fallback_for, safe_patient_text

MAX_TEXT = phrase_detector.MAX_TEXT
UNSUPPORTED_REGION = "Guided assessment is not available for this area yet. Please talk to a doctor."
NOTICE = (
    "A doctor has been asked to look at your messages. Please wait for their reply, "
    "and seek urgent care if you feel worse."
)
FINISH_FIRST = "Please finish the safety questions before continuing."
DOCTOR_MESSAGE_NOTICE = ("Your message was saved. A doctor may read it late, or not at all. If you need help now, do not wait: "
                         "see a doctor or call Rescue 1122.")  # draft wording (docs/review/sd11-messages.md), awaiting approval
MESSAGES_PER_HOUR = 30  # a storage and abuse guard for messages to a doctor, not a medical value
QA_FALLBACK = "I can't answer that right now. A doctor can help. Would you like to talk to a doctor?"
DOCTOR_MESSAGE_MAX = 1000  # characters in one message to a doctor: software policy, not a medical value (DEC-9)


def at_emergency_level(thread: dict[str, Any] | None) -> bool:
    """True when the thread was escalated at the Emergency care level. No message box is offered there."""
    return thread is not None and thread["status"] != threads.OPEN and (thread["escalation"] or {}).get("level") == "EMERGENCY"


class NotSent(Exception):
    """A message to the doctor on a case that was not sent to one."""


class RateLimited(Exception):
    """Too many messages in the last hour."""


class LanguageNotEnabled(Exception):
    """Typed text used a language not enabled for the phrase detector (phrase_detector.READY_LANGUAGES)."""


class EmergencyCare(Exception):
    """A message to the doctor on a thread escalated at the Emergency care level: the only action there is to call 1122."""


class MessageIdReused(Exception):
    """The same clientMessageId arrived with other words."""


NOTED = "Thank you, I have noted that. Please continue in the app, and talk to a doctor if you are worried."
NEXT_MOVEMENT = "Next, please try the guided movement shown in the app."
_WORDING = {q["questionId"]: q for q in QUESTIONS}  # the shoulder bank (kept by this name); another region reads its own: _wording_for


def _wording_for(region: str) -> dict[str, Any]:
    """The question wording of the intake's own bank. A region with no bank has none (and never gets the shoulder's)."""
    bank = bank_for(region)
    return bank.by_id if bank else {}


def _chat_question(region: str, question_id: str, questions: list[dict[str, Any]] | None) -> dict[str, Any] | None:
    """One of the intake's chat questions (structure-type follow-ups included), or None for a safety-bank question."""
    if questions is None:
        return question_for(region, question_id)
    return next((q for q in questions if q["id"] == question_id), None)


def _reply_text(state: dict[str, Any], region: str = "shoulder", questions: list[dict[str, Any]] | None = None,
                structure_type: str | None = None) -> str:
    """The patient-visible reply for what the agent says should happen next. Always fixed text."""
    pending = state.get("pending") or {}
    action = pending.get("action")
    if action == "ask_question":
        question = _chat_question(region, pending["questionId"], questions) or _wording_for(region).get(pending["questionId"], {})
        return (question.get("clarification") if pending.get("clarification") else None) or question["wording"]
    if action == "ask_movement":
        return NEXT_MOVEMENT
    if action == "unclear":
        return unclear_for(region)
    if action == "show_report":
        return _explanation(state, region, structure_type)
    return NOTED


def _patient_reply(state: dict[str, Any], region: str = "shoulder", questions: list[dict[str, Any]] | None = None,
                   structure_type: str | None = None) -> str:
    """What the patient reads. A question's own wording (and its clarification) comes verbatim from the question bank: fixed,
    reviewed content that the phone shows without any filter, so the chat shows it the same way. Everything else is filtered."""
    text = _reply_text(state, region, questions, structure_type)
    pending = state.get("pending") or {}
    if pending.get("action") == "ask_question" and _chat_question(region, pending.get("questionId", ""), questions) is None:
        return text  # existing safety-bank questions keep their fixed wording path
    return safe_patient_text(text, fallback_for(region))


# Warning signs follow NHS shoulder and joint pain guidance; no treatment advice is included. Worded without "you have": the
# patient-text filter reads that as a definite diagnosis and replaced the whole explanation with its fallback sentence.
WARNING_SIGNS = ("See a doctor sooner if there is chest pain, trouble breathing, the area cannot be moved, lasting numbness, "
                 "or a hot swollen joint with a fever.")
QA_INVITE = " You can ask me questions about it, for example what may help at home."


def _explanation(state: dict[str, Any], region: str, structure_type: str | None = None) -> str:
    patient = state["report"]["patient"]
    # The structure step ended on a joint, bone or nerve: the phone showed no muscle, so the chat names none either
    names = "" if structure_type else ", ".join(m.replace("_", " ") for m in patient["musclesThatMayBeInvolved"])
    muscles = f"Muscles that may be involved: {names}. " if names else "The result did not point to specific muscles. "
    return (muscles + "This is uncertain and is not a diagnosis. " + WARNING_SIGNS +
            " If it does not improve or gets worse, please see a doctor." + QA_INVITE)


def _structure_type(c: Connection, intake_id: str) -> str | None:
    """The structure type the phone's structure step ended on (joint, bone or nerve), as recorded when the AI chat started."""
    first = next((m for m in threads.messages(c, intake_id) if m["role"] == "assistant" and "structureType" in m["meta"]), None)
    value = first["meta"]["structureType"] if first else None
    return value if value in FOLLOWUP_BANKS else None


def _questions(c: Connection, intake_id: str, structure_type: str | None = None) -> list[dict[str, Any]]:
    """The intake's chat questions: its structure type's follow-ups not already answered in the structure step, then the
    region's own. The structure type is the one recorded at the chat's start, or (at the start) the one the phone sent."""
    raw = store.current_context(c, intake_id).get("appAnswers", [])
    answered = ({a["questionId"] for a in raw if isinstance(a, dict) and isinstance(a.get("questionId"), str)}
                if isinstance(raw, list) else set())
    return intake_questions(store.intake_region(c, intake_id), structure_type or _structure_type(c, intake_id), answered)


def _chat_answers(c: Connection, intake_id: str) -> list[dict[str, Any]]:
    raw = store.current_context(c, intake_id).get("appAnswers", [])
    ids = {q["id"] for q in _questions(c, intake_id)}
    return [a for a in raw if isinstance(a, dict) and a.get("questionId") in ids] if isinstance(raw, list) else []


def _asked_count(c: Connection, intake_id: str) -> int:
    return len(_asked_questions(c, intake_id))


def _asked_questions(c: Connection, intake_id: str) -> list[str]:
    ids = {q["id"] for q in _questions(c, intake_id)}
    return list(dict.fromkeys(m["meta"]["next"]["questionId"] for m in threads.messages(c, intake_id)
                              if m["role"] == "assistant" and isinstance(m["meta"].get("next"), dict)
                              and m["meta"]["next"].get("action") == "ask_question"
                              and m["meta"]["next"].get("questionId") in ids))


def _save_chat_answer(c: Connection, intake_id: str, question_id: str, value: Any) -> dict[str, Any] | None:
    question = _chat_question(store.intake_region(c, intake_id), question_id, _questions(c, intake_id))
    answer = normalize_answer(question, value) if question else None
    if answer is None:
        return None
    context = store.current_context(c, intake_id)
    app_answers = context.get("appAnswers", [])
    if not isinstance(app_answers, list):
        app_answers = []
    app_answers = [a for a in app_answers if not isinstance(a, dict) or a.get("questionId") != question_id]
    app_answers.append(answer)
    context["appAnswers"] = app_answers
    intake = c.execute(select(db.intakes.c.content_version).where(db.intakes.c.id == intake_id)).scalar_one()
    store.add_context_event(c, {"idempotencyKey": f"chat:{intake_id}:{question_id}", "intakeId": intake_id,
                                "context": context, "contentVersion": intake})
    return answer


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
                           extra: dict[str, Any] | None = None, structured: dict[str, Any] | None = None) -> dict[str, Any]:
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

    if not questions_for(region):
        unsupported_gate = store.hold_for_open_hits(store.run_gate(c, intake_id, "chat_unsupported_region"),
                                                    store.open_detector_questions(c, intake_id))
        unsupported_safety_region = any(rule.get("ruleId") == "REGION_UNSUPPORTED"
                                        for rule in unsupported_gate.get("firedRules", []))
        if unsupported_gate["verdict"] == "RED_FLAG" and not unsupported_safety_region:
            reply = safe_patient_text(_escalate(c, intake_id, thread, unsupported_gate, message_id, hits, region),
                                      fallback_for(region))
            threads.add_message(c, intake_id, "assistant", "escalation", reply,
                                {"gate": unsupported_gate["verdict"], "next": {"action": "escalate"}})
            return _result(threads.ESCALATED, reply, "escalation", unsupported_gate,
                           {"action": "escalate"}, written)
        reply = safe_patient_text(UNSUPPORTED_REGION, fallback_for(region))
        pending = {"action": "doctor"}
        threads.add_message(c, intake_id, "assistant", "notice", reply,
                            {"gate": unsupported_gate["verdict"], "next": pending})
        return _result(threads.OPEN, reply, "notice", unsupported_gate, pending, written)

    if any(m["role"] == "assistant" and m["kind"] == "explanation" for m in threads.messages(c, intake_id)):
        qa_gate = store.hold_for_open_hits(store.run_gate(c, intake_id, "chat_qa"), store.open_detector_questions(c, intake_id))
        if hits or qa_gate["verdict"] != "SAFE" or qa_gate.get("level") != "ROUTINE":
            reply = safe_patient_text(_escalate(c, intake_id, thread, qa_gate, message_id, hits, region), fallback_for(region))
            threads.add_message(c, intake_id, "assistant", "escalation", reply, {"gate": qa_gate["verdict"], "next": {"action": "escalate"}})
            return _result(threads.ESCALATED, reply, "escalation", qa_gate, {"action": "escalate"}, written)
        try:
            if prompt_guard.is_injection(text):  # never shown to the model
                raise ValueError("instruction-like text")
            saved, movements = store.gate_inputs(c, intake_id)
            narrowing = (question_muscles.narrow_from_answers(saved, region)
                         if region in question_muscles.BANKS and not movements else narrow(movements or [], region))
            muscles = sorted(item["muscleId"] for item in narrowing["candidates"])
            explanation = next(m["text"] for m in threads.messages(c, intake_id)
                               if m["role"] == "assistant" and m["kind"] == "explanation")
            ask = {"region": region, "answers": _chat_answers(c, intake_id), "muscles": muscles, "explanation": explanation}
            answer = answer_patient_question(text, **ask)
            problems = blocked_reasons(answer) + prompt_guard.reply_violations(answer)
            if problems:  # one rewrite with the reasons named; the filters still decide what is shown
                answer = answer_patient_question(text, **ask, rewrite_because=problems)
            filtered = safe_patient_text(answer, fallback_for(region))
            allowed = filtered == answer and not prompt_guard.reply_violations(answer)
            reply = prompt_guard.with_movement_line(answer) if allowed else QA_FALLBACK
        except Exception:  # noqa: BLE001 - unavailable model, timeout, or malformed context all use the fixed fallback
            reply = QA_FALLBACK
            pending = {"action": "qa"}
        pending = {"action": "qa"}
        threads.add_message(c, intake_id, "assistant", "message", reply,
                            {"gate": qa_gate["verdict"], "next": pending})
        return _result(threads.OPEN, reply, "message", qa_gate, pending, written)

    if structured:
        waiting = next((m["meta"].get("next") for m in reversed(threads.messages(c, intake_id))
                        if m["role"] == "assistant" and isinstance(m["meta"].get("next"), dict)
                        and m["meta"]["next"].get("action") == "ask_question"), None)
        if not waiting or waiting.get("questionId") != structured.get("questionId"):
            raise ValueError("That chat question is no longer open.")
        if _save_chat_answer(c, intake_id, structured["questionId"], structured.get("value")) is None:
            raise ValueError("That chat answer is not one of the options.")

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
                             message=text, reviewed=store.reviewed_followups(c, intake_id), chat_answers=_chat_answers(c, intake_id),
                             asked_count=_asked_count(c, intake_id), asked_questions=_asked_questions(c, intake_id), chat_mode=True,
                             chat_questions=_questions(c, intake_id))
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

    if gate["verdict"] == "SAFE" and gate.get("level") != "ROUTINE":
        reply = safe_patient_text("Please see a doctor in the next few days.", fallback_for(region))
        pending = {"action": "doctor"}
        threads.add_message(c, intake_id, "assistant", "notice", reply, {"gate": gate["verdict"], "next": pending})
        return _result(threads.OPEN, reply, "notice", gate, pending, written)

    waiting = unfinished and (state.get("pending") or {}).get("action") != "ask_question"  # a phrase hit's question comes first
    reply = (safe_patient_text(FINISH_FIRST, fallback_for(region)) if waiting
             else _patient_reply(state, region, _questions(c, intake_id), _structure_type(c, intake_id)))
    action = (state.get("pending") or {}).get("action")
    kind = "explanation" if action == "show_report" else "message"
    pending = state.get("pending")
    if action == "show_report":
        pending = {"action": "qa"}
    meta = {"gate": gate["verdict"], "next": pending}
    threads.add_message(c, intake_id, "assistant", kind, reply, meta)
    return _result(threads.OPEN, reply, kind, gate, pending, written)


def start_chat(c: Connection, intake_id: str, patient_id: str, structure_type: str | None = None) -> dict[str, Any]:
    """Open the chat with its first server-selected structured question; no synthetic patient message is stored.

    `structure_type`: where the phone's structure step ended (JOINT_CAPSULE, BONE or NERVE_NECK), or None. It only chooses which
    fixed follow-up questions come first; it is recorded once, with the chat's first reply, and never changes a gate result."""
    region = store.intake_region(c, intake_id)
    if structure_type not in FOLLOWUP_BANKS:
        structure_type = None
    gate = store.run_gate(c, intake_id, "chat_start")
    thread = threads.get_thread(c, intake_id)
    if thread and thread["status"] != threads.OPEN:
        return _result(thread["status"], NOTICE, "notice", gate, None, [])
    unsupported_safety_region = any(rule.get("ruleId") == "REGION_UNSUPPORTED"
                                    for rule in gate.get("firedRules", []))
    if gate["verdict"] == "RED_FLAG" and not unsupported_safety_region:
        threads.escalate_open_thread(c, intake_id, patient_id, gate, {"source": "chat_start"}, reuse_gate=True)
        reply = safe_patient_text(referral_for(region), fallback_for(region))
        return _result(threads.ESCALATED, reply, "escalation", gate, {"action": "escalate"}, [])
    if not questions_for(region):
        text = safe_patient_text(UNSUPPORTED_REGION, fallback_for(region))
        next_step = {"action": "doctor"}
        return _result(threads.OPEN, text, "notice", gate, next_step, [])
    if gate["verdict"] == "SAFE" and gate.get("level") != "ROUTINE":
        text = safe_patient_text("Please see a doctor in the next few days.", fallback_for(region))
        next_step = {"action": "doctor"}
        return _result(threads.OPEN, text, "notice", gate, next_step, [])
    if gate["verdict"] == "CLARIFY":
        answers, movements = store.gate_inputs(c, intake_id)
        if answers is None:
            return _result(threads.OPEN, safe_patient_text(FINISH_FIRST, fallback_for(region)), "notice", gate,
                           {"action": "ask_safety_question"}, [])
        questions = _questions(c, intake_id, structure_type)
        state = run_turn(build_agent(store.DbAuditLog(c, "chat_start")), intake_id, answers, movements,
                         store.current_context(c, intake_id).get("regionId"), region=region,
                         chat_answers=_chat_answers(c, intake_id), asked_count=_asked_count(c, intake_id),
                         asked_questions=_asked_questions(c, intake_id), chat_mode=True, chat_questions=questions)
        pending = state.get("pending")
        return _result(threads.OPEN, _patient_reply(state, region, questions, structure_type), "message", gate, pending, [])
    thread = thread or threads.ensure_thread(c, intake_id, patient_id)
    history = threads.messages(c, intake_id)
    if gate["verdict"] == "SAFE" and history:
        # the AI chat resumes from its own last reply; the doctor conversation on the same assessment (a sent case) is not its turn
        previous = next((m for m in reversed(history) if m["role"] == "assistant" and m["meta"].get("to") != "doctor"
                         and m["kind"] != "notice"), None)
        if previous:
            return _result(thread["status"], previous["text"], previous["kind"], gate,
                           previous["meta"].get("next"), [])
    answers, movements = store.gate_inputs(c, intake_id)
    if answers is None:
        text = FINISH_FIRST
        threads.add_message(c, intake_id, "assistant", "notice", text, {"gate": gate["verdict"]})
        return _result(threads.OPEN, text, "notice", gate, None, [])
    structure_type = _structure_type(c, intake_id) or (structure_type if not history else None)
    questions = _questions(c, intake_id, structure_type)
    state = run_turn(build_agent(store.DbAuditLog(c, "chat_start")), intake_id, answers, movements,
                     store.current_context(c, intake_id).get("regionId"), region=region,
                     chat_answers=_chat_answers(c, intake_id), asked_count=_asked_count(c, intake_id),
                     asked_questions=_asked_questions(c, intake_id), chat_mode=True, chat_questions=questions)
    pending = state.get("pending") or {}
    text = _patient_reply(state, region, questions, structure_type)
    kind = "explanation" if pending.get("action") == "show_report" else "message"
    if kind == "explanation": pending = {"action": "qa"}
    threads.add_message(c, intake_id, "assistant", kind, text, {"gate": gate["verdict"], "next": pending,
                                                                **({"structureType": structure_type} if structure_type else {})})
    return _result(threads.OPEN, text, kind, gate, pending, [])


def ai_chat_history(c: Connection, intake_id: str) -> list[dict[str, Any]]:
    """The patient's AI chat on this assessment, oldest first, for the doctor report: what was asked, answered and said.

    DOCTOR ONLY (the report route checks the role and the case's visibility). The doctor conversation itself (messages "to" the
    doctor, their notices, and the doctor's own replies) is not repeated here: the doctor reads that in the thread."""
    out = []
    for m in threads.messages(c, intake_id):
        if m["role"] not in ("patient", "assistant") or m["meta"].get("to") == "doctor":
            continue
        out.append({"role": m["role"], "kind": m["kind"], "text": m["text"], "at": m["at"]})
    return out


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
    # "to": the doctor conversation's own notice, so the AI chat on the same assessment does not resume from it
    threads.add_message(c, intake_id, "assistant", kind, reply, {"gate": gate["verdict"], **({} if asking else {"to": "doctor"})})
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
