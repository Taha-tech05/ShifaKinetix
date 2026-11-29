"""Muscles from the fixed muscle questions, for the regions whose patients do no movements. Draft, awaiting clinician review.

DOCTOR ONLY. Deterministic code, no model. The same data as the phone: shared/narrowing_bank_<region>.json (which muscles each
yes or no question speaks about) and shared/narrowing_config.json (placeholder constants, not clinical measurements). The same
match score as mobile/src/narrowing/scoring.ts: (yes - w * no) / fullMatchCriteria, kept between 0 and 1. It is a match score,
not a probability. ONE DIFFERENCE: the phone also adds a small starting value for the tapped spot, which needs its body maps;
the server does not, so the order of near-equal muscles can differ from the phone's.

Only a clear yes or no counts. "Not sure", skipped, never asked, any other value, or two answers that disagree add nothing.
"""

import json
from typing import Any

from app.gate import SHARED_DIR
from app.narrowing import PATIENT_MOVEMENT_REGIONS, SPECS


def _load(name: str) -> dict[str, Any]:
    with open(SHARED_DIR / name, encoding="utf-8") as f:
        return json.load(f)


CONFIG = _load("narrowing_config.json")
FULL_MATCH: float = CONFIG["fullMatchCriteria"]
AGAINST_WEIGHT: float = CONFIG["contradictionWeight"]
CLUSTER_MARGIN: float = CONFIG["leadMargin"]
MAX_SHOWN: int = CONFIG["maxCandidatesShown"]
NOTE = "From the fixed muscle questions; no movements were done. "


def _questions(region: str) -> dict[str, tuple[str, ...]]:
    """questionId -> the muscles a yes supports and a no goes against. Every id must be a muscle of that region."""
    found = {q["questionId"]: tuple(q["supports"]) for q in _load(f"narrowing_bank_{region}.json")["questions"]}
    known = {m["id"] for m in SPECS[region].muscles}
    unknown = {m for supports in found.values() for m in supports} - known
    if unknown:
        raise ValueError(f"narrowing_bank_{region}.json names muscles that narrowing_{region}.json does not have: {sorted(unknown)}")
    return found


#: Only the regions with no patient movements. The others are ranked from movement results (app/narrowing.py), unchanged.
BANKS: dict[str, dict[str, tuple[str, ...]]] = {r: _questions(r) for r in sorted(SPECS) if r not in PATIENT_MOVEMENT_REGIONS}


def _clear_answers(answers: Any, ids: set[str]) -> dict[str, bool]:
    """questionId -> True or False, only where the patient clearly said so. Anything doubtful is left out."""
    seen: dict[str, set[Any]] = {}
    for a in answers if isinstance(answers, list) else []:
        if isinstance(a, dict) and isinstance(a.get("questionId"), str) and a["questionId"] in ids:
            value = a.get("value")
            clear = a.get("state") == "answered" and isinstance(value, bool)
            seen.setdefault(a["questionId"], set()).add(value if clear else None)
    return {q: next(iter(v)) for q, v in seen.items() if len(v) == 1 and None not in v}


def narrow_from_answers(answers: Any, region: str) -> dict[str, Any]:
    """The agreed narrowing output, {candidates: [{muscleId, confidence, reason}], cluster}, from the app answers.

    A muscle is a candidate only if at least one yes speaks for it and its score is above 0. A region with movements, or an
    unknown one, gives nothing.
    """
    questions = BANKS.get(region, {})
    said = _clear_answers(answers, set(questions))
    scored = []
    for muscle in sorted({m for supports in questions.values() for m in supports}):
        about = [q for q, supports in questions.items() if muscle in supports]
        matched = [q for q in about if said.get(q) is True]
        unmatched = [q for q in about if said.get(q) is False]
        score = min(1.0, max(0.0, (len(matched) - AGAINST_WEIGHT * len(unmatched)) / FULL_MATCH))
        if matched and score > 0:
            scored.append({"muscleId": muscle, "score": score, "matched": matched, "unmatched": unmatched,
                           "unknown": [q for q in about if q not in said]})
    if not scored:
        return {"candidates": [], "cluster": False}
    scored.sort(key=lambda s: (-s["score"], s["muscleId"]))
    group = [s for s in scored if scored[0]["score"] - s["score"] < CLUSTER_MARGIN]
    cluster = len(group) > 1
    chosen = (group if cluster else scored)[:MAX_SHOWN]
    note = NOTE
    if cluster:
        note += "These cannot be separated by the answers. "
        tied = sum(s["score"] == chosen[-1]["score"] for s in group)
        if len(group) > MAX_SHOWN and tied > sum(s["score"] == chosen[-1]["score"] for s in chosen):
            note += f"{len(group)} muscles are this close; {MAX_SHOWN} are shown, equal scores in name order. "

    def part(item, name):
        return f"{name}: {', '.join(item[name]) or 'none'}"

    return {"cluster": cluster, "candidates": [
        {"muscleId": s["muscleId"], "confidence": round(s["score"], 2),
         "reason": f"{note}{part(s, 'matched')}; {part(s, 'unmatched')}; {part(s, 'unknown')}."} for s in chosen]}
