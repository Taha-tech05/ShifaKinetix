"""Severity Gate, Python side. Draft, awaiting clinician review.

Implements docs/gate-contract.md (v2: weighted triage with linked questions).
Must return exactly the same output as the TypeScript evaluator in
mobile/src/gate/evaluate.ts on every shared case.
Deterministic code only: no LLM, no network.
"""

import json
import math
from dataclasses import dataclass, field
from pathlib import Path
from typing import Any

SHARED_DIR = Path(__file__).resolve().parents[2] / "shared"
POLICY = "docs/gate-contract.md"
MAX_SAFE_INTEGER = 2**53 - 1
LEVEL_RANK = {"ROUTINE": 0, "SOON": 1, "URGENT": 2, "EMERGENCY": 3}


def _load(filename: str) -> dict[str, Any]:
    with open(SHARED_DIR / filename, encoding="utf-8") as f:
        return json.load(f)


@dataclass(frozen=True)
class Bank:
    """One region's question bank and rule file. Every region uses the same contract and the same evaluator."""

    region: str
    content_version: str
    questions: list[dict[str, Any]]
    rules: list[dict[str, Any]]
    thresholds: dict[str, float]
    by_id: dict[str, dict[str, Any]] = field(repr=False)


# The shoulder files keep their original names; every later region uses questions_<region>.json and gate_rules_<region>.json.
_FILES = {"shoulder": ("questions_shoulder.json", "gate_rules.json")}


#: A region may override only these text fields of an included universal question or rule. Every safety field (type, tier, required,
#: dangerAnswers, options, askWhen and so on) and every rule condition, level and point value comes from the shared block alone.
UNIVERSAL_QUESTION_TEXT = ("wording", "clarification", "source", "sourceSection", "adaptation", "label")
UNIVERSAL_RULE_TEXT = ("description", "source", "label")


class UniversalBlockError(ValueError):
    """A bank asks for the shared universal block in a way the contract does not allow. The bank fails to load (fail closed)."""


def merge_universal(region: str, questions_doc: dict[str, Any], rules_doc: dict[str, Any],
                    universal_questions: dict[str, Any], universal_rules: dict[str, Any]) -> tuple[list[dict[str, Any]], list[dict[str, Any]]]:
    """The questions and rules of a bank, with the shared universal block merged in front of the bank's own (docs/gate-contract.md).

    `"includes": ["universal"]` takes every universal question; `"universal:breathing"` (ids after a colon, comma separated) takes
    only those. The universal questions and their rules come first, in the shared file's order, so a bank that adopts the block asks
    and fires in the order it did before. A bank without `includes` is returned unchanged. Anything unclear raises UniversalBlockError.
    """
    includes = questions_doc.get("includes")
    if includes is None:
        return questions_doc["questions"], rules_doc["rules"]
    if not isinstance(includes, list) or not includes or not all(isinstance(i, str) for i in includes):
        raise UniversalBlockError(f"{region}: includes must be a non-empty list of strings")
    shared = {q["questionId"]: q for q in universal_questions["questions"]}
    wanted: set[str] = set()
    for item in includes:
        name, colon, ids = item.partition(":")
        if name != "universal":
            raise UniversalBlockError(f"{region}: unknown include {item!r}")
        # After a colon every id must be real: an empty one ("universal:" or a stray comma) fails here instead of loading no question.
        chosen = ids.split(",") if colon else list(shared)
        for question_id in chosen:
            if question_id not in shared:
                raise UniversalBlockError(f"{region}: {item!r} names a question the universal block does not have")
        wanted.update(chosen)
    text = questions_doc.get("universalText", {})
    rule_text = rules_doc.get("universalRuleText", {})
    if not isinstance(text, dict) or not isinstance(rule_text, dict):
        raise UniversalBlockError(f"{region}: universalText and universalRuleText must be objects")
    for question_id, fields in text.items():
        if question_id not in wanted or not isinstance(fields, dict) or not set(fields) <= set(UNIVERSAL_QUESTION_TEXT):
            raise UniversalBlockError(f"{region}: universalText for {question_id!r} may only set {UNIVERSAL_QUESTION_TEXT}")
    own_ids = {q["questionId"] for q in questions_doc["questions"]}
    if own_ids & wanted:
        raise UniversalBlockError(f"{region}: a universal question is also listed in the bank: {sorted(own_ids & wanted)}")
    merged_questions = [{**q, **text.get(q["questionId"], {})} for q in universal_questions["questions"] if q["questionId"] in wanted]
    merged_rules = []
    for rule in universal_rules["rules"]:
        if all(clause["questionId"] in wanted for clause in rule["all"]):
            fields = rule_text.get(rule["ruleId"], {})
            if not isinstance(fields, dict) or not set(fields) <= set(UNIVERSAL_RULE_TEXT):
                raise UniversalBlockError(f"{region}: universalRuleText for {rule['ruleId']!r} may only set {UNIVERSAL_RULE_TEXT}")
            merged_rules.append({**rule, **fields})
    if set(rule_text) - {r["ruleId"] for r in merged_rules}:
        raise UniversalBlockError(f"{region}: universalRuleText names a rule that is not included")
    if {r["ruleId"] for r in merged_rules} & {r["ruleId"] for r in rules_doc["rules"]}:
        raise UniversalBlockError(f"{region}: a universal rule is also listed in the bank")
    return merged_questions + questions_doc["questions"], merged_rules + rules_doc["rules"]


def load_bank(region: str) -> Bank:
    q_file, r_file = _FILES.get(region, (f"questions_{region}.json", f"gate_rules_{region}.json"))
    questions, rules = _load(q_file), _load(r_file)
    if questions.get("includes") is not None:
        merged_q, merged_r = merge_universal(region, questions, rules, _load("questions_universal.json"), _load("gate_rules_universal.json"))
    else:
        merged_q, merged_r = questions["questions"], rules["rules"]
    return Bank(region, questions["contentVersion"], merged_q, merged_r, rules["levels"], {q["questionId"]: q for q in merged_q})


SHOULDER = load_bank("shoulder")
#: Regions with a safety bank. A region missing here has no guided assessment yet.
BANKS: dict[str, Bank] = {"shoulder": SHOULDER, **{r: load_bank(r) for r in ("knee", "lumbar", "ankle", "neck", "hip", "elbow", "wrist", "chest", "abdomen", "calf", "forearm", "head")}}

# The shoulder bank under its original names, for existing callers.
RULES: list[dict[str, Any]] = SHOULDER.rules
THRESHOLDS: dict[str, float] = SHOULDER.thresholds
QUESTIONS: list[dict[str, Any]] = SHOULDER.questions
CONTENT_VERSION: str = SHOULDER.content_version
_QUESTIONS_BY_ID = SHOULDER.by_id


def _is_number(x: Any) -> bool:
    # bool is a subclass of int in Python; a JSON true/false is never a number.
    return isinstance(x, (int, float)) and not isinstance(x, bool)


def _same(a: Any, b: Any) -> bool:
    """Strict equality like TypeScript ===, so True never equals 1 or "true"."""
    if isinstance(a, bool) or isinstance(b, bool):
        return isinstance(a, bool) and isinstance(b, bool) and a == b
    if _is_number(a) and _is_number(b):
        return a == b
    return type(a) is type(b) and a == b


def value_matches(clause: dict[str, Any], value: Any) -> bool:
    """Does an answered value meet a clause (equals, in, or atLeast with an optional below)?"""
    if "equals" in clause:
        return _same(value, clause["equals"])
    if "in" in clause:
        return any(_same(value, option) for option in clause["in"])
    if "atLeast" in clause:
        return _is_number(value) and value >= clause["atLeast"] and ("below" not in clause or value < clause["below"])
    return False


def _clause_matches(clause: dict[str, Any], by_id: dict[str, dict[str, Any]], for_asking: bool) -> bool:
    a = by_id.get(clause["questionId"])
    if a is None:
        return False
    if a["state"] == "unknown":
        return for_asking and clause.get("orUnknown") is True
    return a["state"] == "answered" and value_matches(clause, a["value"])


def is_asked_question(q: dict[str, Any], answers: list[dict[str, Any]]) -> bool:
    """Always-required questions, plus linked ones whose askWhen matches (any clause)."""
    if q["tier"] == "context":
        return False
    if q["required"]:
        return True
    by_id = {a["questionId"]: a for a in answers}
    return any(_clause_matches(clause, by_id, True) for clause in q.get("askWhen") or [])


# Contract v1 name: a question is required exactly when it is asked.
is_required_question = is_asked_question


def half_points(question_id: str, bank: Bank = SHOULDER) -> float:
    """Points an uncertain weighted answer adds: half of the largest single-sign points for that question."""
    top = max(
        [0]
        + [
            r["points"]
            for r in bank.rules
            if "points" in r and len(r["all"]) == 1 and r["all"][0]["questionId"] == question_id
        ]
    )
    return top / 2


def is_valid_answer(a: Any, bank: Bank = SHOULDER) -> bool:
    if not isinstance(a, dict):
        return False
    qid = a.get("questionId")
    q = bank.by_id.get(qid) if isinstance(qid, str) else None
    if q is None or a.get("type") != q["type"]:
        return False
    if "clarificationAttempted" in a and not isinstance(a["clarificationAttempted"], bool):
        return False
    state = a.get("state")
    if state == "unknown":
        return "value" in a and a["value"] is None
    if state != "answered":
        return False
    value = a.get("value")
    if q["type"] == "yesno":
        return isinstance(value, bool)
    if q["type"] == "choice":
        return any(_same(option["value"], value) for option in q.get("options") or [])
    if q["type"] in ("number", "duration"):
        if not _is_number(value) or (isinstance(value, float) and not math.isfinite(value)):
            return False
        low = q["min"] if q.get("min") is not None else 0
        high = q["max"] if q.get("max") is not None else MAX_SAFE_INTEGER
        return low <= value <= high
    return False


def _invalid() -> dict[str, Any]:
    return {
        "verdict": "RED_FLAG",
        "level": "URGENT",
        "score": 0,
        "firedRules": [
            {
                "ruleId": "INPUT_INVALID",
                "matchedAnswers": [],
                "source": POLICY,
                "reason": "Invalid or conflicting answers; clinical review required.",
            }
        ],
    }


def _unsupported_region() -> dict[str, Any]:
    """Fail closed: no safety bank for this region. Never SAFE. Same output in mobile/src/gate/evaluate.ts."""
    return {
        "verdict": "RED_FLAG",
        "level": "URGENT",
        "score": 0,
        "firedRules": [
            {
                "ruleId": "REGION_UNSUPPORTED",
                "matchedAnswers": [],
                "source": POLICY,
                "reason": "No safety questions for this region; clinical review required.",
            }
        ],
    }


def bank_for(region: Any) -> Bank | None:
    """The registered bank of a region, or None. Never raises and never falls back to another region's bank."""
    return BANKS.get(region) if isinstance(region, str) else None


def _is_registered(bank: Any) -> bool:
    return any(bank is registered for registered in BANKS.values())


def evaluate_region(answers: Any, region: Any) -> dict[str, Any]:
    """Run the gate for a region by name. A region with no registered bank fails closed (REGION_UNSUPPORTED)."""
    return evaluate(answers, bank_for(region))  # type: ignore[arg-type]


def evaluate(answers: Any, bank: Bank = SHOULDER) -> dict[str, Any]:
    """Run the gate on the complete saved answers of one intake.

    A bank that is not one of the registered banks (None, or a made-up object) fails closed: never SAFE.

    Hard stops set EMERGENCY or URGENT whatever the points. Weighted signals add
    points; an uncertain weighted answer counts half. Missing linked answers, or
    "Not sure" on a hard-stop question, give CLARIFY unless danger already
    stands. Otherwise the score gives SOON or ROUTINE (both SAFE).
    """
    if not _is_registered(bank):
        return _unsupported_region()
    if (
        not isinstance(answers, list)
        or not all(is_valid_answer(a, bank) for a in answers)
        or len({a["questionId"] for a in answers}) != len(answers)
    ):
        return _invalid()

    by_id = {a["questionId"]: a for a in answers}
    fired: list[dict[str, Any]] = []
    hard_stop: str | None = None
    score: float = 0

    for rule in bank.rules:
        if not all(_clause_matches(clause, by_id, False) for clause in rule["all"]):
            continue
        item: dict[str, Any] = {
            "ruleId": rule["ruleId"],
            "matchedAnswers": [c["questionId"] for c in rule["all"]],
            "source": rule["source"],
            "reason": rule["description"],
        }
        if "level" in rule:
            item["level"] = rule["level"]
            if hard_stop is None or LEVEL_RANK[rule["level"]] > LEVEL_RANK[hard_stop]:
                hard_stop = rule["level"]
        else:
            item["points"] = rule.get("points", 0)
            score += item["points"]
        fired.append(item)

    for q in bank.questions:
        a = by_id.get(q["questionId"])
        if q["tier"] != "weighted" or a is None or a["state"] != "unknown":
            continue
        points = half_points(q["questionId"], bank)
        if points <= 0:
            continue
        score += points
        fired.append(
            {
                "ruleId": f"W_{q['questionId']}",
                "matchedAnswers": [q["questionId"]],
                "source": POLICY,
                "reason": "Answer is uncertain; counted at half weight.",
                "points": points,
            }
        )

    incomplete = False
    for q in bank.questions:
        if not is_asked_question(q, answers):
            continue
        qid = q["questionId"]
        a = by_id.get(qid)
        if a is None:
            incomplete = True
            fired.append(
                {
                    "ruleId": f"M_{qid}",
                    "matchedAnswers": [qid],
                    "source": POLICY,
                    "reason": "Required safety answer is missing.",
                }
            )
        elif a["state"] == "unknown" and q["tier"] == "hardStop":
            incomplete = True
            clarified = a.get("clarificationAttempted") is True
            fired.append(
                {
                    "ruleId": f"U_{qid}",
                    "matchedAnswers": [qid],
                    "source": POLICY,
                    "reason": "Uncertainty persists after clarification; clinical review required."
                    if clarified
                    else "Safety answer is uncertain; ask the fixed clarification.",
                }
            )

    if hard_stop is not None or score >= bank.thresholds["URGENT"]:
        level = hard_stop if hard_stop is not None else "URGENT"
        return {"verdict": "RED_FLAG", "level": level, "score": score, "firedRules": fired}
    if incomplete:
        return {"verdict": "CLARIFY", "level": None, "score": score, "firedRules": fired}
    level = "SOON" if score >= bank.thresholds["SOON"] else "ROUTINE"
    return {"verdict": "SAFE", "level": level, "score": score, "firedRules": fired}


def implied_answer(answers: list[dict[str, Any]], question_id: str, bank: Bank = SHOULDER) -> dict[str, Any] | None:
    """The question's answer, or what it counts as when it was not asked.

    If every answer that would open it was given and none opened it (a gateway
    No, or a gradual onset for "changed shape"), it counts as its deniedValue.
    None when not known.
    """
    own = next((a for a in answers if a["questionId"] == question_id), None)
    if own is not None:
        return own
    q = bank.by_id.get(question_id)
    if q is None or "deniedValue" not in q or not q.get("askWhen"):
        return None
    for clause in q["askWhen"]:
        trigger = implied_answer(answers, clause["questionId"], bank)
        if trigger is None or trigger["state"] != "answered" or value_matches(clause, trigger["value"]):
            return None
    return {"questionId": question_id, "type": q["type"], "value": q["deniedValue"], "state": "answered"}


def implied_answers(answers: list[dict[str, Any]], bank: Bank = SHOULDER) -> list[dict[str, Any]]:
    """The answers plus what each unasked detail question counts as. For doctor-side ranking only.

    A denied topic is a real No, not an unknown. The gate itself never needs
    this, because an unasked question fires nothing.
    """
    given = {a["questionId"] for a in answers}
    extra = [implied_answer(answers, q["questionId"], bank) for q in bank.questions if q["questionId"] not in given]
    return [*answers, *(a for a in extra if a is not None)]
