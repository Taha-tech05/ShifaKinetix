"""HTTP API. Demo only, not for real patients. Contracts are documented in docs/server-api.md.

Rules enforced here, on the server, whatever the client says:
- every request except /health, dev login, register and login needs a bearer token;
- a patient can only reach their own intakes;
- the gate is recomputed from stored answers before anything else runs;
- narrowing, ranking and the write-up run only when that gate is SAFE;
- the differential is returned to doctor accounts only.
"""

# ruff: noqa: B008 - Depends() and Body() in argument defaults are how FastAPI declares inputs

import os
from datetime import UTC, datetime
from typing import Any

from fastapi import Body, Depends, FastAPI, HTTPException
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from sqlalchemy import Engine
from sqlalchemy.exc import IntegrityError

from app import (
    accounts_api,
    ai_draft,
    assignment,
    care_status,
    case_send,
    chat,
    chat_api,
    checkin,
    db,
    description_api,
    doctors,
    evidence,
    followup,
    matcher_api,
    progress,
    question_muscles,
    store,
    threads,
    visibility,
)
from app import llm as llm_module
from app.conditions import conditions_for
from app.gate import Bank, bank_for, is_valid_answer
from app.narrowing import SPECS, narrow
from app.rag import pgvector_store
from app.ranking import rank
from app.report import BANNER, REFERRAL, REFERRAL_GENERIC, build_patient_report
from app.writeup import LABEL, LLM, write_doctor_summary

INCOMPLETE = "Please finish the safety questions before continuing."


def error(status: int, code: str, message: str) -> HTTPException:
    headers = {"WWW-Authenticate": "Bearer"} if status == 401 else None
    return HTTPException(status_code=status, detail={"code": code, "message": message}, headers=headers)


def _text(value: Any, limit: int = 200) -> bool:
    return isinstance(value, str) and 0 < len(value.strip()) <= limit


def _check_envelope(event: dict[str, Any], body_key: str) -> Bank:
    """Check an event's envelope and return the safety bank it is for.

    `region` is optional: absent means the shoulder, so every event written before it existed is still accepted. A region that
    has no bank is rejected (422, nothing stored); it is never read as the shoulder. `contentVersion` must be the version of THAT
    region's bank.
    """
    if not (_text(event.get("idempotencyKey")) and _text(event.get("intakeId")) and _text(event.get("contentVersion"), 100)):
        raise error(422, "EVENT_MALFORMED", "idempotencyKey, intakeId and contentVersion are required strings.")
    if not isinstance(event.get(body_key), dict):
        raise error(422, "EVENT_MALFORMED", f"{body_key} must be an object.")
    bank = bank_for(event.get("region", store.DEFAULT_REGION))
    if bank is None:
        raise error(422, "REGION_UNSUPPORTED",
                    "The server has no safety questions for this region. Keep the data on the phone; nothing was stored.")
    if event["contentVersion"] != bank.content_version:
        raise error(409, "CONTENT_VERSION_MISMATCH",
                    f"Server safety content for {bank.region} is {bank.content_version}; the event was written for "
                    f"{event['contentVersion']}. Keep the event queued and update the app.")
    return bank


def _entered(body_key: str, event: dict[str, Any], context_before: dict[str, Any]) -> set[str]:
    """The ids this upload entered. An answer counts even when it repeats the last one. A context snapshot carries everything
    again each time, so only the entries that changed count; malformed entries are left to the gate, which fails closed."""
    body = event[body_key]
    if body_key == "answer":
        return {body["questionId"]} if isinstance(body.get("questionId"), str) else set()
    out: set[str] = set()
    for key, id_key in (("appAnswers", "questionId"), ("movements", "movementId")):
        old, new = context_before.get(key), body.get(key)
        before = old if isinstance(old, list) else []
        for item in new if isinstance(new, list) else []:
            if item not in before and isinstance(item, dict) and isinstance(item.get(id_key), str):
                out.add(item[id_key])
    return out


def create_app(database_url: str | None = None, dev_login: bool | None = None, writer: LLM | None = None) -> FastAPI:
    engine: Engine = db.make_engine(database_url)
    allow_dev_login = os.environ.get("SHIFA_DEV_LOGIN") == "1" if dev_login is None else dev_login
    app = FastAPI(title="ShifaKinetix server", description="Demo only, not for real patients.")
    app.state.engine = engine
    app.state.draft_llm = None  # tests set this; otherwise the configured model (SD-10)
    app.state.rag_index = None  # tests set this; otherwise the local corpus named by RAG_CHUNKS_PATH, if any
    rag_loaded: list[bool] = [False]

    def reference_index():
        """The retrieval index, loaded once and only when first needed: the pgvector store (RAG_BACKEND=pgvector) or the keyword index (RAG_CHUNKS_PATH). None when neither is configured."""
        if app.state.rag_index is None and not rag_loaded[0]:
            rag_loaded[0] = True
            app.state.rag_index = pgvector_store.load_reference_index(engine)
        return app.state.rag_index

    # ------------------------------------------------------------ identity

    # Declared as a security scheme so /docs shows an Authorize button. A plain header parameter named
    # "Authorization" is dropped by the docs page, so the token was never sent from there.
    bearer = HTTPBearer(auto_error=False, description="Token from POST /auth/dev-login or python -m app.seed.")

    def current_user(credentials: HTTPAuthorizationCredentials | None = Depends(bearer)) -> dict[str, Any]:
        token = credentials.credentials.strip() if credentials is not None else ""
        if not token:
            raise error(401, "NOT_AUTHENTICATED", "Send 'Authorization: Bearer <token>'.")
        with engine.connect() as c:
            user = store.user_for_token(c, token)
        if user is None:
            raise error(401, "NOT_AUTHENTICATED", "The token is unknown or has expired.")
        if user["role"] == "doctor":  # its own transaction, so it is kept even when the request itself only reads (SD-4)
            with engine.begin() as c:
                visibility.refresh(c)
        return user

    def doctor(user: dict[str, Any] = Depends(current_user)) -> dict[str, Any]:
        if user["role"] != "doctor":
            raise error(403, "DOCTOR_ONLY", "This is available to doctor accounts only.")
        return user

    def patient(user: dict[str, Any] = Depends(current_user)) -> dict[str, Any]:
        if user["role"] != "patient":
            raise error(403, "PATIENT_ONLY", "Only the patient's own account can sync an intake.")
        return user

    def readable_intake(c, intake_id: str, user: dict[str, Any], *, allow_expired: bool = False) -> dict[str, Any]:
        """Who may read an intake: an ALLOW-LIST. A patient reads their own; a doctor reads any that no other doctor holds; every other role (the
        physiotherapist, or one added later) is refused until someone decides what it may see. An unknown role is never
        treated as a doctor, and the refusal comes before the lookup, so it cannot be used to probe which intake ids exist."""
        if user["role"] not in ("patient", "doctor"):
            raise error(403, "ROLE_NOT_ALLOWED", "This account type cannot read intakes.")
        intake = store.get_intake(c, intake_id)
        if user["role"] == "patient" and (intake is None or intake["patient_id"] != user["id"]):
            # Same answer for "not yours" and "does not exist", so intake ids cannot be probed.
            raise error(403, "NOT_YOUR_INTAKE", "This intake does not belong to your account.")
        if intake is None:
            raise error(404, "INTAKE_NOT_FOUND", "No intake with this id.")
        if user["role"] == "doctor" and visibility.assigned_elsewhere(c, intake_id, user["id"]):  # SD-4
            raise error(403, "ASSIGNED_TO_ANOTHER_DOCTOR", "This assessment is assigned to another doctor.")
        if not allow_expired and progress.expired(store.progress_row(c, intake_id)):
            raise error(410, "INTAKE_EXPIRED", "This unfinished assessment expired after 30 days.")
        return intake

    # ------------------------------------------------------------ general

    @app.get("/health")
    def health() -> dict[str, str]:
        return {"status": "ok"}

    @app.post("/auth/dev-login")
    def dev_login_route(body: dict[str, Any] = Body(...)) -> dict[str, Any]:
        """Development only: issue a token for a named demo user. Off unless SHIFA_DEV_LOGIN=1."""
        if not allow_dev_login:
            raise error(404, "NOT_FOUND", "Not found.")
        if not _text(body.get("userId"), 100) or body.get("role") not in store.ROLES:
            raise error(422, "LOGIN_MALFORMED", "userId and role ('patient', 'doctor' or 'physiotherapist') are required.")
        try:
            with engine.begin() as c:
                user = store.upsert_user(c, body["userId"].strip(), body["role"], str(body.get("displayName") or ""))
                token, expires = store.create_session(c, user["id"])
        except ValueError as problem:
            raise error(409, "ROLE_CONFLICT", str(problem)) from problem
        return {"token": token, "tokenType": "Bearer", "expiresAt": expires.isoformat(), "user": user}

    @app.get("/auth/me")
    def me(user: dict[str, Any] = Depends(current_user)) -> dict[str, Any]:
        return user

    # ------------------------------------------------------------ offline sync

    def tell_the_doctor(c, intake_id: str, patient_id: str, gate: dict[str, Any]) -> None:
        """A red flag from an upload reaches the doctor's messages, in every region: once per intake (a retry changes nothing),
        no typed words, no AI text to the patient. The server has no "unfinished assessment" state, so every uploaded red flag
        is raised (how to treat an unfinished record, once early upload exists, is doctor question D11)."""
        if gate["verdict"] == "RED_FLAG":
            threads.escalate_open_thread(c, intake_id, patient_id, gate, {"source": "sync", "detected": []}, {"sync": True},
                                         reuse_gate=True)  # the upload's gate run is already in the audit log

    def sync(event: dict[str, Any], user: dict[str, Any], body_key: str, table, add) -> dict[str, Any]:
        bank = _check_envelope(event, body_key)
        for attempt in (1, 2):
            try:
                with engine.begin() as c:
                    previous = store.find_event(c, table, event["idempotencyKey"])
                    if previous is not None:
                        if previous["request_hash"] != store.request_hash(event):
                            raise error(409, "IDEMPOTENCY_KEY_REUSED",
                                        "This idempotencyKey was already used for a different event.")
                        intake = store.get_intake(c, previous["intake_id"])
                        if intake is None or intake["patient_id"] != user["id"]:
                            raise error(403, "NOT_YOUR_INTAKE", "This intake does not belong to your account.")
                        if progress.expired(store.progress_row(c, previous["intake_id"])):
                            raise error(410, "INTAKE_EXPIRED", "This unfinished assessment expired after 30 days.")
                        gate = store.run_gate(c, previous["intake_id"], f"{body_key}_sync_retry")
                        tell_the_doctor(c, previous["intake_id"], user["id"], gate)
                        return {"status": "duplicate", "eventSeq": previous["seq"], "gate": gate}
                    intake = store.get_intake(c, event["intakeId"])
                    if intake is None:
                        store.create_intake(c, event["intakeId"], user["id"], event["contentVersion"], bank.region)
                    elif intake["patient_id"] != user["id"]:
                        raise error(403, "NOT_YOUR_INTAKE", "This intake does not belong to your account.")
                    elif intake["region"] != bank.region:  # the region is fixed when the intake is created
                        raise error(409, "REGION_MISMATCH",
                                    "This intake was started for a different body region. Start a new assessment for this region.")
                    if progress.expired(store.progress_row(c, event["intakeId"])):
                        raise error(410, "INTAKE_EXPIRED", "This unfinished assessment expired after 30 days.")
                    context_before = store.current_context(c, event["intakeId"])
                    seq = add(c, event)
                    gate = store.run_gate(c, event["intakeId"], f"{body_key}_sync")
                    threads.note_new_danger(c, event["intakeId"], gate, {"source": "sync", "detected": []},
                                            entered=_entered(body_key, event, context_before))
                    tell_the_doctor(c, event["intakeId"], user["id"], gate)
                    return {"status": "stored", "eventSeq": seq, "gate": gate}
            except IntegrityError:
                # Two copies of the same event (or of an intake's first event) arrived together: retry once,
                # and the second pass finds the row the other request committed.
                if attempt == 2:
                    raise error(503, "TRY_AGAIN", "The event could not be saved. Keep it queued and retry.") from None
        raise AssertionError("unreachable")

    def acknowledged(event: dict[str, Any], outcome: dict[str, Any], **extra: Any) -> dict[str, Any]:
        return {
            "status": outcome["status"],  # "stored" or "duplicate": either way it is durably saved
            "idempotencyKey": event["idempotencyKey"],
            "intakeId": event["intakeId"],
            "eventSeq": outcome["eventSeq"],
            "contentVersion": event["contentVersion"],  # checked equal to the region's bank version
            "serverTime": datetime.now(UTC).isoformat(),
            **extra,
            "gate": outcome["gate"],
        }

    @app.post("/sync/answers")
    def sync_answer(event: dict[str, Any] = Body(...), user: dict[str, Any] = Depends(patient)) -> dict[str, Any]:
        """Store one safety-answer event. Replies only after the event and its audit row are committed."""
        bank = _check_envelope(event, "answer")
        if not _text(event["answer"].get("questionId")):
            raise error(422, "EVENT_MALFORMED", "answer.questionId is required.")
        outcome = sync(event, user, "answer", db.answer_events, store.add_answer_event)
        # An invalid answer is still stored and acknowledged, so the queue is never blocked by it;
        # the gate then fails closed (INPUT_INVALID) until a valid answer to that question arrives.
        return acknowledged(event, outcome, answerValid=is_valid_answer(event["answer"], bank))

    @app.post("/sync/context")
    def sync_context(event: dict[str, Any] = Body(...), user: dict[str, Any] = Depends(patient)) -> dict[str, Any]:
        """Store one context snapshot: {regionId, appAnswers, movements}. The latest snapshot is the current one."""
        outcome = sync(event, user, "context", db.context_events, store.add_context_event)
        return acknowledged(event, outcome)

    # ------------------------------------------------------------ reads

    whole_number = chat_api.paging_number(error)

    @app.get("/intakes")
    def list_intakes(limit: str | None = None, offset: str | None = None,
                     user: dict[str, Any] = Depends(current_user)) -> dict[str, Any]:
        """Assessments, newest first. A doctor sees all except those another doctor holds (SD-4); a patient sees only their
        own; nobody else sees any (an allow-list).

        `lastGateVerdict` is the verdict of the last gate run in the audit log, or null if there is none. Listing runs no gate, and
        null is never to be read as safe: open the assessment for a fresh result. `limit` 1 to 200 (default 50), `total` counts all.
        """
        if user["role"] not in ("patient", "doctor"):
            raise error(403, "ROLE_NOT_ALLOWED", "This account type cannot read intakes.")
        cap, skip = whole_number(limit, "limit", 1, 200), whole_number(offset, "offset", 0)
        own = user["id"] if user["role"] == "patient" else None
        reader = user["id"] if user["role"] == "doctor" else None
        with engine.begin() as c:
            rows = store.list_intakes(c, own, cap or 50, skip or 0, reader)
            if own is None:
                rows = [{**r, "patientName": threads.patient_name(c, r["patientId"])} for r in rows]
            else:
                rows = care_status.with_care_status(c, [{k: v for k, v in r.items() if k != "patientId"} for r in rows])
            return {"intakes": rows, "total": store.count_intakes(c, own, reader)}

    @app.get("/intakes/{intake_id}/gate")
    def gate(intake_id: str, user: dict[str, Any] = Depends(current_user)) -> dict[str, Any]:
        with engine.begin() as c:
            readable_intake(c, intake_id, user)
            return store.run_gate(c, intake_id, "gate_read")

    @app.get("/intakes/{intake_id}/report")
    def patient_report(intake_id: str, user: dict[str, Any] = Depends(current_user)) -> dict[str, Any]:
        """Patient-safe report. Never contains the differential, a condition name or a score."""
        with engine.begin() as c:
            region = readable_intake(c, intake_id, user)["region"]
            verdict = store.run_gate(c, intake_id, "patient_report")["verdict"]
            context = store.current_context(c, intake_id)
        base = {"audience": "patient", "intakeId": intake_id, "banner": BANNER, "talkToDoctor": True}
        if verdict == "RED_FLAG":
            return {**base, "status": "REFER", "message": REFERRAL if region == store.DEFAULT_REGION else REFERRAL_GENERIC}
        if verdict == "CLARIFY":
            return {**base, "status": "INCOMPLETE", "message": INCOMPLETE}
        if region not in SPECS:  # SAFE, but this region has no movement narrowing: nothing further to show
            return {**base, "status": "READY", **build_patient_report({"candidates": [], "cluster": False})}
        movements, _ = store.usable_movements(context.get("movements"), region)
        return {**base, "status": "READY", **build_patient_report(narrow(movements, region))}

    @app.get("/intakes/{intake_id}/doctor-report")
    def doctor_report(intake_id: str, include: str | None = None, user: dict[str, Any] = Depends(doctor)) -> dict[str, Any]:
        """Doctor-only report in the shape of mobile/src/reports/doctorReport.ts, plus optional extras.

        `include=completion` adds `completion`: `in_progress`, `complete` or `not_recorded` (SD-6). Only on request: the phone's
        report check refuses a key it does not know. Without it the report is exactly as before."""
        if include is not None and include != "completion":
            raise error(422, "INCLUDE_UNKNOWN", "include can only be 'completion'.")
        with engine.begin() as c:
            region = readable_intake(c, intake_id, user)["region"]
            completion = progress.view(c, intake_id)["completion"] if include == "completion" else None
            gate_output = store.run_gate(c, intake_id, "doctor_report")
            answers, _ = store.gate_inputs(c, intake_id)
            canonical = store.current_answers(c, intake_id)
            context = store.current_context(c, intake_id)
            description = description_api.doctor_payload(c, intake_id)
            ai_chat = chat.ai_chat_history(c, intake_id)
            store.record_doctor_action(c, intake_id, user["id"], "viewed_doctor_report")
        report: dict[str, Any] = {
            "audience": "doctor",
            "label": LABEL,
            "intakeId": intake_id,
            "region": region,
            "facts": store.facts(answers, context, region),
            "gate": gate_output,
            "differential": [],
            "banner": BANNER,
            "downstream": "blocked_by_gate",
            "narrowing": None,
            "selection": store.saved_selection(context),  # doctor-only; the patient report never carries it
            "painTrace": store.saved_pain_trace(context),  # doctor-only, strictly validated context; never a safety input
            "muscleNote": None,
            "movementsNotUsed": [],
            "evidence": None,
            "description": description,
            # the AI chat the patient had before asking for a doctor (patient messages and the AI's replies), oldest first
            "aiChat": ai_chat,
        }
        if completion is not None:
            report["completion"] = completion
        if gate_output["verdict"] != "SAFE":
            return report  # no narrowing, ranking or model output for a patient the gate has stopped

        def muscles(movements: list[dict[str, Any]]) -> tuple[dict[str, Any], bool]:
            """(narrowing, from_questions). A region whose patients do no movements is ranked from the fixed muscle questions
            (app/question_muscles.py); every other region, and any intake that did upload movements, from the movements."""
            if region in question_muscles.BANKS and not movements:
                return question_muscles.narrow_from_answers(context.get("appAnswers"), region), True
            return narrow(movements, region), False

        if conditions_for(region) is None or region not in SPECS:
            # No condition table exists for this region yet, so there is NO ranked differential, no write-up and no evidence:
            # the doctor gets the gate result, the facts and the movement narrowing only. (Never another region's conditions.)
            if region in SPECS:
                movements, ignored = store.usable_movements(context.get("movements"), region)
                report.update(downstream="no_condition_table", narrowing=muscles(movements)[0], movementsNotUsed=ignored)
            else:
                report.update(downstream="no_condition_table")
            return report

        movements, ignored = store.usable_movements(context.get("movements"), region)
        try:
            ranking = rank(canonical, movements, context.get("regionId"), region)
        except ValueError:
            ranking = rank(canonical, movements, None, region)  # an unrecognised tapped id is treated as not recorded
        narrowing, from_questions = muscles(movements)
        write_up = write_doctor_summary(ranking, narrowing, writer, from_questions=from_questions)
        explained = {item["conditionId"]: item["explanation"] for item in write_up["items"]}
        report.update(
            downstream="ranked",
            narrowing=narrowing,
            muscleNote=write_up["muscleNote"],
            movementsNotUsed=ignored,
            writeUpBy=write_up["generatedBy"],
            evidence=evidence.evidence_for(ranking, context.get("regionId"), reference_index()),
            differential=[
                {
                    "condition": item["name"],
                    "reason": f"{explained[item['conditionId']]} ({item['uncertainty']}.)",
                    "source": item["source"],
                    "conditionId": item["conditionId"],
                    "rank": position,
                    "flagged": item["flagged"],
                    "score": item["score"],
                    "matchedFacts": item["matchedFacts"],
                    "contradictedFacts": item["contradictedFacts"],
                    "unknownFacts": item["unknownFacts"],
                    "rankRationale": item["rankRationale"],
                    "label": item["label"],
                }
                for position, item in enumerate(ranking, start=1)
            ],
        )
        return report

    @app.post("/intakes/{intake_id}/ai-soap")
    def ai_soap(intake_id: str, user: dict[str, Any] = Depends(doctor)) -> dict[str, Any]:
        """A grounded S / O / A / P wording for the doctor's SOAP card, for any case the doctor may read (Taha, 2026-12-07).

        OFF unless SHIFA_AI_DRAFT=1 (`409 AI_DRAFT_OFF`). The model sees the structured facts and the verified reference excerpts of the
        top-ranked condition (app/evidence.py), writes wording only, and the output is filtered. Nothing is stored and nothing reaches
        the patient: the doctor edits it and approves it. A model failure gives `by: "code"` and the phone keeps its own text."""
        with engine.begin() as c:
            readable_intake(c, intake_id, user)
            if not ai_draft.enabled():
                raise HTTPException(409, {"code": "AI_DRAFT_OFF", "message": "The AI suggestion is switched off on this server."})
        report = doctor_report(intake_id, None, user)
        gate_output = report["gate"]
        red_flag = gate_output["verdict"] == "RED_FLAG"
        top = (report.get("differential") or [None])[0]
        found = (report.get("evidence") or {}).get("items") or []
        passages = next((i["passages"] for i in found if top and i.get("conditionId") == top.get("conditionId")), [])
        prompt = ai_draft.grounded_input(report.get("region") or "", gate_output, report["facts"], passages)
        configured = (lambda system, text: llm_module.chat(system, text, json_mode=True)) if llm_module.available() else None
        result = ai_draft.suggest_soap(app.state.draft_llm or configured, prompt, red_flag)
        with engine.begin() as c:
            store.record_doctor_action(c, intake_id, user["id"], "requested_ai_soap")
        if isinstance(result, str):
            return {"by": "code", "reason": result, "soap": None, "sources": [], "label": None}
        sources = [{"title": p["title"], "source": p["source"], "quote": p["quote"]} for p in passages]
        return {"by": "ai", "reason": None, "soap": result, "sources": sources,
                "label": ai_draft.GROUNDED_LABEL if sources else ai_draft.PLAIN_LABEL,
                "referenceLabel": (report.get("evidence") or {}).get("label") if sources else None}

    @app.get("/intakes/{intake_id}/audit")
    def audit(intake_id: str, user: dict[str, Any] = Depends(doctor)) -> dict[str, Any]:
        """Doctor-only history: every gate run, every answer as first given and as changed, every context snapshot."""
        with engine.begin() as c:
            readable_intake(c, intake_id, user)
            store.record_doctor_action(c, intake_id, user["id"], "viewed_audit")
            return store.history(c, intake_id)

    chat_api.add_routes(app, engine, patient=patient, doctor=doctor, current_user=current_user,
                        readable_intake=readable_intake, error=error)
    matcher_api.add_routes(app, engine, patient=patient, error=error)
    progress.add_routes(app, engine, patient=patient, current_user=current_user, readable_intake=readable_intake,
                        error=error)
    doctors.add_routes(app, engine, current_user=current_user, error=error)
    assignment.add_routes(app, engine, patient=patient, doctor=doctor, current_user=current_user,
                          readable_intake=readable_intake, error=error)
    case_send.add_routes(app, engine, patient=patient, doctor=doctor, current_user=current_user,
                         readable_intake=readable_intake, error=error, whole_number=whole_number)
    accounts_api.add_routes(app, engine, error=error)
    checkin.add_routes(app, engine, patient=patient, current_user=current_user,
                       readable_intake=readable_intake, error=error)
    followup.add_routes(app, engine, patient=patient, doctor=doctor, current_user=current_user,
                        readable_intake=readable_intake, error=error, case_state=case_send.state_of)
    description_api.add_routes(app, engine, patient=patient, current_user=current_user,
                               readable_intake=readable_intake, error=error)
    return app
