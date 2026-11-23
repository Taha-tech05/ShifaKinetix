"""The universal danger questions and rules are copied into every region bank; their safety fields must never drift.

Wording and clarification text may differ by region (a clinician's choice), but a copy whose type, tier, danger answers or
options differ would change what counts as a danger in one region only. This fails CI if that happens. A shared block that
the banks include instead of copying would remove the problem at its source; that is a data-format decision (see
docs/gate-contract.md). Draft, awaiting clinician review.
"""

import json
from pathlib import Path

import pytest

from app.gate import SHARED_DIR

SAFETY_FIELDS = ("type", "tier", "required", "dangerAnswers", "min", "max", "deniedValue", "askWhen", "prefillFrom")


def load_banks():
    banks, rules = {}, {}
    for path in sorted(Path(SHARED_DIR).glob("questions_*.json")):
        region = path.stem.removeprefix("questions_")
        banks[region] = {q["questionId"]: q for q in json.loads(path.read_text(encoding="utf-8"))["questions"]}
    for path in sorted(Path(SHARED_DIR).glob("gate_rules*.json")):
        region = "shoulder" if path.name == "gate_rules.json" else path.stem.removeprefix("gate_rules_")
        rules[region] = {r["ruleId"]: r for r in json.loads(path.read_text(encoding="utf-8"))["rules"]}
    return banks, rules


BANKS, RULES = load_banks()


def safety_view(question):
    view = {field: question.get(field) for field in SAFETY_FIELDS}
    view["options"] = [option["value"] for option in question.get("options", [])]
    return view


def test_every_region_has_both_a_question_bank_and_a_rule_file():
    assert set(BANKS) == set(RULES) and len(BANKS) >= 13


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


def test_the_two_universal_questions_are_asked_in_every_region_except_where_a_bank_replaces_them():
    """A bank without `chest` must be one where chest pain is the region itself (chest wall) or abdomen."""
    without = sorted(region for region, bank in BANKS.items() if "chest" not in bank)
    assert without == ["abdomen", "chest"], f"{without} no longer ask the chest danger question; check with the clinician"
    assert all("breathing" in bank for bank in BANKS.values())


def test_a_guard_that_detects_a_changed_copy():
    """The check itself: change one bank's copy and the views differ (so the tests above would fail)."""
    changed = dict(BANKS["knee"]["breathing"], dangerAnswers=[False])
    assert safety_view(changed) != safety_view(BANKS["shoulder"]["breathing"])
    assert safety_view(dict(BANKS["knee"]["breathing"], wording="other words")) == safety_view(BANKS["shoulder"]["breathing"])
