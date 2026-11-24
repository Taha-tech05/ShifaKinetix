"""Storage for write-in matches: the audit rows and the confirmations. The patient's words are NOT kept.

The audit row (append-only) holds the question, the matched option, the confidence, whether a red flag fired and, later,
the patient's confirmation. It holds NOT the patient's words, only their SHA-256 and length (enough to prove which text was
read without keeping it). Free text can hold names, phone numbers and health details, so the server keeps no copy of it at
all: no table, no retention period, nothing to purge. (The words are still sent to the model for the one match, when a model
key is set; see docs/server-api.md.)
"""

import hashlib
from datetime import datetime
from typing import Any

from sqlalchemy import Connection, func, insert, select

from app import db


def record_match(c: Connection, intake_id: str, question_id: str, text: str, lang: str, result: Any, model: str) -> int:
    """Store one audit row (a hash and the length of the text, never the text); returns the match id."""
    return c.execute(insert(db.answer_matches).values(
        intake_id=intake_id, question_id=question_id, lang=lang,
        text_sha256=hashlib.sha256(text.encode("utf-8")).hexdigest(), text_length=len(text),
        option_id=result.option_id, confidence=result.confidence, needs_confirm=result.needs_confirm,
        red_flag_hit=result.red_flag_hit, result=result.result, reason=result.reason, model=model,
    )).inserted_primary_key[0]


def get_match(c: Connection, match_id: int) -> dict[str, Any] | None:
    row = c.execute(select(db.answer_matches).where(db.answer_matches.c.id == match_id)).mappings().first()
    return dict(row) if row else None


def get_confirmation(c: Connection, match_id: int) -> dict[str, Any] | None:
    row = c.execute(select(db.answer_match_confirmations)
                    .where(db.answer_match_confirmations.c.match_id == match_id)).mappings().first()
    return dict(row) if row else None


def record_confirmation(c: Connection, match: dict[str, Any], confirmed: bool, final_option_id: str | None) -> None:
    c.execute(insert(db.answer_match_confirmations).values(
        match_id=match["id"], intake_id=match["intake_id"], confirmed=confirmed, final_option_id=final_option_id))


def recent_count(c: Connection, intake_id: str, since: datetime) -> int:
    return c.execute(select(func.count()).select_from(db.answer_matches).where(
        db.answer_matches.c.intake_id == intake_id, db.answer_matches.c.created_at >= since)).scalar_one()
