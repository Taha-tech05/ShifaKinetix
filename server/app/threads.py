"""Chat threads, the doctor's AI draft reply, edits and approval. Draft, awaiting clinician review.

One thread per intake. Its status moves open -> escalated -> doctor_replied, and back to escalated only when a NEW danger
sign arrives after a reply (note_new_danger). It never returns to open.
Messages and drafts are append-only (see db.py), so escalation keeps the whole conversation and
every draft version. The SOAP draft is built by code from what the patient said and what the gate
decided. It never contains a ranking or a diagnosis for a patient the gate has stopped, and its
patient-facing text must pass the same text filter as every patient-visible string.
"""

import json
from datetime import UTC, datetime, timedelta
from typing import Any

from sqlalchemy import Connection, func, insert, select, update

from app import db, store, visibility
from app.report import referral_for
from app.text_filter import blocked_reasons
from app.visibility import visible_to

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


def messages(c: Connection, intake_id: str, since: int | None = None, limit: int | None = None) -> list[dict[str, Any]]:
    """The conversation, oldest first. Escalation never removes anything.

    `since` is a message id (the cursor): only messages with a larger id come back, so the phone can poll for what is new.
    `limit` caps how many come back (the oldest first after the cursor); `last_message_id` tells the caller whether more exist.
    """
    query = select(db.chat_messages).where(db.chat_messages.c.intake_id == intake_id)
    if since is not None:
        query = query.where(db.chat_messages.c.id > since)
    query = query.order_by(db.chat_messages.c.id)
    if limit is not None:
        query = query.limit(limit)
    return [
        {"id": r["id"], "role": r["role"], "kind": r["kind"], "text": r["text"],
         "meta": json.loads(r["meta_json"]), "at": _iso(r["created_at"])}
        for r in c.execute(query).mappings()
    ]


def last_message_id(c: Connection, intake_id: str) -> int:
    """The id of the newest message of the thread (0 if none): what the phone stores as its cursor once it has read everything."""
    return c.execute(select(func.coalesce(func.max(db.chat_messages.c.id), 0))
                     .where(db.chat_messages.c.intake_id == intake_id)).scalar_one()


def doctor_reply_signal(c: Connection, intake_id: str) -> dict[str, Any]:
    """How a patient learns that a doctor replied: whether one did, and the id and time of the newest doctor message.

    Only an approved draft ever becomes a doctor message (threads.approve), so this never reveals a draft or a working note.
    """
    row = c.execute(select(db.chat_messages.c.id, db.chat_messages.c.created_at)
                    .where(db.chat_messages.c.intake_id == intake_id, db.chat_messages.c.role == "doctor")
                    .order_by(db.chat_messages.c.id.desc()).limit(1)).first()
    return {"doctorReplied": row is not None, "lastDoctorMessageId": row[0] if row else None,
            "lastDoctorMessageAt": _iso(row[1]) if row else None}


def waiting_signal(c: Connection, intake_id: str) -> dict[str, Any]:
    """Whether a patient message is newer than the last approved doctor reply, and when the newest patient message came.

    Only an approved reply (a `doctor` message) clears it. Reading, opening or drafting never does. For the doctor only.
    """
    last_reply = c.execute(select(func.max(db.chat_messages.c.id))
                           .where(db.chat_messages.c.intake_id == intake_id, db.chat_messages.c.role == "doctor")).scalar_one()
    newest = c.execute(select(db.chat_messages.c.id, db.chat_messages.c.created_at)
                       .where(db.chat_messages.c.intake_id == intake_id, db.chat_messages.c.role == "patient")
                       .order_by(db.chat_messages.c.id.desc()).limit(1)).first()
    return {"awaitingDoctor": newest is not None and (last_reply is None or newest[0] > last_reply),
            "lastPatientMessageAt": _iso(newest[1]) if newest else None}


def newest_patient_message_id(c: Connection, intake_id: str) -> int:
    return c.execute(select(func.coalesce(func.max(db.chat_messages.c.id), 0))
                     .where(db.chat_messages.c.intake_id == intake_id, db.chat_messages.c.role == "patient")).scalar_one()


def patient_name(c: Connection, patient_id: str) -> str | None:
    """The patient display name for the doctor thread list (never the email), or None if they gave none."""
    name = c.execute(select(db.users.c.display_name).where(db.users.c.id == patient_id)).scalar_one_or_none()
    return (name.strip() or None) if isinstance(name, str) else None


def count_threads(c: Connection, status: str | None = None, doctor_id: str | None = None) -> int:
    query = select(func.count()).select_from(db.threads)
    expiry_cutoff = datetime.now(UTC) - timedelta(days=30)
    expired_ids = select(db.intake_progress.c.intake_id).where(
        db.intake_progress.c.completed_at.is_(None), db.intake_progress.c.started_at <= expiry_cutoff)
    query = query.where(db.threads.c.intake_id.not_in(expired_ids))
    if doctor_id is not None:
        query = query.where(visible_to(doctor_id, db.threads.c.intake_id))
    if status:
        query = query.where(db.threads.c.status == status)
    return c.execute(query).scalar_one()


def list_threads(c: Connection, status: str | None = None, limit: int | None = None, offset: int = 0,
                 doctor_id: str | None = None) -> list[dict[str, Any]]:
    """Newest first. `limit` and `offset` page through them (no limit: all, as before). Ties break on the intake id, so pages are stable."""
    query = select(db.threads).order_by(db.threads.c.created_at.desc(), db.threads.c.intake_id)
    expiry_cutoff = datetime.now(UTC) - timedelta(days=30)
    expired_ids = select(db.intake_progress.c.intake_id).where(
        db.intake_progress.c.completed_at.is_(None), db.intake_progress.c.started_at <= expiry_cutoff)
    query = query.where(db.threads.c.intake_id.not_in(expired_ids))
    if doctor_id is not None:
        query = query.where(visible_to(doctor_id, db.threads.c.intake_id))
    if status:
        query = query.where(db.threads.c.status == status)
    if limit is not None:
        query = query.limit(limit).offset(offset)
    elif offset:
        query = query.offset(offset)
    out = []
    for r in c.execute(query).mappings():
        count = c.execute(select(func.count()).select_from(db.chat_messages)
                          .where(db.chat_messages.c.intake_id == r["intake_id"])).scalar_one()
        out.append({"intakeId": r["intake_id"], "patientId": r["patient_id"], "patientName": patient_name(c, r["patient_id"]),
                    "status": r["status"], "escalatedAt": _iso(r["escalated_at"]), "messageCount": count,
                    **waiting_signal(c, r["intake_id"])})
    return out


def escalate(c: Connection, intake_id: str, reason: dict[str, Any]) -> bool:
    """Mark the thread escalated. True only the first time; a second call changes nothing."""
    result = c.execute(update(db.threads)
                       .where(db.threads.c.intake_id == intake_id, db.threads.c.status == OPEN)
                       .values(status=ESCALATED, escalated_at=datetime.now(UTC), escalation_json=json.dumps(reason)))
    if result.rowcount != 1:
        return False
    visibility.on_flag(c, intake_id, reason.get("firedRules", []))
    return True


def note_new_danger(c: Connection, intake_id: str, gate: dict[str, Any], trigger: dict[str, Any],
                    entered: set[str] = frozenset(), typed: bool = False, tell_patient: bool = True) -> bool:
    """Call when NEW input arrives for a case, BEFORE any first escalation. Does nothing to a case never escalated.

    The input is a new danger sign when: the patient's typed words held a danger phrase (`typed`); or the gate says RED_FLAG
    and either a rule fires that no earlier sign of this case fired, or something just entered (`entered`: question or movement
    ids) is part of a fired rule, even if it repeats an old answer. Rechecking unchanged data is not new input: never call this
    for a retry or a read.

    A new sign restarts the access clocks (visibility.py). After a doctor's reply the thread is also escalated again, with a
    new draft for the doctor and, unless the caller answers the patient itself, the fixed referral. True only after a reply.
    """
    thread = get_thread(c, intake_id)
    if thread is None or thread["status"] == OPEN:
        return False
    red = gate["verdict"] == "RED_FLAG"
    fired = [r["ruleId"] for r in gate["firedRules"]] if red else []
    matched = {m for r in gate["firedRules"] for m in r.get("matchedAnswers", [])} if red else set()
    known = visibility.known_rules(c, intake_id) | set((thread["escalation"] or {}).get("firedRules", []))
    if not (typed or set(fired) - known or set(entered) & matched):
        return False
    replied = thread["status"] == DOCTOR_REPLIED
    visibility.on_flag(c, intake_id, fired, after_reply=replied)
    if not replied:
        return False
    reason = {"verdict": gate["verdict"], "level": gate.get("level"), "firedRules": fired, "trigger": trigger}
    c.execute(update(db.threads).where(db.threads.c.intake_id == intake_id, db.threads.c.status == DOCTOR_REPLIED)
              .values(status=ESCALATED, escalated_at=datetime.now(UTC), escalation_json=json.dumps(reason)))
    soap, reply = build_soap(c, intake_id, get_thread(c, intake_id), gate)  # type: ignore[arg-type]
    add_draft(c, intake_id, "ai", "draft", soap, reply)
    if tell_patient:
        add_message(c, intake_id, "assistant", "escalation", referral_for(store.intake_region(c, intake_id)),
                    {"gate": gate["verdict"]})
    return True


def first_message_since_upload_escalation(c: Connection, intake_id: str) -> bool:
    """True while the patient has sent at most one chat message (the one being handled) after an UPLOAD escalated the thread:
    that message has not been answered yet, so the patient has had no chat reply saying a doctor is needed."""
    thread = get_thread(c, intake_id)
    if thread is None or thread["status"] != ESCALATED or (thread["escalation"] or {}).get("trigger", {}).get("source") != "sync":
        return False
    history = messages(c, intake_id)
    raised = next((m["id"] for m in history if m["kind"] == "escalation" and m["meta"].get("sync")), None)
    return raised is not None and sum(m["role"] == "patient" and m["id"] > raised for m in history) == 1


# ---------------------------------------------------------------- SOAP draft


def build_soap(c: Connection, intake_id: str, thread: dict[str, Any],
               gate: dict[str, Any] | None = None) -> tuple[dict[str, Any], str]:
    """(SOAP note, patient-facing reply text), built by code. The doctor edits both before anything is sent.

    `gate`: a result the caller has just computed and audited from the same stored data; without it the gate runs here."""
    gate = gate or store.run_gate(c, intake_id, "soap_draft")
    answers, _ = store.gate_inputs(c, intake_id)
    context = store.current_context(c, intake_id)
    region = store.intake_region(c, intake_id)  # facts are named with the intake's own question wording
    said = [m["text"][:300] for m in messages(c, intake_id) if m["role"] == "patient"][-10:]
    reason = thread.get("escalation") or {}
    soap = {
        "label": LABEL,
        "subjective": {"patientWords": said, "note": "The patient's own words, newest last."},
        "objective": [f"{f['label']}: {f['value']}" for f in store.facts(answers, context, region)],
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

    A draft with a warning can be saved and edited, but not approved (docs/pending.md SD-1), so it never reaches the patient.
    """
    return blocked_reasons(reply_text)


class ReplyBlocked(Exception):
    """The latest draft's reply text is flagged by the patient-text filter. Carries the reason names only, never the text."""

    def __init__(self, reasons: list[str]) -> None:
        super().__init__(", ".join(reasons))
        self.reasons = reasons


def approve(c: Connection, intake_id: str, doctor_id: str, version: int,
            annotation: dict[str, Any] | None = None) -> dict[str, Any]:
    """Approve the latest draft version: the approved text becomes a doctor message the patient can read.
    `annotation` (a checked copy, app/annotation.py) is stored with that message when given."""
    latest = latest_draft(c, intake_id)
    if latest is None:
        raise LookupError("no draft")
    if latest["version"] != version:
        raise ValueError(f"stale: latest version is {latest['version']}")
    if latest["status"] == "approved":
        raise ValueError("already approved")
    reasons = reply_warnings(latest["replyText"])  # checked here, on the stored text, not on what the phone says it checked
    if reasons:
        raise ReplyBlocked(reasons)
    approved = add_draft(c, intake_id, doctor_id, "approved", latest["soap"], latest["replyText"])
    meta: dict[str, Any] = {"draftVersion": approved["version"], "approvedBy": doctor_id}
    if annotation is not None:
        meta["annotation"] = annotation
    add_message(c, intake_id, "doctor", "reply", approved["replyText"], meta)
    c.execute(update(db.threads).where(db.threads.c.intake_id == intake_id).values(status=DOCTOR_REPLIED))
    return approved


def escalate_open_thread(c: Connection, intake_id: str, patient_id: str, gate: dict[str, Any],
                         trigger: dict[str, Any], message_meta: dict[str, Any] | None = None, reuse_gate: bool = False) -> str:
    """Escalate the intake's thread once (referral text, AI draft for the doctor). Returns the thread status.

    Shared by check-in, the write-in matcher and the upload routes. A thread that is already escalated is left
    exactly as it is. The patient message is the fixed referral sentence of the intake's own region.
    """
    thread = ensure_thread(c, intake_id, patient_id)
    if thread["status"] == OPEN:
        reason = {"verdict": gate["verdict"], "level": gate.get("level"),
                  "firedRules": [r["ruleId"] for r in gate["firedRules"]], "trigger": trigger}
        if escalate(c, intake_id, reason):
            soap, reply = build_soap(c, intake_id, get_thread(c, intake_id), gate if reuse_gate else None)  # type: ignore[arg-type]
            add_draft(c, intake_id, "ai", "draft", soap, reply)
            add_message(c, intake_id, "assistant", "escalation", referral_for(store.intake_region(c, intake_id)),
                        {"gate": gate["verdict"], **(message_meta or {})})
    return get_thread(c, intake_id)["status"]  # type: ignore[index]
