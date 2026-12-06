"""One plain status per assessment for the patient's My Care list (decision by Taha, 2026-12-05). Presentation only: it reads
what the server already holds (follow-up, assignment, thread) and never changes or decides a safety result.

Order, first match wins:
  follow_up_due   a check-in the doctor scheduled for later (24, 48 or 72 hours) is due; the check-in a reply makes due at
                  once (0 hours) reads as doctor_replied, since the reply is what is new
  closed          the last scheduled check-in is done, the patient felt better and the gate said SAFE
  waiting_doctor  a done check-in that was not "better and SAFE" waits for the doctor
  doctor_replied  the doctor's reply is in the thread
  waiting_doctor  the case went to a doctor (chosen, assigned or escalated) and there is no reply yet
  not_sent        the assessment never went to a doctor
"""

import json
from typing import Any

from sqlalchemy import Connection, select

from app import assignment, case_send, db, followup, threads

STATUSES = ("follow_up_due", "closed", "waiting_doctor", "doctor_replied", "not_sent")


def care_status(c: Connection, intake_id: str, thread_status: str | None) -> str:
    fu = followup.state(c, intake_id)
    if fu["due"] and (fu["hours"] or 0) > 0:
        return "follow_up_due"
    last = fu["lastCheckIn"]
    if fu["due"]:
        return "doctor_replied"
    if fu["scheduled"] and fu["completedAt"] and last is not None:
        return "closed" if last["status"] == "better" and last["gateVerdict"] == "SAFE" else "waiting_doctor"
    if thread_status == threads.DOCTOR_REPLIED:
        return "doctor_replied"
    if (thread_status == threads.ESCALATED or assignment.get_assignment(c, intake_id) is not None
            or case_send.get_send(c, intake_id) is not None):
        return "waiting_doctor"
    return "not_sent"


def doctor_name(c: Connection, intake_id: str) -> str | None:
    """The display name of the doctor who sent the latest reply on this assessment, or None (no reply yet, or no name given)."""
    rows = c.execute(select(db.chat_messages.c.meta_json).where(
        db.chat_messages.c.intake_id == intake_id, db.chat_messages.c.role == "doctor")
        .order_by(db.chat_messages.c.id.desc())).scalars().all()
    for raw in rows:
        try:
            doctor_id = json.loads(raw or "{}").get("approvedBy")
        except ValueError:
            continue
        if isinstance(doctor_id, str):
            name = c.execute(select(db.users.c.display_name).where(db.users.c.id == doctor_id)).scalar_one_or_none()
            name = name.strip() if isinstance(name, str) else ""
            return name or _fallback_name(c, doctor_id)
    return None


def _fallback_name(c: Connection, doctor_id: str) -> str | None:
    """A doctor who gave no display name still gets a readable one: "Dr " and the part of their sign-in email before the @
    (or the account id for a demo account). Shown only to the patient this doctor replied to."""
    email = c.execute(select(db.credentials.c.email).where(db.credentials.c.user_id == doctor_id)).scalar_one_or_none()
    base = email.split("@")[0] if isinstance(email, str) and "@" in email else doctor_id
    words = [w for w in base.replace(".", " ").replace("_", " ").replace("-", " ").split() if w and w.lower() != "doctor"]
    return "Dr " + " ".join(w.capitalize() for w in words) if words else None


def with_care_status(c: Connection, rows: list[dict[str, Any]]) -> list[dict[str, Any]]:
    out = []
    for r in rows:
        row = {**r, "careStatus": care_status(c, r["intakeId"], r.get("threadStatus"))}
        name = doctor_name(c, r["intakeId"])
        if name:  # only when a doctor has replied and gave a name: an older phone ignores it, a newer one shows it
            row["doctorName"] = name
        out.append(row)
    return out
