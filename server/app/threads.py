"""Chat threads, the doctor's AI draft reply, edits and approval. Draft, awaiting clinician review.

One thread per intake. Its status only moves forward: open -> escalated -> doctor_replied.
Messages and drafts are append-only (see db.py), so escalation keeps the whole conversation and
every draft version. The SOAP draft is built by code from what the patient said and what the gate
decided. It never contains a ranking or a diagnosis for a patient the gate has stopped, and its
patient-facing text must pass the same text filter as every patient-visible string.
"""

import json
from datetime import UTC, datetime
from typing import Any

from sqlalchemy import Connection, func, insert, select, update

from app import db, store
from app.report import REFERRAL
from app.text_filter import blocked_reasons

OPEN, ESCALATED, DOCTOR_REPLIED = "open", "escalated", "doctor_replied"
SOAP_KEYS = ("subjective", "objective", "assessment", "plan")
MAX_REPLY = 2000
LABEL = "draft, awaiting clinician review"

AI_REPLY = (
    "Thank you for telling us. A doctor will look at what you wrote. "
    "If your symptoms get worse, or you feel unsafe, go to the nearest emergency department or call "
    "local emergency services now."
)


def _iso(value: datetime | None) -> str | None:
    if value is None:
        return None
    return (value if value.tzinfo else value.replace(tzinfo=UTC)).astimezone(UTC).isoformat()


iso = _iso  # public name for other modules


# ---------------------------------------------------------------- threads and messages


def get_thread(c: Connection, intake_id: str) -> dict[str, Any] | None:
    row = c.execute(select(db.threads).where(db.threads.c.intake_id == intake_id)).mappings().first()
    if row is None:
        return None
    return {"intakeId": row["intake_id"], "patientId": row["patient_id"], "status": row["status"],
            "escalatedAt": _iso(row["escalated_at"]),
            "escalation": json.loads(row["escalation_json"]) if row["escalation_json"] else None,
            "createdAt": _iso(row["created_at"])}


def ensure_thread(c: Connection, intake_id: str, patient_id: str) -> dict[str, Any]:
    if get_thread(c, intake_id) is None:
        c.execute(insert(db.threads).values(intake_id=intake_id, patient_id=patient_id, status=OPEN))
    return get_thread(c, intake_id)  # type: ignore[return-value]


def add_message(c: Connection, intake_id: str, role: str, kind: str, text: str, meta: dict[str, Any] | None = None) -> int:
    result = c.execute(insert(db.chat_messages).values(
        intake_id=intake_id, role=role, kind=kind, text=text, meta_json=json.dumps(meta or {})))
    return result.inserted_primary_key[0]


def messages(c: Connection, intake_id: str) -> list[dict[str, Any]]:
    """The whole conversation, oldest first. Escalation never removes anything."""
    return [
        {"id": r["id"], "role": r["role"], "kind": r["kind"], "text": r["text"],
         "meta": json.loads(r["meta_json"]), "at": _iso(r["created_at"])}
        for r in c.execute(select(db.chat_messages).where(db.chat_messages.c.intake_id == intake_id)
                           .order_by(db.chat_messages.c.id)).mappings()
    ]


def list_threads(c: Connection, status: str | None = None) -> list[dict[str, Any]]:
    query = select(db.threads).order_by(db.threads.c.created_at.desc())
    if status:
        query = query.where(db.threads.c.status == status)
    out = []
    for r in c.execute(query).mappings():
        count = c.execute(select(func.count()).select_from(db.chat_messages)
                          .where(db.chat_messages.c.intake_id == r["intake_id"])).scalar_one()
        out.append({"intakeId": r["intake_id"], "patientId": r["patient_id"], "status": r["status"],
                    "escalatedAt": _iso(r["escalated_at"]), "messageCount": count})
    return out


def escalate(c: Connection, intake_id: str, reason: dict[str, Any]) -> bool:
    """Mark the thread escalated. True only the first time; a second call changes nothing."""
    result = c.execute(update(db.threads)
                       .where(db.threads.c.intake_id == intake_id, db.threads.c.status == OPEN)
                       .values(status=ESCALATED, escalated_at=datetime.now(UTC), escalation_json=json.dumps(reason)))
    return result.rowcount == 1


# ---------------------------------------------------------------- SOAP draft


def build_soap(c: Connection, intake_id: str, thread: dict[str, Any]) -> tuple[dict[str, Any], str]:
    """(SOAP note, patient-facing reply text), built by code. The doctor edits both before anything is sent."""
    gate = store.run_gate(c, intake_id, "soap_draft")
    answers, _ = store.gate_inputs(c, intake_id)
    context = store.current_context(c, intake_id)
    said = [m["text"][:300] for m in messages(c, intake_id) if m["role"] == "patient"][-10:]
    reason = thread.get("escalation") or {}
    soap = {
        "label": LABEL,
        "subjective": {"patientWords": said, "note": "The patient's own words, newest last."},
        "objective": [f"{f['label']}: {f['value']}" for f in store.facts(answers, context)],
        "assessment": {
            "gateVerdict": gate["verdict"],
            "level": gate.get("level"),
            "firedRules": [{"ruleId": r["ruleId"], "reason": r["reason"]} for r in gate["firedRules"]],
            "escalatedBecause": reason.get("trigger"),
            "note": "No ranking or differential: the safety gate stopped this patient.",
        },
        "plan": [
            "Doctor to read the full thread and contact the patient promptly.",
            "Confirm the reported warning sign directly with the patient.",
            "Advise urgent in-person assessment if the warning sign is confirmed.",
        ],
        "generatedBy": "code",
    }
    return soap, AI_REPLY


# ---------------------------------------------------------------- drafts: AI, edits, approval


def _draft_row(r) -> dict[str, Any]:
    return {"id": r["id"], "version": r["version"], "author": r["author"], "status": r["status"],
            "soap": json.loads(r["soap_json"]), "replyText": r["reply_text"], "at": _iso(r["created_at"])}


def drafts(c: Connection, intake_id: str) -> list[dict[str, Any]]:
    """Every draft version, oldest first."""
    return [_draft_row(r) for r in c.execute(
        select(db.reply_drafts).where(db.reply_drafts.c.intake_id == intake_id)
        .order_by(db.reply_drafts.c.version)).mappings()]


def latest_draft(c: Connection, intake_id: str) -> dict[str, Any] | None:
    history = drafts(c, intake_id)
    return history[-1] if history else None


def add_draft(c: Connection, intake_id: str, author: str, status: str, soap: dict[str, Any], reply_text: str) -> dict[str, Any]:
    version = (c.execute(select(func.coalesce(func.max(db.reply_drafts.c.version), 0))
                         .where(db.reply_drafts.c.intake_id == intake_id)).scalar_one()) + 1
    c.execute(insert(db.reply_drafts).values(
        intake_id=intake_id, version=version, author=author, status=status,
        soap_json=json.dumps(soap), reply_text=reply_text))
    return latest_draft(c, intake_id)  # type: ignore[return-value]


def draft_problems(soap: Any, reply_text: Any) -> list[str]:
    """Why a doctor's edit cannot be saved (empty list means fine)."""
    problems = []
    if not isinstance(reply_text, str) or not reply_text.strip():
        problems.append("replyText must be a non-empty string.")
    elif len(reply_text) > MAX_REPLY:
        problems.append(f"replyText is longer than {MAX_REPLY} characters.")
    if not isinstance(soap, dict) or not all(k in soap for k in SOAP_KEYS):
        problems.append(f"soap must be an object with {', '.join(SOAP_KEYS)}.")
    elif len(json.dumps(soap)) > 20000:
        problems.append("soap is too large.")
    return problems


def reply_warnings(reply_text: str) -> list[str]:
    """Patient-facing wording the text filter would block (drug, dose, definite diagnosis, injury wording).

    A doctor may still approve it: it is their clinical decision. The warning makes it visible.
    """
    return blocked_reasons(reply_text)


def approve(c: Connection, intake_id: str, doctor_id: str, version: int) -> dict[str, Any]:
    """Approve the latest draft version: the approved text becomes a doctor message the patient can read."""
    latest = latest_draft(c, intake_id)
    if latest is None:
        raise LookupError("no draft")
    if latest["version"] != version:
        raise ValueError(f"stale: latest version is {latest['version']}")
    if latest["status"] == "approved":
        raise ValueError("already approved")
    approved = add_draft(c, intake_id, doctor_id, "approved", latest["soap"], latest["replyText"])
    add_message(c, intake_id, "doctor", "reply", approved["replyText"],
                {"draftVersion": approved["version"], "approvedBy": doctor_id})
    c.execute(update(db.threads).where(db.threads.c.intake_id == intake_id).values(status=DOCTOR_REPLIED))
    return approved


def escalate_open_thread(c: Connection, intake_id: str, patient_id: str, gate: dict[str, Any],
                         trigger: dict[str, Any], message_meta: dict[str, Any] | None = None) -> str:
    """Escalate the intake's thread once (referral text, AI draft for the doctor). Returns the thread status.

    Shared by chat-style entry points: check-in and the write-in matcher. A thread that is already
    escalated is left exactly as it is.
    """
    thread = ensure_thread(c, intake_id, patient_id)
    if thread["status"] == OPEN:
        reason = {"verdict": gate["verdict"], "level": gate.get("level"),
                  "firedRules": [r["ruleId"] for r in gate["firedRules"]], "trigger": trigger}
        if escalate(c, intake_id, reason):
            soap, reply = build_soap(c, intake_id, get_thread(c, intake_id))  # type: ignore[arg-type]
            add_draft(c, intake_id, "ai", "draft", soap, reply)
            add_message(c, intake_id, "assistant", "escalation", REFERRAL, {"gate": gate["verdict"], **(message_meta or {})})
    return get_thread(c, intake_id)["status"]  # type: ignore[index]
