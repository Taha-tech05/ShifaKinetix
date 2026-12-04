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
