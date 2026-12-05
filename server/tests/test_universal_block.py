"""The shared universal block (S6): both evaluators merge it the same way. Draft, awaiting clinician review.

shared/universal_merge_cases.json is read by this file and by mobile/__tests__/universalBlock.test.ts, so a merge that differs in one
evaluator fails CI. Only the chest and abdomen banks include the block (ZD-2); Z7 moves the other regions one at a time.
"""

import json

import pytest

from app.gate import BANKS, SHARED_DIR, UniversalBlockError, load_bank, merge_universal

FIXTURE = json.loads((SHARED_DIR / "universal_merge_cases.json").read_text(encoding="utf-8"))
CASES = FIXTURE["cases"]


@pytest.mark.parametrize("case", CASES, ids=[c["name"] for c in CASES])
def test_merge_matches_the_shared_cases(case):
    universal = FIXTURE["universal"]
    run = lambda: merge_universal("test", case["questionsDoc"], case["rulesDoc"], universal, universal)
    if case["expect"].get("error"):
        with pytest.raises(UniversalBlockError):
            run()
        return
    questions, rules = run()
    assert [[q["questionId"], q["wording"]] for q in questions] == case["expect"]["questions"]
    assert [[r["ruleId"], r["description"]] for r in rules] == case["expect"]["rules"]


def test_the_cases_cover_both_results_and_errors():
    assert any(c["expect"].get("error") for c in CASES) and any(not c["expect"].get("error") for c in CASES)
    assert len(CASES) >= 15


def test_the_real_universal_files_are_valid_and_labelled():
    questions = json.loads((SHARED_DIR / "questions_universal.json").read_text(encoding="utf-8"))
    rules = json.loads((SHARED_DIR / "gate_rules_universal.json").read_text(encoding="utf-8"))
    assert [q["questionId"] for q in questions["questions"]] == ["chest", "breathing"]
    assert [r["ruleId"] for r in rules["rules"]] == ["E_chest", "E_breathing"]
    for item in [*questions["questions"], *rules["rules"]]:
        assert item["label"] == "draft, awaiting clinician review" and str(item["source"]).strip()
    assert all(q["tier"] == "hardStop" and q["dangerAnswers"] == [True] and q["required"] for q in questions["questions"])
    assert all(r["level"] == "EMERGENCY" for r in rules["rules"])


def test_a_bank_that_includes_the_real_block_loads_with_the_universal_questions_first(tmp_path, monkeypatch):
    from app import gate

    questions = json.loads((SHARED_DIR / "questions_knee.json").read_text(encoding="utf-8"))
    rules = json.loads((SHARED_DIR / "gate_rules_knee.json").read_text(encoding="utf-8"))
    questions["questions"] = [q for q in questions["questions"] if q["questionId"] not in ("chest", "breathing")]
    rules["rules"] = [r for r in rules["rules"] if r["ruleId"] not in ("E_chest", "E_breathing")]
    questions["includes"] = ["universal"]
    (tmp_path / "questions_knee.json").write_text(json.dumps(questions), encoding="utf-8")
    (tmp_path / "gate_rules_knee.json").write_text(json.dumps(rules), encoding="utf-8")
    for name in ("questions_universal.json", "gate_rules_universal.json"):
        (tmp_path / name).write_text((SHARED_DIR / name).read_text(encoding="utf-8"), encoding="utf-8")
    monkeypatch.setattr(gate, "SHARED_DIR", tmp_path)
    merged = load_bank("knee")
    assert [q["questionId"] for q in merged.questions][:2] == ["chest", "breathing"]
    assert [r["ruleId"] for r in merged.rules][:2] == ["E_chest", "E_breathing"]
    # Same questions and rules, in the same order, as the bank that carries its own copies. Only the wording may differ.
    assert [q["questionId"] for q in merged.questions] == [q["questionId"] for q in BANKS["knee"].questions]
    assert [r["ruleId"] for r in merged.rules] == [r["ruleId"] for r in BANKS["knee"].rules]
    for new, old in zip(merged.questions, BANKS["knee"].questions, strict=True):
        assert {k: v for k, v in new.items() if k in ("type", "tier", "required", "dangerAnswers")} == {k: v for k, v in old.items() if k in ("type", "tier", "required", "dangerAnswers")}


def test_every_region_includes_the_block():
    """Chest and abdomen first (ZD-2); every region since the universal block was rolled out (#93)."""
    including = set()
    for region in BANKS:
        name = "questions_shoulder.json" if region == "shoulder" else f"questions_{region}.json"
        if "includes" in json.loads((SHARED_DIR / name).read_text(encoding="utf-8")):
            including.add(region)
    assert including == set(BANKS)
