"""Storage for write-in matches: the audit rows, the confirmations and the deletable raw text.

The audit row (append-only) holds the question, the matched option, the confidence, whether a red flag fired and,
later, the patient's confirmation. It holds NOT the patient's words, only their SHA-256 and length. The words
live in free_text_store, which may contain personal details and is deleted when it expires.

Retention is a clinical and legal decision for the doctor. The default below is a PROPOSAL, 90 days, and can be
set with FREE_TEXT_RETENTION_DAYS. Nothing deletes on its own: run `python -m app.matches purge` on a schedule.
"""

import hashlib
import os
import sys
from datetime import UTC, datetime, timedelta
from typing import Any

from sqlalchemy import Connection, Engine, delete, func, insert, select

from app import db

DEFAULT_RETENTION_DAYS = 90


def retention_days() -> int:
    try:
        return max(1, int(os.environ.get("FREE_TEXT_RETENTION_DAYS", DEFAULT_RETENTION_DAYS)))
    except ValueError:
        return DEFAULT_RETENTION_DAYS


def record_match(c: Connection, intake_id: str, question_id: str, text: str, lang: str, result: Any, model: str,
                 now: datetime | None = None) -> int:
    """Store one audit row and the raw text; returns the match id."""
    now = now or datetime.now(UTC)
    match_id = c.execute(insert(db.answer_matches).values(
        intake_id=intake_id, question_id=question_id, lang=lang,
        text_sha256=hashlib.sha256(text.encode("utf-8")).hexdigest(), text_length=len(text),
        option_id=result.option_id, confidence=result.confidence, needs_confirm=result.needs_confirm,
        red_flag_hit=result.red_flag_hit, result=result.result, reason=result.reason, model=model,
    )).inserted_primary_key[0]
    c.execute(insert(db.free_text_store).values(
        match_id=match_id, text=text, expires_at=now + timedelta(days=retention_days())))
    return match_id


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


def purge_expired_free_text(engine: Engine, now: datetime | None = None) -> int:
    """Delete raw text whose retention has passed. The audit rows stay. Returns how many texts were deleted."""
    now = now or datetime.now(UTC)
    with engine.begin() as c:
        return c.execute(delete(db.free_text_store).where(db.free_text_store.c.expires_at <= now)).rowcount


if __name__ == "__main__":
    if sys.argv[1:] != ["purge"]:
        raise SystemExit("usage: python -m app.matches purge")
    print(f"deleted {purge_expired_free_text(db.make_engine())} expired free texts")
