"""Every region asks the universal danger questions, copied into its bank or taken from the shared block; their safety fields must never drift.

Wording and clarification text may differ by region (a clinician's choice), but a copy whose type, tier, danger answers or
options differ would change what counts as a danger in one region only. This fails CI if that happens. A shared block that
the banks include instead of copying would remove the problem at its source; that is a data-format decision (see
docs/gate-contract.md). Draft, awaiting clinician review.
"""

import importlib.util
import json
from pathlib import Path

import pytest

from app.gate import SHARED_DIR

_SPEC = importlib.util.spec_from_file_location("bank_files", Path(SHARED_DIR).parent / "scripts" / "bank_files.py")
bank_files = importlib.util.module_from_spec(_SPEC)
_SPEC.loader.exec_module(bank_files)

SAFETY_FIELDS = ("type", "tier", "required", "dangerAnswers", "min", "max", "deniedValue", "askWhen", "prefillFrom")


def load_banks():
    banks, rules = {}, {}
    for path in sorted(Path(SHARED_DIR).glob("questions_*.json")):
        region = path.stem.removeprefix("questions_")
        # a region bank as the app sees it (shared questions merged in); the shared file itself is compared too
        doc = json.loads(path.read_text(encoding="utf-8")) if region == "universal" else bank_files.merged(region)[0]
        banks[region] = {q["questionId"]: q for q in doc["questions"]}
    for path in sorted(Path(SHARED_DIR).glob("gate_rules*.json")):
        region = "shoulder" if path.name == "gate_rules.json" else path.stem.removeprefix("gate_rules_")
        doc = json.loads(path.read_text(encoding="utf-8")) if region == "universal" else bank_files.merged(region)[1]
        rules[region] = {r["ruleId"]: r for r in doc["rules"]}
    return banks, rules


BANKS, RULES = load_banks()


def safety_view(question):
    view = {field: question.get(field) for field in SAFETY_FIELDS}
    view["options"] = [option["value"] for option in question.get("options", [])]
    return view


def test_every_region_has_both_a_question_bank_and_a_rule_file():
    assert set(BANKS) == set(RULES) and len(BANKS) >= 13


def test_every_region_uses_the_shared_universal_block_without_local_copies():
    regions = set(BANKS) - {"universal"}
    assert len(regions) == 13
    for region in regions:
        doc = json.loads((Path(SHARED_DIR) / f"questions_{region}.json").read_text(encoding="utf-8"))
        assert "universal" in doc.get("includes", []), region
        local_ids = {q["questionId"] for q in doc["questions"]}
        assert not local_ids.intersection({"chest", "breathing"}), region


@pytest.mark.parametrize("question_id", ["breathing", "chest"])
def test_a_universal_danger_question_has_the_same_safety_fields_in_every_bank_that_has_it(question_id):
    having = {region: bank[question_id] for region, bank in BANKS.items() if question_id in bank}
    assert len(having) >= 11, f"{question_id} should be in nearly every bank"
    views = {region: json.dumps(safety_view(q), sort_keys=True) for region, q in having.items()}
    assert len(set(views.values())) == 1, {region: view for region, view in views.items()}
    assert having["shoulder"]["tier"] == "hardStop" and having["shoulder"]["dangerAnswers"] == [True]


@pytest.mark.parametrize("rule_id", ["E_breathing", "E_chest"])
def test_a_universal_emergency_rule_is_identical_in_every_bank_that_has_it(rule_id):
    having = {region: rules[rule_id] for region, rules in RULES.items() if rule_id in rules}
    assert len(having) >= 11
    views = {region: json.dumps({k: rule.get(k) for k in ("all", "level", "points")}, sort_keys=True) for region, rule in having.items()}
    assert len(set(views.values())) == 1, views
    assert having["shoulder"]["level"] == "EMERGENCY"


def test_the_two_universal_questions_are_asked_in_every_region():
    """The merged shared block must supply the universal questions in all 13 region banks."""
    for question_id in ("chest", "breathing"):
        without = sorted(region for region, bank in BANKS.items() if region != "universal" and question_id not in bank)
        assert without == [], f"{without} lack the {question_id} question in their merged bank"


def test_universal_questions_keep_the_existing_first_two_question_order():
    for region, bank in BANKS.items():
        if region == "universal":
            continue
        ordered = list(bank)
        assert ordered[:2] == ["chest", "breathing"], region


def test_a_guard_that_detects_a_changed_copy():
    """The check itself: change one bank's copy and the views differ (so the tests above would fail)."""
    changed = dict(BANKS["knee"]["breathing"], dangerAnswers=[False])
    assert safety_view(changed) != safety_view(BANKS["shoulder"]["breathing"])
    assert safety_view(dict(BANKS["knee"]["breathing"], wording="other words")) == safety_view(BANKS["shoulder"]["breathing"])
