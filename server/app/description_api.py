# ruff: noqa: B008
"""Patient controlled upload and deletion of typed descriptions.

Raw text has its own mutable row. It is intentionally absent from event, chat, audit and error logs.
"""

import json
from collections.abc import Callable
from datetime import UTC, datetime
from typing import Any

from fastapi import Body, Depends, FastAPI
from sqlalchemy import Engine, delete, insert, select, update

from app import db, progress, store
from app.gate import BANKS, SHARED_DIR
from app.phrase_detector import ENTRIES, READY_LANGUAGES, detect

CONSENT_VERSION = "description-server-1"
MAX_TEXT = 500
try:
    DESCRIPTION_MAP = json.loads((SHARED_DIR / "description_phrase_map.json").read_text(encoding="utf-8"))
except (OSError, json.JSONDecodeError):
    DESCRIPTION_MAP = None


def map_ready(region: str) -> bool:
    """Fail closed unless the authored map covers this region and every live phrase entry."""
    if not isinstance(DESCRIPTION_MAP, dict) or DESCRIPTION_MAP.get("schemaVersion") != 1:
        return False
    regions, topics = DESCRIPTION_MAP.get("regions"), DESCRIPTION_MAP.get("topics")
    if not isinstance(regions, dict) or not isinstance(topics, dict) or region not in regions:
        return False
    entries = {e["id"]: e for e in ENTRIES}
    mapped_ids = [entry_id for topic in topics.values() if isinstance(topic, dict)
                  for entry_id in topic.get("phraseEntryIds", []) if isinstance(entry_id, str)]
    if sorted(mapped_ids) != sorted(entries) or len(set(mapped_ids)) != len(entries):
        return False
    bank = BANKS.get(region)
    region_map = regions[region].get("map") if isinstance(regions[region], dict) else None
    if bank is None or not isinstance(region_map, dict):
        return False
    for topic_id, target in region_map.items():
        if topic_id not in topics or not isinstance(target, dict):
            return False
        if target.get("unmapped") is True:
            if not target.get("note"):
                return False
            continue
        question = bank.by_id.get(target.get("questionId"))
        if (question is None or question.get("prefillFrom") is not None
                or target.get("value") not in question.get("dangerAnswers", [])):
            return False
        for entry_id in topics[topic_id].get("phraseEntryIds", []):
            entry = entries.get(entry_id)
            if entry is None or (entry["questionId"], entry["value"]) != (target.get("questionId"), target.get("value")):
                return False
    return set(DESCRIPTION_MAP.get("universalTopics", [])) <= set(region_map)


def mapped_hits(text: str, region: str) -> tuple[list[str], list[str]] | None:
    """Resolve detector hits through the description map; None means the mapping cannot be trusted."""
    if not map_ready(region):
        return None
    regions, topics = DESCRIPTION_MAP["regions"], DESCRIPTION_MAP["topics"]
    entry_topics = {entry_id: topic_id for topic_id, topic in topics.items()
                    for entry_id in topic.get("phraseEntryIds", [])}
    questions, unmapped = set(), set()
    for hit in detect(text, region):
        topic_id = entry_topics.get(hit.entry_id)
        target = regions[region]["map"].get(topic_id) if topic_id else None
        if not topic_id or not isinstance(target, dict):
            return None
        if target.get("unmapped") is True:
            unmapped.add(topic_id)
        elif target.get("questionId") == hit.question_id and target.get("value") == hit.value:
            questions.add(hit.question_id)
        else:
            return None
    return sorted(questions), sorted(unmapped)


def _parse_time(value: Any) -> datetime | None:
    if not isinstance(value, str):
        return None
    try:
        parsed = datetime.fromisoformat(value)
    except ValueError:
        return None
    if parsed.tzinfo is None:
        return None
    return parsed.astimezone(UTC)


def doctor_payload(c, intake_id: str) -> dict[str, Any] | None:
    row = c.execute(select(db.typed_descriptions).where(db.typed_descriptions.c.intake_id == intake_id)).mappings().first()
    if row is None:
        return None
    agreed_at = row["agreed_at"]
    if agreed_at.tzinfo is None:
        agreed_at = agreed_at.replace(tzinfo=UTC)
    intake_region = c.execute(select(db.intakes.c.region).where(db.intakes.c.id == intake_id)).scalar_one_or_none()
    coverage = DESCRIPTION_MAP.get("regions", {}).get(intake_region, {}).get("screening") if isinstance(DESCRIPTION_MAP, dict) else None
    return {
        "source": "typed-description", "rawText": row["raw_text"], "language": row["language"], "translation": None,
        "localCheck": {"status": "unavailable"},
        "serverOriginalCheck": {"status": "run", "hitQuestionIds": [], "unmappedTopicIds": []},
        "serverTranslationCheck": {"status": "unavailable"}, "hitQuestionIds": [], "unmappedTopicIds": [],
        "coverage": coverage if coverage in ("universal_only", "universal_and_region") else "universal_only",
        "fields": {key: {"state": "unknown", "values": []} for key in ("onset", "character", "aggravating")},
        "consent": {"version": row["consent_version"], "agreedAt": agreed_at.isoformat()},
    }


def add_routes(app: FastAPI, engine: Engine, *, patient: Callable, current_user: Callable,
               readable_intake: Callable, error: Callable) -> None:
    @app.post("/intakes/{intake_id}/description")
    def save(intake_id: str, body: Any = Body(...), user: dict[str, Any] = Depends(patient)) -> dict[str, str]:
        if not isinstance(body, dict) or set(body) != {"text", "language", "consentVersion", "agreedAt"}:
            raise error(422, "DESCRIPTION_MALFORMED", "Description fields are incomplete or unexpected.")
        raw_text, language = body["text"], body["language"]
        agreed_at = _parse_time(body["agreedAt"])
        now = datetime.now(UTC)
        if (not isinstance(raw_text, str) or not raw_text.strip() or len(raw_text) > MAX_TEXT
                or not isinstance(language, str) or language not in READY_LANGUAGES or body["consentVersion"] != CONSENT_VERSION
                or agreed_at is None or agreed_at > now):
            raise error(422, "DESCRIPTION_MALFORMED", "Description, supported language, consent and agreement time are required.")
        with engine.begin() as c:
            intake = readable_intake(c, intake_id, user)
            if progress.view(c, intake_id)["completion"] != progress.COMPLETE:
                raise error(409, "DESCRIPTION_INCOMPLETE", "Finish and sync the assessment before sending a description.")
            gate = store.run_gate(c, intake_id, "typed_description_upload")
            if gate["verdict"] != "SAFE":
                raise error(409, "DESCRIPTION_GATE_BLOCKED", "The safety questions need attention before a description can be sent.")
            # A server-side hit adds no answer and sends no raw words back in an error. The patient must resolve the fixed check first.
            mapped = mapped_hits(raw_text, intake["region"])
            if mapped is None:
                raise error(503, "DESCRIPTION_CHECK_UNAVAILABLE", "Description safety screening is unavailable. Nothing was stored.")
            if mapped[0] or mapped[1]:
                raise error(409, "DESCRIPTION_SAFETY_HOLD", "A fixed safety question must be answered before this description can be sent.")
            values = {"intake_id": intake_id, "raw_text": raw_text, "language": language,
                      "consent_version": body["consentVersion"], "agreed_at": agreed_at, "updated_at": now}
            exists = c.execute(select(db.typed_descriptions.c.intake_id)
                               .where(db.typed_descriptions.c.intake_id == intake_id)).scalar_one_or_none()
            if exists:
                c.execute(update(db.typed_descriptions).where(db.typed_descriptions.c.intake_id == intake_id).values(**values))
            else:
                c.execute(insert(db.typed_descriptions).values(**values))
        return {"status": "stored", "intakeId": intake_id}

    @app.get("/intakes/{intake_id}/description")
    def state(intake_id: str, user: dict[str, Any] = Depends(current_user)) -> dict[str, Any]:
        with engine.connect() as c:
            readable_intake(c, intake_id, user)
            if user["role"] != "patient":
                raise error(403, "PATIENT_ONLY", "Only the patient can access description controls.")
            row = c.execute(select(db.typed_descriptions).where(db.typed_descriptions.c.intake_id == intake_id)).mappings().first()
        if row is None:
            return {"stored": False}
        agreed_at = row["agreed_at"]
        if agreed_at.tzinfo is None:
            agreed_at = agreed_at.replace(tzinfo=UTC)
        return {"stored": True, "text": row["raw_text"], "language": row["language"],
                "consentVersion": row["consent_version"], "agreedAt": agreed_at.isoformat()}

    @app.delete("/intakes/{intake_id}/description")
    def remove(intake_id: str, user: dict[str, Any] = Depends(patient)) -> dict[str, str]:
        with engine.begin() as c:
            readable_intake(c, intake_id, user)
            c.execute(delete(db.typed_descriptions).where(db.typed_descriptions.c.intake_id == intake_id))
        return {"status": "deleted", "intakeId": intake_id}
