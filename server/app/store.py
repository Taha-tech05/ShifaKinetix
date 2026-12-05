"""Database operations for intakes, sync events, gate runs and reports.

Every function takes an open connection, so each API request is one
transaction: an event is acknowledged only after it and its audit row are
committed. The gate is always recomputed from the stored answers; a verdict
sent by a client is never read.
"""

import hashlib
import json
import math
import secrets
from datetime import UTC, datetime, timedelta
from typing import Any

from sqlalchemy import Connection, func, insert, select

from app import db
from app.audit import build_row
from app.gate import CONTENT_VERSION, POLICY, SHOULDER, bank_for, is_valid_answer
from app.narrowing import spec_for
from app.pain_zones import clean_location, zone_label
from app.session_gate import (
    COMPLETED_MOVEMENT_STATES,
    canonical_ids,
    evaluate_session_gate,
    followup_evidence,
)
from app.visibility import visible_to

DEFAULT_REGION = "shoulder"  # the region of every intake that has none recorded
NO_PHRASE_LIST_MESSAGE = (
    "Writing in your own words is not available for this body region yet. Please use the answer buttons, or talk to a doctor about this area."
)

SESSION_HOURS = 12
#: A physiotherapist can sign in but has NO access to any intake or doctor route until the doctor and Zaid decide what that role may see.
ROLES = ("patient", "doctor", "physiotherapist")


def _iso(value: datetime | None) -> str | None:
    if value is None:
        return None
    return (value if value.tzinfo else value.replace(tzinfo=UTC)).astimezone(UTC).isoformat()


def request_hash(payload: Any) -> str:
    return hashlib.sha256(json.dumps(payload, sort_keys=True, separators=(",", ":")).encode()).hexdigest()


# ---------------------------------------------------------------- users and sessions


def upsert_user(c: Connection, user_id: str, role: str, display_name: str = "") -> dict[str, Any]:
    if role not in ROLES:
        raise ValueError(f"role must be one of {ROLES}")
    existing = c.execute(select(db.users).where(db.users.c.id == user_id)).mappings().first()
    if existing is None:
        c.execute(insert(db.users).values(id=user_id, role=role, display_name=display_name))
        return {"id": user_id, "role": role, "displayName": display_name}
    if existing["role"] != role:
        raise ValueError("user already exists with a different role")
    return {"id": existing["id"], "role": existing["role"], "displayName": existing["display_name"]}


def create_session(c: Connection, user_id: str) -> tuple[str, datetime]:
    """Return a new bearer token. Only its hash is stored."""
    token = secrets.token_urlsafe(32)
    expires = datetime.now(UTC) + timedelta(hours=SESSION_HOURS)
    c.execute(insert(db.sessions).values(
        token_hash=hashlib.sha256(token.encode()).hexdigest(), user_id=user_id, expires_at=expires))
    return token, expires


def user_for_token(c: Connection, token: str) -> dict[str, Any] | None:
    row = c.execute(
        select(db.users.c.id, db.users.c.role, db.users.c.display_name, db.sessions.c.expires_at)
        .join(db.sessions, db.sessions.c.user_id == db.users.c.id)
        .where(db.sessions.c.token_hash == hashlib.sha256(token.encode()).hexdigest())
    ).mappings().first()
    if row is None:
        return None
    expires = row["expires_at"] if row["expires_at"].tzinfo else row["expires_at"].replace(tzinfo=UTC)
    if expires <= datetime.now(UTC):
        return None
    return {"id": row["id"], "role": row["role"], "displayName": row["display_name"]}


# ---------------------------------------------------------------- intakes and events


def get_intake(c: Connection, intake_id: str) -> dict[str, Any] | None:
    row = c.execute(select(db.intakes).where(db.intakes.c.id == intake_id)).mappings().first()
    return dict(row) if row else None


def create_intake(c: Connection, intake_id: str, patient_id: str, content_version: str, region: str = DEFAULT_REGION) -> None:
    c.execute(insert(db.intakes).values(id=intake_id, patient_id=patient_id, content_version=content_version, region=region))


def intake_region(c: Connection, intake_id: str) -> str:
    """The region the intake was created for (the shoulder for an intake that has none recorded)."""
    row = c.execute(select(db.intakes.c.region).where(db.intakes.c.id == intake_id)).first()
    return row[0] if row and row[0] else DEFAULT_REGION


def find_event(c: Connection, table, idempotency_key: str) -> dict[str, Any] | None:
    row = c.execute(select(table).where(table.c.idempotency_key == idempotency_key)).mappings().first()
    return dict(row) if row else None


def add_answer_event(c: Connection, event: dict[str, Any]) -> int:
    result = c.execute(insert(db.answer_events).values(
        idempotency_key=event["idempotencyKey"], intake_id=event["intakeId"],
        question_id=event["answer"]["questionId"], answer_json=json.dumps(event["answer"]),
        content_version=event["contentVersion"], request_hash=request_hash(event)))
    return result.inserted_primary_key[0]


def add_context_event(c: Connection, event: dict[str, Any]) -> int:
    watermark = c.execute(select(func.coalesce(func.max(db.answer_events.c.seq), 0))).scalar()
    result = c.execute(insert(db.context_events).values(
        idempotency_key=event["idempotencyKey"], intake_id=event["intakeId"],
        context_json=json.dumps(event["context"]), content_version=event["contentVersion"],
        request_hash=request_hash(event), answer_seq_before=watermark))
    return result.inserted_primary_key[0]


def current_answers(c: Connection, intake_id: str) -> list[dict[str, Any]]:
    """The intake's assembled answers: the latest event for each question."""
    rows = c.execute(
        select(db.answer_events.c.question_id, db.answer_events.c.answer_json)
        .where(db.answer_events.c.intake_id == intake_id).order_by(db.answer_events.c.seq)
    ).all()
    latest: dict[str, Any] = {}
    for question_id, answer_json in rows:
        latest[question_id] = json.loads(answer_json)
    return list(latest.values())


def current_context(c: Connection, intake_id: str) -> dict[str, Any]:
    """The latest context snapshot: {regionId, appAnswers, movements}. Empty if none was synced."""
    row = c.execute(
        select(db.context_events.c.context_json).where(db.context_events.c.intake_id == intake_id)
        .order_by(db.context_events.c.seq.desc()).limit(1)
    ).first()
    return json.loads(row[0]) if row else {}


# ---------------------------------------------------------------- gate and audit


def _app_inputs(context: dict[str, Any], bank: Any = SHOULDER) -> tuple[Any, Any]:
    """(raw app answers, raw movements) from one context snapshot. Malformed content stays malformed."""
    app_answers = context.get("appAnswers", [])
    movements = context.get("movements", [])
    if not isinstance(app_answers, list):
        return None, movements
    # Canonical answers come only from answer events; a copy inside the context snapshot is not a second answer.
    ids = canonical_ids(bank)
    return [a for a in app_answers if not (isinstance(a, dict) and a.get("questionId") in ids)], movements


def record_detector_hits(c: Connection, intake_id: str, source: str, source_ref: Any, hits: list[Any]) -> list[str]:
    """Record each phrase-detector hit (append-only). A hit is NOT an answer: it only opens the fixed question (formats v3).

    Returns the question ids opened. Nothing about the typed text is stored, only which question, which phrase entry, where it
    came from and the answer counter now, so "answered after the hit" can be told from "answered before it".
    """
    seq_now = c.execute(select(func.coalesce(func.max(db.answer_events.c.seq), 0))).scalar_one()
    for hit in hits:
        c.execute(insert(db.detector_hits).values(
            intake_id=intake_id, question_id=hit.question_id, source=source, source_ref=str(source_ref),
            entry_id=hit.entry_id, lang=hit.lang, answer_seq_at_hit=seq_now))
    return [hit.question_id for hit in hits]


def open_detector_questions(c: Connection, intake_id: str) -> set[str]:
    """Questions a phrase hit opened that the patient has not answered since. For each, the gate sees "not sure"."""
    hits = dict(c.execute(
        select(db.detector_hits.c.question_id, func.max(db.detector_hits.c.answer_seq_at_hit))
        .where(db.detector_hits.c.intake_id == intake_id).group_by(db.detector_hits.c.question_id)
    ).all())
    if not hits:
        return set()
    latest = dict(c.execute(
        select(db.answer_events.c.question_id, func.max(db.answer_events.c.seq))
        .where(db.answer_events.c.intake_id == intake_id).group_by(db.answer_events.c.question_id)
    ).all())
    return {question_id for question_id, seq in hits.items() if latest.get(question_id, 0) <= seq}


def _with_open_hits(answers: list[dict[str, Any]], open_questions: set[str], bank: Any) -> list[dict[str, Any]]:
    """Raise, never lower: an answer of "no" (or any low-risk answer) to a question a phrase hit opened counts as "not sure".

    A danger answer stays a danger answer, and an answer that is already "not sure" keeps its clarification mark, so a hit can
    only move a question towards CLARIFY or RED_FLAG. A question never answered stays missing, which is CLARIFY already.
    """
    out = []
    for answer in answers:
        question = bank.by_id.get(answer.get("questionId")) if isinstance(answer, dict) else None
        if (question is not None and answer["questionId"] in open_questions and answer.get("state") == "answered"
                and answer.get("value") not in question.get("dangerAnswers", [])):
            answer = {"questionId": answer["questionId"], "type": answer["type"], "value": None, "state": "unknown"}
        out.append(answer)
    return out


def list_intakes(c: Connection, patient_id: str | None, limit: int, offset: int,
                 doctor_id: str | None = None) -> list[dict[str, Any]]:
    """Intakes newest first (ties break on the id, so pages are stable). `patient_id` None means every patient: the caller must
    have checked that the reader is a doctor, and pass `doctor_id` to leave out the cases another doctor holds."""
    latest = select(db.audit_log.c.verdict).where(db.audit_log.c.intake_id == db.intakes.c.id)         .order_by(db.audit_log.c.id.desc()).limit(1).scalar_subquery()
    thread = select(db.threads.c.status).where(db.threads.c.intake_id == db.intakes.c.id).scalar_subquery()
    query = select(db.intakes.c.id, db.intakes.c.patient_id, db.intakes.c.region, db.intakes.c.created_at,
                   latest.label("verdict"), thread.label("thread_status"))
    expiry_cutoff = datetime.now(UTC) - timedelta(days=30)
    expired_ids = select(db.intake_progress.c.intake_id).where(
        db.intake_progress.c.completed_at.is_(None), db.intake_progress.c.started_at <= expiry_cutoff)
    query = query.where(db.intakes.c.id.not_in(expired_ids))
    if patient_id is not None:
        query = query.where(db.intakes.c.patient_id == patient_id)
    if doctor_id is not None:
        query = query.where(visible_to(doctor_id, db.intakes.c.id))
    query = query.order_by(db.intakes.c.created_at.desc(), db.intakes.c.id).limit(limit).offset(offset)
    return [{"intakeId": r["id"], "patientId": r["patient_id"], "region": r["region"],
             "createdAt": (r["created_at"] if r["created_at"].tzinfo else r["created_at"].replace(tzinfo=UTC)).astimezone(UTC).isoformat(),
             "lastGateVerdict": r["verdict"], "threadStatus": r["thread_status"]}
            for r in c.execute(query).mappings()]


def count_intakes(c: Connection, patient_id: str | None, doctor_id: str | None = None) -> int:
    query = select(func.count()).select_from(db.intakes)
    expiry_cutoff = datetime.now(UTC) - timedelta(days=30)
    expired_ids = select(db.intake_progress.c.intake_id).where(
        db.intake_progress.c.completed_at.is_(None), db.intake_progress.c.started_at <= expiry_cutoff)
    query = query.where(db.intakes.c.id.not_in(expired_ids))
    if patient_id is not None:
        query = query.where(db.intakes.c.patient_id == patient_id)
    if doctor_id is not None:
        query = query.where(visible_to(doctor_id, db.intakes.c.id))
    return c.execute(query).scalar_one()


def gate_inputs(c: Connection, intake_id: str) -> tuple[Any, Any]:
    """(answers, movements) exactly as the session gate needs them."""
    bank = bank_for(intake_region(c, intake_id))
    if bank is None:  # a stored region with no bank: the gate then fails closed (REGION_UNSUPPORTED)
        return None, current_context(c, intake_id).get("movements", [])
    app_answers, movements = _app_inputs(current_context(c, intake_id), bank)
    canonical = current_answers(c, intake_id)
    # Validate the canonical event boundary before the adapter filters app IDs.
    # An invalid stored safety ID must not disappear as unrelated app context.
    if app_answers is None or not isinstance(movements, list) or not all(is_valid_answer(a, bank) for a in canonical):
        return None, movements
    return _with_open_hits(canonical, open_detector_questions(c, intake_id), bank) + app_answers, movements


def reviewed_followups(c: Connection, intake_id: str) -> set[str]:
    """Canonical questions the patient answered after the app evidence that asks about them.

    Decided from the order in which the server received things, never from a
    client review token. The evidence for a question starts at the first of
    the latest run of context snapshots that carry it unchanged; evidence that
    changed and then changed back therefore starts again. The follow-up counts
    only if an answer to that question was stored after that snapshot.
    """
    snapshots = c.execute(
        select(db.context_events.c.context_json, db.context_events.c.answer_seq_before)
        .where(db.context_events.c.intake_id == intake_id).order_by(db.context_events.c.seq)
    ).all()
    bank = bank_for(intake_region(c, intake_id))
    if not snapshots or bank is None:
        return set()
    evidence = [followup_evidence(*_app_inputs(json.loads(context_json), bank), bank) for context_json, _ in snapshots]
    latest_answer = dict(c.execute(
        select(db.answer_events.c.question_id, func.max(db.answer_events.c.seq))
        .where(db.answer_events.c.intake_id == intake_id).group_by(db.answer_events.c.question_id)
    ).all())
    reviewed = set()
    for question_id, fingerprint in evidence[-1].items():
        start = len(evidence) - 1
        while start > 0 and evidence[start - 1].get(question_id) == fingerprint:
            start -= 1
        if latest_answer.get(question_id, 0) > snapshots[start][1]:
            reviewed.add(question_id)
    return reviewed


def hold_for_open_hits(gate: dict[str, Any], open_questions: set[str]) -> dict[str, Any]:
    """While a question a phrase hit opened is unanswered, the verdict can never be SAFE.

    The gate reads an unknown answer only for a question it asks, so a hit on a linked question that is not asked yet would
    otherwise change nothing. SAFE becomes CLARIFY (the same "ask first" outcome as a missing answer); RED_FLAG and CLARIFY
    stay as they are. This can only make the result more careful.
    """
    if gate.get("verdict") != "SAFE" or not open_questions:
        return gate
    held = [{"ruleId": f"H_{q}", "matchedAnswers": [q], "source": POLICY,
             "reason": "A phrase in the patient's own words opened this question; it counts as not sure until the patient answers it."}
            for q in sorted(open_questions)]
    return {**gate, "verdict": "CLARIFY", "level": None, "firedRules": [*gate["firedRules"], *held]}


def progress_row(c: Connection, intake_id: str):
    return c.execute(select(db.intake_progress).where(db.intake_progress.c.intake_id == intake_id)).mappings().first()


def is_unfinished(c: Connection, intake_id: str) -> bool:
    """True only for an assessment started for early upload and not finalized yet (progress.py)."""
    row = progress_row(c, intake_id)
    return row is not None and row["completed_at"] is None


def hold_for_unfinished(gate: dict[str, Any], unfinished: bool) -> dict[str, Any]:
    """A partial assessment may only escalate, never clear: SAFE becomes CLARIFY. RED_FLAG and CLARIFY stay as they are."""
    if gate.get("verdict") != "SAFE" or not unfinished:
        return gate
    held = {"ruleId": "H_UNFINISHED", "matchedAnswers": [], "source": POLICY,
            "reason": "The assessment is not finished yet, so it cannot be judged safe."}
    return {**gate, "verdict": "CLARIFY", "level": None, "firedRules": [*gate["firedRules"], held]}


def run_gate(c: Connection, intake_id: str, cause: str) -> dict[str, Any]:
    """Recompute the gate from stored data and write one audit row, whatever the verdict."""
    region = intake_region(c, intake_id)
    bank = bank_for(region)
    answers, movements = gate_inputs(c, intake_id)
    gate = hold_for_open_hits(evaluate_session_gate(answers, movements, reviewed_followups(c, intake_id), region),
                              open_detector_questions(c, intake_id))
    gate = hold_for_unfinished(gate, is_unfinished(c, intake_id))
    row = build_row(intake_id, gate, answers, bank.content_version if bank else region)
    c.execute(insert(db.audit_log).values(
        intake_id=intake_id, cause=cause, verdict=row["verdict"],
        fired_rules_json=json.dumps(row["fired_rules"]),
        matched_answers_json=json.dumps(row["matched_answers"]), rule_version=row["rule_version"]))
    return gate


class DbAuditLog:
    """Audit log for the supervisor agent, backed by the audit_log table."""

    def __init__(self, c: Connection, cause: str = "agent") -> None:
        self._c, self._cause = c, cause

    def record(self, thread_id: str, gate: dict[str, Any], answers: list[dict[str, Any]]) -> dict[str, Any]:
        region = intake_region(self._c, thread_id)  # the rule version of the intake's own bank, as run_gate records it
        bank = bank_for(region)
        row = build_row(thread_id, gate, answers, bank.content_version if bank else region)
        self._c.execute(insert(db.audit_log).values(
            intake_id=thread_id, cause=self._cause, verdict=row["verdict"],
            fired_rules_json=json.dumps(row["fired_rules"]),
            matched_answers_json=json.dumps(row["matched_answers"]), rule_version=row["rule_version"]))
        return row


def _num(v: Any) -> bool:
    return isinstance(v, (int, float)) and not isinstance(v, bool) and math.isfinite(v) and abs(v) < 1e6


def saved_selection(context: dict[str, Any]) -> dict[str, Any] | None:
    """The patient's saved body selection for the doctor report, read-only: only the known fields, each checked. A malformed or
    missing selection gives None (shown as "Not recorded"), never a guess. Never a safety input."""
    raw = context.get("selection")
    if not isinstance(raw, dict) or not isinstance(raw.get("regionId"), str) or not isinstance(raw.get("subRegionId"), str):
        return None
    out: dict[str, Any] = {"regionId": raw["regionId"][:60], "subRegionId": raw["subRegionId"][:60], "point": None,
                           "hitStructure": None, "layer": raw["layer"] if raw.get("layer") in ("muscle", "bone") else None}
    point = raw.get("point")
    if isinstance(point, dict) and all(_num(point.get(k)) for k in ("x", "y", "z")):
        out["point"] = {k: float(point[k]) for k in ("x", "y", "z")}
    hit = raw.get("hitStructure")
    if isinstance(hit, dict) and isinstance(hit.get("name"), str) and isinstance(hit.get("meshName"), str):
        out["hitStructure"] = {"name": hit["name"][:120], "meshName": hit["meshName"][:200],
                               "kind": hit["kind"] if hit.get("kind") in ("muscle", "bone") else None}
    return out


def saved_pain_trace(context: dict[str, Any]) -> dict[str, Any] | None:
    """Strictly validate the patient-confirmed trace before adding it to the doctor-only report."""
    raw = context.get("painTrace")
    if raw is None:
        return None
    if not isinstance(raw, dict) or set(raw) != {"state", "inputMethod", "bodyModel", "modelVersion", "points", "stops", "origin", "end"}:
        return None
    state, method, model, version = (raw.get(k) for k in ("state", "inputMethod", "bodyModel", "modelVersion"))
    points, stops = raw.get("points"), raw.get("stops")
    if (state not in ("answered", "unknown") or method not in ("drag", "list", None)
            or model not in ("male", "female") or version != ("body-lite-female" if model == "female" else "body-lite")
            or not isinstance(points, list) or len(points) > 64 or not isinstance(stops, list) or len(stops) > 12):
        return None
    if state == "unknown":
        return raw if method is None and not points and not stops and raw.get("origin") is None and raw.get("end") is None else None
    if method not in ("drag", "list") or len(stops) < 2:
        return None
    if (method == "list" and points) or (method == "drag" and len(points) < 2):
        return None
    resolutions = {"zone", "sub_region", "ambiguous", "unmapped"}

    def place(value: Any) -> bool:
        return value is None or (isinstance(value, str) and 0 < len(value) <= 100)

    def candidates(value: Any) -> bool:
        return isinstance(value, list) and len(value) <= 13 and all(
            isinstance(c, dict) and set(c) == {"regionId", "subRegionId"}
            and isinstance(c["regionId"], str) and 0 < len(c["regionId"]) <= 100
            and isinstance(c["subRegionId"], str) and 0 < len(c["subRegionId"]) <= 100 for c in value)

    for i, stop in enumerate(stops):
        if not isinstance(stop, dict) or not {"seq", "stroke", "regionId", "subRegionId", "zoneId", "resolution"} <= set(stop) \
                or set(stop) - {"seq", "stroke", "regionId", "subRegionId", "zoneId", "resolution", "candidates", "chosenByPatient"}:
            return None
        if (type(stop["seq"]) is not int or stop["seq"] != i or type(stop["stroke"]) is not int or stop["stroke"] < 0
                or not all(place(stop[k]) for k in ("regionId", "subRegionId", "zoneId"))
                or stop["resolution"] not in resolutions):
            return None
        if "candidates" in stop and not candidates(stop["candidates"]):
            return None
        if "chosenByPatient" in stop and not isinstance(stop["chosenByPatient"], bool):
            return None
        if stop["resolution"] == "ambiguous" and not candidates(stop.get("candidates")):
            return None
        if stop["resolution"] == "ambiguous" and (stop["regionId"] is not None or stop["subRegionId"] is not None):
            return None
        if stop["resolution"] == "unmapped" and any(stop[k] is not None for k in ("regionId", "subRegionId", "zoneId")):
            return None
        if stop.get("chosenByPatient") is True and not any(
                c["regionId"] == stop["regionId"] and c["subRegionId"] == stop["subRegionId"]
                for c in stop.get("candidates", [])):
            return None
    if (type(raw.get("origin")) is not int or type(raw.get("end")) is not int
            or raw["origin"] != stops[0]["seq"] or raw["end"] != stops[-1]["seq"]):
        return None
    if method == "drag":
        point_keys = {"seq", "stroke", "x", "y", "z", "meshName", "layer", "regionId", "subRegionId", "zoneId", "resolution"}
        for i, point in enumerate(points):
            if not isinstance(point, dict) or not point_keys <= set(point) or set(point) - (point_keys | {"candidates"}):
                return None
            if (type(point["seq"]) is not int or point["seq"] != i or type(point["stroke"]) is not int or point["stroke"] < 0
                    or any(not _num(point.get(k)) for k in ("x", "y", "z"))
                    or not isinstance(point["meshName"], str) or not 0 < len(point["meshName"]) <= 200
                    or point["layer"] not in ("muscle", "bone") or point["resolution"] not in resolutions
                    or not all(place(point[k]) for k in ("regionId", "subRegionId", "zoneId"))
                    or ("candidates" in point and not candidates(point["candidates"]))):
                return None
            if point["resolution"] == "unmapped" and any(point[k] is not None for k in ("regionId", "subRegionId", "zoneId")):
                return None
            if point["resolution"] == "ambiguous" and (point["regionId"] is not None or point["subRegionId"] is not None
                                                          or not candidates(point.get("candidates"))):
                return None
    return raw


def record_doctor_action(c: Connection, intake_id: str, doctor_id: str, action: str) -> None:
    c.execute(insert(db.doctor_actions).values(intake_id=intake_id, doctor_id=doctor_id, action=action))


def latest_red_flag_reason(c: Connection, intake_id: str) -> str | None:
    """The first fired-rule reason of the newest RED_FLAG gate run: the gate's own words for the patient's "why" line.

    A red-flag reason, never a ranking, condition or confidence. None before any red flag."""
    row = c.execute(select(db.audit_log).where(db.audit_log.c.intake_id == intake_id,
                                               db.audit_log.c.verdict == "RED_FLAG")
                    .order_by(db.audit_log.c.id.desc()).limit(1)).mappings().first()
    if row is None:
        return None
    fired = json.loads(row["fired_rules_json"])
    first = next((r for r in fired if isinstance(r, dict) and isinstance(r.get("reason"), str) and r["reason"].strip()), None)
    return first["reason"].strip() if first else None


def history(c: Connection, intake_id: str) -> dict[str, Any]:
    """Everything recorded for one intake, oldest first."""
    gate_runs = [
        {"id": r["id"], "ts": _iso(r["ts"]), "cause": r["cause"], "verdict": r["verdict"],
         "firedRules": json.loads(r["fired_rules_json"]), "matchedAnswers": json.loads(r["matched_answers_json"]),
         "ruleVersion": r["rule_version"]}
        for r in c.execute(select(db.audit_log).where(db.audit_log.c.intake_id == intake_id)
                           .order_by(db.audit_log.c.id)).mappings()
    ]
    answer_history = [
        {"seq": r["seq"], "receivedAt": _iso(r["received_at"]), "questionId": r["question_id"],
         "answer": json.loads(r["answer_json"]), "contentVersion": r["content_version"],
         "idempotencyKey": r["idempotency_key"]}
        for r in c.execute(select(db.answer_events).where(db.answer_events.c.intake_id == intake_id)
                           .order_by(db.answer_events.c.seq)).mappings()
    ]
    context_history = [
        {"seq": r["seq"], "receivedAt": _iso(r["received_at"]), "context": json.loads(r["context_json"]),
         "contentVersion": r["content_version"], "idempotencyKey": r["idempotency_key"]}
        for r in c.execute(select(db.context_events).where(db.context_events.c.intake_id == intake_id)
                           .order_by(db.context_events.c.seq)).mappings()
    ]
    actions = [
        {"id": r["id"], "at": _iso(r["created_at"]), "doctorId": r["doctor_id"], "action": r["action"]}
        for r in c.execute(select(db.doctor_actions).where(db.doctor_actions.c.intake_id == intake_id)
                           .order_by(db.doctor_actions.c.id)).mappings()
    ]
    region = intake_region(c, intake_id)
    bank = bank_for(region)
    return {"intakeId": intake_id, "region": region, "ruleVersion": bank.content_version if bank else CONTENT_VERSION,
            "gateRuns": gate_runs,
            "answerHistory": answer_history, "contextHistory": context_history, "doctorActions": actions}


# ---------------------------------------------------------------- facts for reports


def usable_movements(movements: Any, region: str = DEFAULT_REGION) -> tuple[list[dict[str, Any]], list[str]]:
    """Movement results the region's narrowing table knows, in its format; and the ids it had to leave out."""
    known = spec_for(region).movements
    usable, ignored, seen = [], [], set()
    for m in movements if isinstance(movements, list) else []:
        movement_id = m.get("movementId") if isinstance(m, dict) else None
        if movement_id not in known or movement_id in seen:
            ignored.append(str(movement_id))
            continue
        seen.add(movement_id)
        flags = {key: m.get(key) for key in ("painful", "weak", "unableToDo")}
        complete = m.get("state") in COMPLETED_MOVEMENT_STATES and all(isinstance(v, bool) for v in flags.values())
        angle = m.get("measuredAngle")
        usable.append({
            "movementId": movement_id,
            **({k: v for k, v in flags.items()} if complete else {"painful": False, "weak": False, "unableToDo": False}),
            "measuredAngle": angle if isinstance(angle, (int, float)) and not isinstance(angle, bool) else None,
            "state": "answered" if complete else "unknown",
            **clean_location(m, region),  # optional pain location; dropped if malformed, never a safety input
        })
    return usable, ignored


def _say(answer: dict[str, Any], unit: str = "") -> str:
    if answer.get("state") == "unknown":
        return "Not sure (after clarification)" if answer.get("clarificationAttempted") else "Not sure"
    value = answer.get("value")
    if isinstance(value, bool):
        return "Yes" if value else "No"
    return f"{value} {unit}".strip()


def facts(answers: Any, context: dict[str, Any], region: str = DEFAULT_REGION) -> list[dict[str, str]]:
    """What the patient reported, as label and value pairs for the doctor report (the questions of the intake's region)."""
    bank = bank_for(region)
    questions = bank.questions if bank else []
    by_id = {a["questionId"]: a for a in answers if isinstance(a, dict) and isinstance(a.get("questionId"), str)} \
        if isinstance(answers, list) else {}
    out = []
    tapped = context.get("regionId")  # the 3D tap (e.g. knee_left); NOT the intake's region, which is the `region` argument
    out.append({"label": "Tapped region", "value": str(tapped) if tapped else "Not recorded"})
    for q in questions:
        if q["questionId"] in by_id:
            out.append({"label": q["wording"], "value": _say(by_id.pop(q["questionId"]), q.get("unit", ""))})
        elif q["required"]:
            out.append({"label": q["wording"], "value": "Not answered"})
    for question_id, answer in by_id.items():
        out.append({"label": f"App answer {question_id}", "value": _say(answer)})
    for m in context.get("movements", []) if isinstance(context.get("movements"), list) else []:
        if not isinstance(m, dict):
            continue
        if m.get("state") not in COMPLETED_MOVEMENT_STATES:
            value = "Not completed or not sure"
        else:
            found = [name for key, name in (("painful", "painful"), ("weak", "weak"), ("unableToDo", "unable to do"))
                     if m.get(key) is True]
            value = ", ".join(found) or "no pain, weakness or inability reported"
            if isinstance(m.get("measuredAngle"), (int, float)) and not isinstance(m.get("measuredAngle"), bool):
                value += f"; measured angle {m['measuredAngle']}"
            if (where := clean_location(m, region).get("painZones")):
                value += "; pain location: " + ", ".join(zone_label(z) for z in where)
        out.append({"label": f"Movement {m.get('movementId')}", "value": value})
    return out
