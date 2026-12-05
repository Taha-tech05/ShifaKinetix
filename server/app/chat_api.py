"""HTTP routes for the patient chat and the doctor thread. Contracts: docs/server-api.md.

Same rules as the rest of the API, enforced here on the server:
- a patient can only reach their own intake's chat;
- every doctor read or write is recorded in doctor_actions;
- the doctor's draft and approval endpoints work only on an escalated thread;
- only an approved draft ever reaches the patient, as a doctor message.
"""

# ruff: noqa: B008 - Depends() and Body() in argument defaults are how FastAPI declares inputs

import re
from collections.abc import Callable
from typing import Any

from fastapi import Body, Depends, FastAPI
from sqlalchemy import Engine

from app import ai_draft, case_send, chat, followup, phrase_detector, store, threads
from app import llm as groq_llm
from app.annotation import parse_annotation
from app.gate import bank_for


def typed_text_intake(c, intake_id: str, patient_id: str, asked: Any, error) -> str:
    """The region of the intake that typed words (chat or the write-in matcher) are for, creating the intake if needed.

    `asked` is the request's optional `region`. Absent means what it always meant: an existing intake keeps its own region and a
    new one is the shoulder. A phone that works on another region must SEND it, or an intake not uploaded yet would be created as
    a shoulder one and its later upload refused (409 REGION_MISMATCH). Nothing is created when the request is refused.
    """
    intake = store.get_intake(c, intake_id)
    if asked is not None and (not isinstance(asked, str) or bank_for(asked) is None):
        if intake is not None and asked == intake["region"]:
            asked = None  # Existing unsupported areas can open chat only to receive the fixed doctor handoff.
        else:
            raise error(422, "REGION_UNSUPPORTED", "The server has no safety questions for this region; nothing was stored.")
    if intake is not None and intake["patient_id"] != patient_id:
        raise error(403, "NOT_YOUR_INTAKE", "This intake does not belong to your account.")
    if intake is not None and asked is not None and asked != intake["region"]:
        raise error(409, "REGION_MISMATCH", "This intake was started for a different body region.")
    region = intake["region"] if intake else asked or store.DEFAULT_REGION
    bank = bank_for(region)
    if bank is None and intake is not None:
        return region
    if bank is None or not phrase_detector.supports(region):  # no bank, or nothing to catch a typed danger: stay off
        raise error(409, "REGION_NOT_ENABLED", store.NO_PHRASE_LIST_MESSAGE)
    if intake is None:
        store.create_intake(c, intake_id, patient_id, bank.content_version, region)
    return region


CLIENT_ID = re.compile(r"[A-Za-z0-9_-]{1,100}")


def paging_number(error):
    """The check for a paging query value, bound to the API's error maker."""

    def whole_number(value: Any, name: str, lowest: int, highest: int | None = None) -> int | None:
        """A query value that must be a whole number in range, or absent. Anything else is a 422, never a guess."""
        if value is None:
            return None
        try:
            number = int(value)
        except (TypeError, ValueError):
            number = None
        if number is None or str(number) != str(value).strip() or number < lowest or (highest is not None and number > highest):
            top = f" and at most {highest}" if highest is not None else ""
            raise error(422, "PAGING_MALFORMED", f"{name} must be a whole number of at least {lowest}{top}.")
        return number

    return whole_number


def add_routes(app: FastAPI, engine: Engine, *, patient: Callable, doctor: Callable, current_user: Callable,
               readable_intake: Callable, error: Callable) -> None:

    def escalated_thread(c, intake_id: str) -> dict[str, Any]:
        thread = threads.get_thread(c, intake_id)
        if thread is None:
            raise error(404, "THREAD_NOT_FOUND", "No chat thread for this intake.")
        if thread["status"] == threads.OPEN:
            raise error(409, "THREAD_NOT_ESCALATED", "This thread has not been escalated to a doctor.")
        return thread

    whole_number = paging_number(error)

    def messaging_state(c, intake_id: str, thread: dict[str, Any] | None, lang: str) -> dict[str, Any]:
        """Can the patient type to the doctor here, in this language (default English)? `reason` is null, "region_not_enabled" (its danger
        phrases are not checked), "language_not_enabled" (that language is not ready), "emergency_care" (the Emergency care level: only
        1122) or "case_not_sent". The answer is for the phone's screen only: the chat route decides again on every message."""
        if not phrase_detector.supports(store.intake_region(c, intake_id)):
            return {"canSend": False, "reason": "region_not_enabled"}
        if lang not in phrase_detector.READY_LANGUAGES:
            return {"canSend": False, "reason": "language_not_enabled"}
        if chat.at_emergency_level(thread):
            return {"canSend": False, "reason": "emergency_care"}
        with_doctor = thread is not None and thread["status"] != threads.OPEN
        if with_doctor or case_send.get_send(c, intake_id) is not None:
            return {"canSend": True, "reason": None}
        return {"canSend": False, "reason": "case_not_sent"}

    # ------------------------------------------------------------ patient chat

    @app.post("/intakes/{intake_id}/chat")
    def post_message(intake_id: str, body: dict[str, Any] = Body(...), user: dict[str, Any] = Depends(patient)) -> dict[str, Any]:
        """One patient message in, one safe reply out. The gate runs on every message and is audited."""
        question_id, value = body.get("questionId"), body.get("value")
        structured = question_id is not None or value is not None
        starting = body.get("start") is True
        structure_type = body.get("structureType")  # where the phone's structure step ended; only chooses chat follow-ups
        if structure_type is not None and (not starting or structure_type not in chat.FOLLOWUP_BANKS):
            raise error(422, "CHAT_START_MALFORMED", "structureType is JOINT_CAPSULE, BONE or NERVE_NECK, and only on a chat start.")
        text = body.get("text")
        lang = body.get("lang")
        if structured:
            if not isinstance(question_id, str) or not question_id or not (isinstance(value, str) and len(value) <= 200):
                raise error(422, "CHAT_ANSWER_MALFORMED", "questionId and a text value are required for a chat answer.")
            if "text" in body:
                raise error(422, "CHAT_ANSWER_MALFORMED", "Send a chat answer or a message, not both.")
        elif not starting and (not isinstance(text, str) or not text.strip() or len(text) > chat.MAX_TEXT):
            raise error(422, "MESSAGE_MALFORMED", f"text must be a non-empty string of at most {chat.MAX_TEXT} characters.")
        if lang is not None and lang not in ("en", "ur", "roman"):
            raise error(422, "MESSAGE_MALFORMED", "lang must be 'en', 'ur' or 'roman'.")
        # Button answers remain available in every translated UI. Typed words are accepted only
        # where the detector is ready; enforce this on the server as well as in the phone UI.
        # A message to a doctor is checked in chat.handle_message instead, after a retry of a message already stored
        # has been answered (a retry must not be told "Nothing was stored").
        if not structured and not starting and body.get("to") != "doctor" and (lang or "en") not in phrase_detector.READY_LANGUAGES:
            raise error(409, "LANGUAGE_NOT_ENABLED", "Typed messages are not available in this language yet. Nothing was stored.")
        to, client_id = body.get("to"), body.get("clientMessageId")
        if to is not None and to != "doctor":
            raise error(422, "MESSAGE_MALFORMED", "to can only be 'doctor'.")
        if to == "doctor" and lang is None:
            raise error(422, "MESSAGE_MALFORMED", "lang is required for a message to a doctor.")
        if to == "doctor" and len(text) > chat.DOCTOR_MESSAGE_MAX:
            raise error(422, "MESSAGE_MALFORMED", f"A message to a doctor can have at most {chat.DOCTOR_MESSAGE_MAX} characters.")
        if client_id is not None and not (isinstance(client_id, str) and CLIENT_ID.fullmatch(client_id)):
            raise error(422, "MESSAGE_MALFORMED", "clientMessageId must be 1 to 100 letters, digits, _ or -.")
        try:
            with engine.begin() as c:
                if to == "doctor" and store.get_intake(c, intake_id) is None:  # nothing is created for it; same answer as another's intake
                    raise error(403, "NOT_YOUR_INTAKE", "This intake does not belong to your account.")
                typed_text_intake(c, intake_id, user["id"], body.get("region"), error)
                if starting:
                    if text is not None or structured or to is not None:
                        raise error(422, "CHAT_START_MALFORMED", "A chat start cannot include a message or answer.")
                    return chat.start_chat(c, intake_id, user["id"], structure_type)
                if structured:
                    if to is not None:
                        raise error(422, "CHAT_ANSWER_MALFORMED", "Structured chat answers cannot be sent to a doctor.")
                    return chat.handle_patient_message(c, intake_id, user["id"], value, lang,
                                                       {"clientMessageId": client_id} if client_id else {},
                                                       {"questionId": question_id, "value": value})
                return chat.handle_message(c, intake_id, user["id"], text, lang, to, client_id)
        except ValueError as problem:
            raise error(409, "CHAT_ANSWER_REJECTED", str(problem)) from problem
        except chat.NotSent:
            raise error(409, "NOT_SENT", "This assessment was not sent to a doctor.") from None
        except chat.LanguageNotEnabled:
            raise error(409, "LANGUAGE_NOT_ENABLED", "Messages to a doctor are not available in this language yet. Nothing was stored.") from None
        except chat.EmergencyCare:
            raise error(409, "EMERGENCY_CARE", "Please call Rescue 1122 now. Nothing was stored.") from None
        except chat.RateLimited:
            raise error(429, "RATE_LIMITED", "Too many messages. Your message was not sent.") from None
        except chat.MessageIdReused:
            raise error(409, "MESSAGE_ID_REUSED", "This clientMessageId was already used for other words.") from None

    @app.get("/intakes/{intake_id}/chat")
    def get_chat(intake_id: str, since: str | None = None, limit: str | None = None, include: str | None = None,
                 lang: str | None = None, user: dict[str, Any] = Depends(current_user)) -> dict[str, Any]:
        """The conversation, oldest first. The patient reads their own; a doctor reads any.

        `since` (a message id) returns only newer messages, for polling; `limit` (1 to 500) caps how many. Without them: all,
        as before. `lastId` is the newest message id of the thread: keep it as the next `since` once everything is read.
        `moreAvailable` says a `limit` cut the list short. `doctorReplied` and `lastDoctorMessageId` tell a patient a doctor answered.
        """
        after, cap = whole_number(since, "since", 0), whole_number(limit, "limit", 1, 500)
        if include is not None and include != "messaging":
            raise error(422, "INCLUDE_UNKNOWN", "include can only be 'messaging'.")
        if lang is not None and lang not in ("en", "ur", "roman"):
            raise error(422, "LANG_UNKNOWN", "lang must be 'en', 'ur' or 'roman'.")
        with engine.begin() as c:
            readable_intake(c, intake_id, user)
            if user["role"] == "doctor":
                store.record_doctor_action(c, intake_id, user["id"], "viewed_thread")
            thread = threads.get_thread(c, intake_id)
            shown = threads.messages(c, intake_id, after, cap) if thread else []
            last = threads.last_message_id(c, intake_id) if thread else 0
            signal = threads.doctor_reply_signal(c, intake_id) if thread else {
                "doctorReplied": False, "lastDoctorMessageId": None, "lastDoctorMessageAt": None}
            page = {"intakeId": intake_id, "status": thread["status"] if thread else None, "messages": shown,
                    "lastId": last, "moreAvailable": bool(shown) and shown[-1]["id"] < last, **signal}
            if include == "messaging":  # only on request: a phone that does not know the key refuses the whole page
                page["doctorMessaging"] = messaging_state(c, intake_id, thread, lang or "en")
            return page

    @app.get("/intakes/{intake_id}/escalation")
    def escalation_reason(intake_id: str, user: dict[str, Any] = Depends(current_user)) -> dict[str, Any]:
        """Why the gate stopped this assessment, in the gate's own words. Empty before any red flag."""
        with engine.connect() as c:
            readable_intake(c, intake_id, user)
            return {"reason": store.latest_red_flag_reason(c, intake_id)}

    # ------------------------------------------------------------ doctor thread

    @app.get("/doctor/threads")
    def list_threads(status: str | None = None, limit: str | None = None, offset: str | None = None,
                     user: dict[str, Any] = Depends(doctor)) -> dict[str, Any]:
        """Newest first, with the patient display name. `limit` (1 to 200) and `offset` page through them; `total` counts all."""
        if status is not None and status not in (threads.OPEN, threads.ESCALATED, threads.DOCTOR_REPLIED):
            raise error(422, "STATUS_UNKNOWN", "status must be open, escalated or doctor_replied.")
        cap, skip = whole_number(limit, "limit", 1, 200), whole_number(offset, "offset", 0)
        with engine.begin() as c:
            return {"threads": threads.list_threads(c, status, cap, skip or 0, user["id"]),
                    "total": threads.count_threads(c, status, user["id"])}

    @app.get("/doctor/threads/{intake_id}")
    def doctor_thread(intake_id: str, user: dict[str, Any] = Depends(doctor)) -> dict[str, Any]:
        """Full history, the escalation reason, the latest draft and every draft version."""
        with engine.begin() as c:
            readable_intake(c, intake_id, user)
            thread = threads.get_thread(c, intake_id)
            if thread is None:
                raise error(404, "THREAD_NOT_FOUND", "No chat thread for this intake.")
            store.record_doctor_action(c, intake_id, user["id"], "viewed_thread")
            history = threads.drafts(c, intake_id)
            thread = {**thread, "patientName": threads.patient_name(c, thread["patientId"]),
                      **threads.waiting_signal(c, intake_id)}
            # what the text filter says about the CURRENT draft, so a doctor who reopens a thread knows at once if approval is blocked
            # (SD-1 refuses it on the server anyway). Reason names only, never the text. The phone ignores keys it does not know.
            return {"thread": thread, "messages": threads.messages(c, intake_id),
                    "latestDraft": history[-1] if history else None, "draftHistory": history,
                    "latestDraftWarnings": threads.reply_warnings(history[-1]["replyText"]) if history else []}

    @app.post("/doctor/threads/{intake_id}/suggestion")
    def ai_suggestion(intake_id: str, user: dict[str, Any] = Depends(doctor)) -> dict[str, Any]:
        """An AI-written suggestion for the draft of an escalated case, only when a doctor asks (SD-10; app/ai_draft.py).

        OFF unless SHIFA_AI_DRAFT=1 (`409 AI_DRAFT_OFF`). The model sees structured facts only, writes wording only, and any failure gives
        today's code-built draft (`suggestion.by` says which, and why). The model call is made OUTSIDE the database transaction."""
        with engine.begin() as c:  # 1. read what the model may see; the safety gate runs and is audited first
            region = readable_intake(c, intake_id, user)["region"]  # who may open the case comes first, also when the feature is off
            if not ai_draft.enabled():
                raise error(409, "AI_DRAFT_OFF", "The AI suggestion is switched off on this server.")
            escalated_thread(c, intake_id)
            gate = store.run_gate(c, intake_id, "ai_draft")
            answers, _ = store.gate_inputs(c, intake_id)
            prompt = ai_draft.model_input(region, gate, store.facts(answers, store.current_context(c, intake_id), region))
            red_flag = gate["verdict"] == "RED_FLAG"
        configured = (lambda system, text: groq_llm.chat(system, text, json_mode=True)) if groq_llm.available() else None
        result = ai_draft.suggest(app.state.draft_llm or configured, prompt) if red_flag else "not_red_flag"
        with engine.begin() as c:  # 2. store the draft (the model is not running now)
            thread = escalated_thread(c, intake_id)
            soap, reply = threads.build_soap(c, intake_id, thread)
            by = "code"
            if isinstance(result, tuple):
                soap, reply = ai_draft.apply(soap, result[1], result[0], groq_llm.model_name())
                by = "ai"
            draft = threads.add_draft(c, intake_id, "ai", "draft", soap, reply)
            store.record_doctor_action(c, intake_id, user["id"], "requested_ai_draft")
            return {"draft": draft, "suggestion": {"by": by, "reason": None if by == "ai" else result}}

    @app.post("/doctor/threads/{intake_id}/draft")
    def regenerate_draft(intake_id: str, user: dict[str, Any] = Depends(doctor)) -> dict[str, Any]:
        """A fresh AI draft as a new version. Earlier versions stay."""
        with engine.begin() as c:
            readable_intake(c, intake_id, user)
            thread = escalated_thread(c, intake_id)
            soap, reply = threads.build_soap(c, intake_id, thread)
            draft = threads.add_draft(c, intake_id, "ai", "draft", soap, reply)
            store.record_doctor_action(c, intake_id, user["id"], "regenerated_draft")
            return {"draft": draft}

    @app.put("/doctor/threads/{intake_id}/draft")
    def edit_draft(intake_id: str, body: dict[str, Any] = Body(...), user: dict[str, Any] = Depends(doctor)) -> dict[str, Any]:
        """Save the doctor's edit as a new version. baseVersion must be the latest, so edits never overwrite each other."""
        with engine.begin() as c:
            readable_intake(c, intake_id, user)
            escalated_thread(c, intake_id)
            latest = threads.latest_draft(c, intake_id)
            if latest is None:
                raise error(404, "DRAFT_NOT_FOUND", "There is no draft to edit.")
            if body.get("baseVersion") != latest["version"]:
                raise error(409, "STALE_DRAFT", f"The latest draft is version {latest['version']}; reload it before editing.")
            soap = body.get("soap", latest["soap"])
            reply = body.get("replyText", latest["replyText"])
            problems = threads.draft_problems(soap, reply)
            if problems:
                raise error(422, "DRAFT_MALFORMED", " ".join(problems))
            draft = threads.add_draft(c, intake_id, user["id"], "edited", soap, reply)
            store.record_doctor_action(c, intake_id, user["id"], "edited_draft")
            return {"draft": draft, "warnings": threads.reply_warnings(reply)}

    @app.post("/doctor/threads/{intake_id}/approve")
    def approve_draft(intake_id: str, body: dict[str, Any] = Body(...), user: dict[str, Any] = Depends(doctor)) -> dict[str, Any]:
        """Approve the latest draft: its reply text becomes a doctor message the patient can read. An optional `annotation`
        (3D pins, Taha's decision 2026-12-05; app/annotation.py) is stored with it."""
        with engine.begin() as c:
            readable_intake(c, intake_id, user)
            escalated_thread(c, intake_id)
            version = body.get("version")
            if not isinstance(version, int) or isinstance(version, bool):
                raise error(422, "APPROVAL_MALFORMED", "version (the draft version being approved) is required.")
            latest = threads.latest_draft(c, intake_id)  # an annotated reply's note is the draft text (at most 280 characters)
            annotation = parse_annotation(body, latest["replyText"] if latest else "", error)
            try:
                draft = threads.approve(c, intake_id, user["id"], version, annotation)
            except LookupError:
                raise error(404, "DRAFT_NOT_FOUND", "There is no draft to approve.") from None
            except ValueError as problem:
                raise error(409, "STALE_DRAFT", str(problem)) from problem
            except threads.ReplyBlocked as blocked:
                raise error(422, "REPLY_BLOCKED", f"This reply cannot be sent to a patient ({blocked}). Reword it and save it again.") from blocked
            store.record_doctor_action(c, intake_id, user["id"], "approved_reply")
            followup.ensure_after_reply(c, intake_id, user["id"])
            return {"draft": draft, "threadStatus": threads.DOCTOR_REPLIED}
