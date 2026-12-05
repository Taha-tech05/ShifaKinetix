"""Separate, draft follow-up questions for the demo chat."""
import json
from pathlib import Path
from typing import Any

_ROOT = Path(__file__).resolve().parents[2]
LABEL = "draft, awaiting clinician review"
REGIONS = frozenset({"shoulder", "elbow", "abdomen", "ankle", "calf", "chest", "forearm",
                     "head", "hip", "knee", "lumbar", "neck", "wrist"})


def questions_for(region: str) -> list[dict[str, Any]]:
    if not isinstance(region, str) or region not in REGIONS:
        return []
    path = _ROOT / "shared" / f"chat_questions_{region}.json"
    try:
        data = json.loads(path.read_text(encoding="utf-8"))
    except (OSError, json.JSONDecodeError):
        return []
    if data.get("label") != LABEL or not isinstance(data.get("questions"), list):
        return []
    return [q for q in data["questions"] if isinstance(q, dict) and isinstance(q.get("id"), str)
            and q.get("type") in ("yes_no", "choice") and isinstance(q.get("wording"), str)
            and isinstance(q.get("options"), list) and isinstance(q.get("source"), str)
            and q.get("label") == LABEL]


def question_for(region: str, question_id: str) -> dict[str, Any] | None:
    return next((q for q in questions_for(region) if q["id"] == question_id), None)


def normalize_answer(question: dict[str, Any], value: Any) -> dict[str, Any] | None:
    if value == "unknown":
        return {"questionId": question["id"], "type": question["type"], "value": None, "state": "unknown"}
    options = question["options"]
    if not isinstance(value, str) or value not in options:
        return None
    return {"questionId": question["id"], "type": question["type"], "value": value, "state": "answered"}


# The structure types whose follow-up bank the AI chat asks (shared/followup_bank_<key>.json). MUSCLE_TENDON has none: its
# questions are the muscle questions. Decision by Taha (2026-12-05); not a clinical decision, no review is claimed.
FOLLOWUP_BANKS = {"JOINT_CAPSULE": "joint", "BONE": "bone", "NERVE_NECK": "nerve"}
YES_NO = ["Yes", "No"]


def followup_questions(region: str, structure_type: Any, answered: frozenset[str] | set[str] = frozenset()) -> list[dict[str, Any]]:
    """The follow-up questions of the region's bank for a structure type, in the chat's question shape, in order.

    A question copied from a structure bank is left out when the patient already answered (or skipped) that structure question:
    `answered` holds the question ids of the intake's app answers. Anything unreadable gives no questions, never a guess."""
    key = FOLLOWUP_BANKS.get(structure_type) if isinstance(structure_type, str) else None
    if key is None or not isinstance(region, str) or region not in REGIONS:
        return []
    try:
        data = json.loads((_ROOT / "shared" / f"followup_bank_{key}.json").read_text(encoding="utf-8"))
        written = data["regions"][region]["questions"]
    except (OSError, json.JSONDecodeError, KeyError, TypeError):
        return []
    if data.get("label") != LABEL or not isinstance(written, list):
        return []
    out = []
    for q in sorted((q for q in written if isinstance(q, dict)), key=lambda q: q.get("order", 0)):
        text, source = q.get("text"), q.get("source")
        if not (isinstance(q.get("questionId"), str) and q.get("type") == "yesno" and q.get("label") == LABEL
                and isinstance(text, dict) and isinstance(text.get("en"), str) and isinstance(source, str)):
            continue
        if q.get("structureQuestionId") in answered:
            continue
        out.append({"id": q["questionId"], "wording": text["en"], "type": "yes_no", "options": list(YES_NO),
                    "source": source, "label": LABEL})
    return out


def intake_questions(region: str, structure_type: Any = None, answered: frozenset[str] | set[str] = frozenset()) -> list[dict[str, Any]]:
    """What the AI chat may ask on one intake: the follow-up questions for its structure type first, then the region's own."""
    return [*followup_questions(region, structure_type, answered), *questions_for(region)]
