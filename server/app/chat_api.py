"""HTTP routes for the patient chat and the doctor thread. Contracts: docs/server-api.md.

Same rules as the rest of the API, enforced here on the server:
- a patient can only reach their own intake's chat;
- every doctor read or write is recorded in doctor_actions;
- the doctor's draft and approval endpoints work only on an escalated thread;
- only an approved draft ever reaches the patient, as a doctor message.
"""

# ruff: noqa: B008 - Depends() and Body() in argument defaults are how FastAPI declares inputs

from collections.abc import Callable
from typing import Any

from fastapi import Body, Depends, FastAPI
from sqlalchemy import Engine

from app import chat, phrase_detector, store, threads
from app.gate import bank_for


def typed_text_intake(c, intake_id: str, patient_id: str, asked: Any, error) -> str:
    """The region of the intake that typed words (chat or the write-in matcher) are for, creating the intake if needed.

    `asked` is the request's optional `region`. Absent means what it always meant: an existing intake keeps its own region and a
    new one is the shoulder. A phone that works on another region must SEND it, or an intake not uploaded yet would be created as
    a shoulder one and its later upload refused (409 REGION_MISMATCH). Nothing is created when the request is refused.
    """
    if asked is not None and (not isinstance(asked, str) or bank_for(asked) is None):
        raise error(422, "REGION_UNSUPPORTED", "The server has no safety questions for this region; nothing was stored.")
    intake = store.get_intake(c, intake_id)
    if intake is not None and intake["patient_id"] != patient_id:
        raise error(403, "NOT_YOUR_INTAKE", "This intake does not belong to your account.")
    if intake is not None and asked is not None and asked != intake["region"]:
        raise error(409, "REGION_MISMATCH", "This intake was started for a different body region.")
    region = intake["region"] if intake else asked or store.DEFAULT_REGION
    bank = bank_for(region)
    if bank is None or not phrase_detector.supports(region):  # no bank, or nothing to catch a typed danger: stay off
        raise error(409, "REGION_NOT_ENABLED", store.NO_PHRASE_LIST_MESSAGE)
    if intake is None:
        store.create_intake(c, intake_id, patient_id, bank.content_version, region)
    return region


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

    # ------------------------------------------------------------ patient chat

    @app.post("/intakes/{intake_id}/chat")
    def post_message(intake_id: str, body: dict[str, Any] = Body(...), user: dict[str, Any] = Depends(patient)) -> dict[str, Any]:
        """One patient message in, one safe reply out. The gate runs on every message and is audited."""
        text = body.get("text")
        lang = body.get("lang")
        if not isinstance(text, str) or not text.strip() or len(text) > chat.MAX_TEXT:
            raise error(422, "MESSAGE_MALFORMED", f"text must be a non-empty string of at most {chat.MAX_TEXT} characters.")
        if lang is not None and lang not in ("en", "ur", "roman"):
            raise error(422, "MESSAGE_MALFORMED", "lang must be 'en', 'ur' or 'roman'.")
        with engine.begin() as c:
            typed_text_intake(c, intake_id, user["id"], body.get("region"), error)
            return chat.handle_patient_message(c, intake_id, user["id"], text, lang)

    @app.get("/intakes/{intake_id}/chat")
    def get_chat(intake_id: str, since: str | None = None, limit: str | None = None,
                 user: dict[str, Any] = Depends(current_user)) -> dict[str, Any]:
        """The conversation, oldest first. The patient reads their own; a doctor reads any.

        `since` (a message id) returns only newer messages, for polling; `limit` (1 to 500) caps how many. Without them: all,
        as before. `lastId` is the newest message id of the thread: keep it as the next `since` once everything is read.
        `moreAvailable` says a `limit` cut the list short. `doctorReplied` and `lastDoctorMessageId` tell a patient a doctor answered.
        """
        after, cap = whole_number(since, "since", 0), whole_number(limit, "limit", 1, 500)
        with engine.begin() as c:
            readable_intake(c, intake_id, user)
            if user["role"] == "doctor":
                store.record_doctor_action(c, intake_id, user["id"], "viewed_thread")
            thread = threads.get_thread(c, intake_id)
            shown = threads.messages(c, intake_id, after, cap) if thread else []
            last = threads.last_message_id(c, intake_id) if thread else 0
            signal = threads.doctor_reply_signal(c, intake_id) if thread else {
                "doctorReplied": False, "lastDoctorMessageId": None, "lastDoctorMessageAt": None}
            return {"intakeId": intake_id, "status": thread["status"] if thread else None, "messages": shown,
                    "lastId": last, "moreAvailable": bool(shown) and shown[-1]["id"] < last, **signal}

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
            thread = {**thread, "patientName": threads.patient_name(c, thread["patientId"])}
            return {"thread": thread, "messages": threads.messages(c, intake_id),
                    "latestDraft": history[-1] if history else None, "draftHistory": history}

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
        """Approve the latest draft: its reply text becomes a doctor message the patient can read."""
        with engine.begin() as c:
            readable_intake(c, intake_id, user)
            escalated_thread(c, intake_id)
            version = body.get("version")
            if not isinstance(version, int) or isinstance(version, bool):
                raise error(422, "APPROVAL_MALFORMED", "version (the draft version being approved) is required.")
            try:
                draft = threads.approve(c, intake_id, user["id"], version)
            except LookupError:
                raise error(404, "DRAFT_NOT_FOUND", "There is no draft to approve.") from None
            except ValueError as problem:
                raise error(409, "STALE_DRAFT", str(problem)) from problem
            except threads.ReplyBlocked as blocked:
                raise error(422, "REPLY_BLOCKED", f"This reply cannot be sent to a patient ({blocked}). Reword it and save it again.") from blocked
            store.record_doctor_action(c, intake_id, user["id"], "approved_reply")
            return {"draft": draft, "threadStatus": threads.DOCTOR_REPLIED}
