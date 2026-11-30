"""A region's questions and rules as the app sees them: the shared universal block merged in front (docs/gate-contract.md).

For the content scripts that read the JSON files directly. This is deliberately NOT an evaluator import: the case builders state their
expected outputs without running an evaluator. The evaluators do the strict checking (unknown ids, forbidden overrides) when a bank loads;
`server/tests/test_bank_files.py` checks that this merge gives the same questions and rules as the server's, for every region.
"""

import json
from pathlib import Path

SHARED = Path(__file__).resolve().parents[1] / "shared"


def _load(name: str) -> dict:
    return json.loads((SHARED / name).read_text(encoding="utf-8"))


def file_names(region: str) -> tuple[str, str]:
    return f"questions_{region}.json", "gate_rules.json" if region == "shoulder" else f"gate_rules_{region}.json"


def merged(region: str) -> tuple[dict, dict]:
    """(questions document, rules document) with the included universal questions and their rules first, text overrides applied."""
    question_file, rule_file = file_names(region)
    questions, rules = _load(question_file), _load(rule_file)
    includes = questions.get("includes")
    if not includes:
        return questions, rules
    shared = _load("questions_universal.json")["questions"]
    wanted: set[str] = set()
    for item in includes:
        _, _, ids = item.partition(":")
        wanted.update(ids.split(",") if ids else [q["questionId"] for q in shared])
    text, rule_text = questions.get("universalText", {}), rules.get("universalRuleText", {})
    first = [{**q, **text.get(q["questionId"], {})} for q in shared if q["questionId"] in wanted]
    first_rules = [{**r, **rule_text.get(r["ruleId"], {})} for r in _load("gate_rules_universal.json")["rules"]
                   if all(c["questionId"] in wanted for c in r["all"])]
    return {**questions, "questions": first + questions["questions"]}, {**rules, "rules": first_rules + rules["rules"]}
