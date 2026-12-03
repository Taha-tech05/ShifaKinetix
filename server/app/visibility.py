"""Which doctor may see a case (docs/pending.md SD-4). The ONE place the rule is written. Draft, awaiting clinician review.

Rules: section 3 of docs/review/zd-r8-doctor-list.md.

- A case with no assigned doctor is visible to every doctor, a red flag included.
- A case with an assigned doctor is visible to that doctor (and its patient).
- A case with a danger sign is ALSO shown to every doctor when the assigned doctor has not tapped Acknowledge within
  SHIFA_ACK_MINUTES, or has acknowledged and not replied within SHIFA_REPLY_MINUTES, or is unavailable, or when a time setting
  or a stored time is missing or cannot be right. Once shown, it stays shown: a late Acknowledge or the doctor coming back
  does not hide it. A new danger sign after a reply starts the rules again.
- Opening or listing a case is not an Acknowledge. Only an approved reply after the danger sign stops the clocks.

The two times are demo placeholders for a doctor to confirm. They are not a medical response time and promise no reply.
Showing a case to every doctor notifies nobody. Every unclear point is decided towards MORE doctors seeing a danger sign.
"""

import json
import os
from datetime import UTC, datetime, timedelta

from sqlalchemy import ColumnElement, Connection, insert, select, update

from app import db, doctors

CLOCK_TOLERANCE = timedelta(minutes=1)


def now() -> datetime:
    """The server's clock, in one place so tests can move it."""
    return datetime.now(UTC)


def aware(value: datetime | None) -> datetime | None:
    return None if value is None else value if value.tzinfo else value.replace(tzinfo=UTC)


def _held_by_another(doctor_id: str) -> ColumnElement[bool]:
    table = db.case_assignments
    return table.c.doctor_id.is_not(None) & (table.c.doctor_id != doctor_id) & table.c.opened_to_all_at.is_(None)


def visible_to(doctor_id: str, intake_column: ColumnElement) -> ColumnElement[bool]:
    """A condition for a list query: leave out the cases another doctor holds."""
    return intake_column.not_in(select(db.case_assignments.c.intake_id).where(_held_by_another(doctor_id)))


def assigned_elsewhere(c: Connection, intake_id: str, doctor_id: str) -> bool:
    query = select(db.case_assignments.c.intake_id).where(db.case_assignments.c.intake_id == intake_id,
                                                          _held_by_another(doctor_id))
    return c.execute(query).first() is not None


# ---------------------------------------------------------------- the clocks


def _minutes(name: str) -> timedelta | None:
    """A whole number of minutes, 1 to 10080 (a week). Anything else, or nothing, is None. There is no default in the code."""
    raw = os.environ.get(name, "").strip()
    if not (raw.isascii() and raw.isdigit()) or not 0 < int(raw) <= 10080:
        return None
    return timedelta(minutes=int(raw))


def _why_open(c: Connection, row, at: datetime) -> str | None:
    """Why a red-flag case that is still waiting for a reply must be shown to every doctor now, or None."""
    ack_limit, reply_limit = _minutes("SHIFA_ACK_MINUTES"), _minutes("SHIFA_REPLY_MINUTES")
    if ack_limit is None or reply_limit is None:
        return "time_setting_invalid"
    clock_from, acknowledged, first = (aware(row[k]) for k in ("clock_from", "acknowledged_at", "first_acknowledged_at"))
    if clock_from is None or (acknowledged is not None and first is None):
        return "time_missing"
    if any(t is not None and t > at + CLOCK_TOLERANCE for t in (clock_from, acknowledged, first)):
        return "time_invalid"
    if not doctors.is_available(c, row["doctor_id"]):
        return "doctor_unavailable"
    if acknowledged is None and at >= clock_from + ack_limit:
        return "not_acknowledged"
    if first is not None and at >= first + reply_limit:
        return "no_reply"
    return None


def refresh(c: Connection) -> None:
    """Record every red-flag case that is now due to be shown to every doctor. Run before anything a doctor does."""
    table, at = db.case_assignments, now()
    waiting = (select(table).join(db.threads, db.threads.c.intake_id == table.c.intake_id)
               .where(db.threads.c.status == "escalated", table.c.doctor_id.is_not(None), table.c.opened_to_all_at.is_(None)))
    for row in c.execute(waiting).mappings().all():
        reason = _why_open(c, row, at)
        if reason:
            c.execute(update(table).where(table.c.intake_id == row["intake_id"], table.c.opened_to_all_at.is_(None))
                      .values(opened_to_all_at=at, opened_reason=reason))


def known_rules(c: Connection, intake_id: str) -> set[str]:
    """Every rule id any recorded danger sign of this case has fired."""
    rows = c.execute(select(db.case_flags.c.rules_json).where(db.case_flags.c.intake_id == intake_id)).scalars()
    return {rule for raw in rows for rule in json.loads(raw)}


def on_flag(c: Connection, intake_id: str, rules: list[str], after_reply: bool = False) -> None:
    """A danger sign arrived: record it, and set the assigned doctor's clocks. Never moves a clock later than it was.

    - After a reply, everything starts again.
    - While waiting, an earlier Acknowledge does not count for the new sign: it needs its own. The time limit for a REPLY
      keeps running from the first Acknowledge, so repeated signs cannot push it back.
    - A sign that arrives before any Acknowledge leaves the first clock running.
    """
    at, table = now(), db.case_assignments
    c.execute(insert(db.case_flags).values(intake_id=intake_id, flagged_at=at, rules_json=json.dumps(sorted(rules))))
    row = c.execute(select(table).where(table.c.intake_id == intake_id)).mappings().first()
    if row is None or row["doctor_id"] is None:
        return
    if after_reply:
        values = {"clock_from": at, "acknowledged_at": None, "first_acknowledged_at": None,
                  "opened_to_all_at": None, "opened_reason": None}
    elif row["acknowledged_at"] is not None:
        values = {"clock_from": at, "acknowledged_at": None}
    elif row["clock_from"] is None:
        values = {"clock_from": at}
    else:
        return
    c.execute(update(table).where(table.c.intake_id == intake_id).values(**values))
