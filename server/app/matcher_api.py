# ruff: noqa: B008 - Depends() and Body() in argument defaults are how FastAPI declares inputs
"""HTTP routes for the write-in matcher. Draft, awaiting clinician review. Contract: docs/server-api.md.

POST /answers/match                      one write-in in, a match out (nothing is answered yet)
POST /answers/match/{match_id}/confirm   the patient's "yes, that is what I meant": the ONLY step that turns a
                                         matched option into a real answer, through the normal answer store and gate

Field names follow the agreed matcher spec (snake_case: question_id, option_id, needs_confirm, red_flag_hit).
The model can be replaced in tests with app.state.match_llm.
"""

from collections.abc import Callable
from datetime import UTC, datetime, timedelta
from typing import Any

from fastapi import Body, Depends, FastAPI
from sqlalchemy import Engine

from app import chat_api, matcher, matches, phrase_detector, store, threads
from app import llm as groq_llm
from app.gate import Bank, bank_for
from app.report import referral_for

LANGS = ("en", "ur", "roman")
LIMIT_PER_HOUR = 30  # write-ins per intake per hour: a cost and abuse guard on the model


def add_routes(app: FastAPI, engine: Engine, *, patient: Callable, error: Callable) -> None:
    app.state.match_llm = None

    def question_for(question_id: Any, bank: Bank, region: str) -> dict[str, Any]:
        """A safety question of the intake's own bank, or one of the region's narrowing questions (their ids never overlap)."""
        question = bank.by_id.get(question_id) if isinstance(question_id, str) else None
        if question is None:
            question = matcher.narrowing_question(region, question_id)
        if question is None:
            raise error(422, "MATCH_MALFORMED", "question_id is not a known safety or narrowing question.")
        if question["type"] not in matcher.SUPPORTED:
            raise error(422, "MATCH_UNSUPPORTED", "Only yes/no and choice questions can be answered in your own words.")
        return question

    def escalate_if_red_flag(c, intake_id: str, patient_id: str, gate: dict[str, Any], trigger: dict[str, Any]) -> str:
        if gate["verdict"] == "RED_FLAG":
            return threads.escalate_open_thread(c, intake_id, patient_id, gate, trigger, {"match": True})
        thread = threads.get_thread(c, intake_id)
        return thread["status"] if thread else threads.OPEN

    @app.post("/answers/match")
    def match(body: dict[str, Any] = Body(...), user: dict[str, Any] = Depends(patient)) -> dict[str, Any]:
        """Read one write-in. A red flag in it escalates through the normal gate; otherwise nothing is answered yet."""
        intake_id, text, lang = body.get("intake_id"), body.get("text"), body.get("lang", "en")
        if not isinstance(intake_id, str) or not 0 < len(intake_id.strip()) <= 200:
            raise error(422, "MATCH_MALFORMED", "intake_id is required.")
        if not isinstance(text, str) or not text.strip() or len(text) > matcher.MAX_TEXT:
            raise error(422, "MATCH_MALFORMED", f"text must be non-empty and at most {matcher.MAX_TEXT} characters.")
        if lang not in LANGS:
            raise error(422, "MATCH_MALFORMED", "lang must be 'en', 'ur' or 'roman'.")
        if lang not in phrase_detector.READY_LANGUAGES:
            raise error(409, "LANGUAGE_NOT_ENABLED", "Typed matching is not available in this language yet. Nothing was stored.")
        report_unavailable = body.get("report_unavailable", False)
        if not isinstance(report_unavailable, bool):
            raise error(422, "MATCH_MALFORMED", "report_unavailable must be true or false.")
        intake_id, text = intake_id.strip(), text.strip()

        with engine.begin() as c:
            region = chat_api.typed_text_intake(c, intake_id, user["id"], body.get("region"), error)
            bank = bank_for(region)
            question = question_for(body.get("question_id"), bank, region)  # read from the intake's OWN bank and region
            if matches.recent_count(c, intake_id, datetime.now(UTC) - timedelta(hours=1)) >= LIMIT_PER_HOUR:
                raise error(429, "RATE_LIMITED", "Too many answers in your own words. Please use the answer buttons.")

            llm = app.state.match_llm or matcher.default_llm()
            result = matcher.match_text(question, text, lang, llm, region)
            used_model = llm is not None and result.reason not in (
                "phrase_detector", "red_flag_other_question", "instruction_like_text")
            match_id = matches.record_match(c, intake_id, question["questionId"], text, lang, result,
                                            getattr(llm, "label", None) or groq_llm.model_name() if used_model else "none")

            thread_status = (threads.get_thread(c, intake_id) or {"status": threads.OPEN})["status"]
            opened: list[str] = []
            if result.hits:  # a phrase hit is recorded and opens the fixed question; it never creates an answer (formats v3)
                opened = store.record_detector_hits(c, intake_id, "match", match_id, result.hits)
                gate = store.run_gate(c, intake_id, "answer_match")
                threads.note_new_danger(c, intake_id, gate, {"match_id": match_id, "detected": opened}, typed=True)
                thread_status = escalate_if_red_flag(c, intake_id, user["id"], gate,
                                                     {"match_id": match_id, "detected": opened})
            escalated = thread_status != threads.OPEN

        out = {
            "match_id": match_id,
            "option_id": result.option_id,
            "confidence": round(result.confidence, 2),
            "needs_confirm": result.needs_confirm,
            "red_flag_hit": result.red_flag_hit,
            "result": result.result,
            "escalated": escalated,
            "opened_question_ids": opened,  # fixed questions a phrase hit opened: ask them now; nothing was answered
            "message": referral_for(region) if escalated and result.red_flag_hit else None,
        }
        if report_unavailable:  # only on request: a phone that does not know the key refuses the whole reply
            out["could_not_run"] = matcher.could_not_run(result)
        return out

    @app.post("/answers/match/{match_id}/confirm")
    def confirm(match_id: int, body: dict[str, Any] = Body(...), user: dict[str, Any] = Depends(patient)) -> dict[str, Any]:
        """The patient's reply to "did we understand you?". Only a confirmed option becomes a real answer."""
        confirmed, final = body.get("confirmed"), body.get("final_option_id")
        if not isinstance(confirmed, bool) or (final is not None and not isinstance(final, str)):
            raise error(422, "CONFIRM_MALFORMED", "confirmed (true or false) is required; final_option_id is a string.")
        with engine.begin() as c:
            found = matches.get_match(c, match_id)
            intake = store.get_intake(c, found["intake_id"]) if found else None
            if found is None or intake is None or intake["patient_id"] != user["id"]:
                raise error(403, "NOT_YOUR_MATCH", "This match does not belong to your account.")  # same answer for missing
            bank = bank_for(intake["region"])
            if bank is None or not phrase_detector.supports(intake["region"]):
                raise error(409, "REGION_NOT_ENABLED", store.NO_PHRASE_LIST_MESSAGE)
            if matches.get_confirmation(c, match_id) is not None:
                raise error(409, "ALREADY_CONFIRMED", "This match was already confirmed or rejected.")
            question = bank.by_id.get(found["question_id"]) or matcher.narrowing_question(intake["region"], found["question_id"])
            option = None
            if confirmed:
                option = final if final is not None else found["option_id"]
                options = {o["id"]: o for o in matcher.options_for(question)}
                if option is None:
                    raise error(422, "CONFIRM_MALFORMED", "Nothing was matched; send final_option_id to answer.")
                if option not in options:
                    raise error(422, "CONFIRM_MALFORMED", "final_option_id is not an option of this question.")
                if not question.get("narrowing"):  # a narrowing answer is the phone's own: nothing is stored for it here
                    store.add_answer_event(c, {
                        "idempotencyKey": f"matchconfirm-{match_id}", "intakeId": found["intake_id"],
                        "contentVersion": bank.content_version,  # the intake's own bank, never always the shoulder's
                        "answer": {"questionId": question["questionId"], "type": question["type"],
                                   "value": options[option]["value"], "state": "answered"}})
            matches.record_confirmation(c, found, confirmed, option)
            gate = store.run_gate(c, found["intake_id"], "answer_match_confirmed" if confirmed else "answer_match_rejected")
            if confirmed:  # a rejected match enters nothing
                threads.note_new_danger(c, found["intake_id"], gate, {"match_id": match_id, "confirmed": option},
                                        entered={question["questionId"]})
            thread_status = escalate_if_red_flag(c, found["intake_id"], user["id"], gate,
                                                 {"match_id": match_id, "confirmed": option})
        return {"status": "confirmed" if confirmed else "rejected", "option_id": option,
                "gate": {"verdict": gate["verdict"], "level": gate.get("level")},
                "escalated": thread_status != threads.OPEN}
