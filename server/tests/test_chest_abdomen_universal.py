"""ZD-2: the chest and abdomen banks ask the shared chest-pressure question. Draft, awaiting clinician review.

Before this, neither bank asked `chest`: typed "chest pain" opened nothing in the abdomen, and in the chest region the draft list sent it to a
question about SUDDEN pain, which a patient could truthfully answer No.
"""

import pytest

from app import phrase_detector
from app.gate import BANKS, evaluate

REGIONS = ("chest", "abdomen")


def answer(question_id, value):
    return {"questionId": question_id, "type": "yesno", "value": value, "state": "unknown" if value is None else "answered"}


@pytest.mark.parametrize("region", REGIONS)
def test_the_bank_asks_chest_then_breathing_first_and_has_a_new_version(region):
    bank = BANKS[region]
    assert bank.content_version == f"{region}-4"
    assert [q["questionId"] for q in bank.questions][:2] == ["chest", "breathing"]
    chest = bank.by_id["chest"]
    assert (chest["tier"], chest["required"], chest["dangerAnswers"]) == ("hardStop", True, [True])


@pytest.mark.parametrize("region", REGIONS)
def test_yes_to_chest_pressure_is_an_emergency_on_its_own(region):
    result = evaluate([answer("chest", True)], BANKS[region])
    assert (result["verdict"], result["level"]) == ("RED_FLAG", "EMERGENCY")
    assert "E_chest" in [r["ruleId"] for r in result["firedRules"]]


@pytest.mark.parametrize("region", REGIONS)
def test_not_sure_about_chest_pressure_is_never_safe(region):
    result = evaluate([answer("chest", None)], BANKS[region])
    assert result["verdict"] != "SAFE"
    assert "U_chest" in [r["ruleId"] for r in result["firedRules"]]


@pytest.mark.parametrize(("region", "source"), [("chest", "https://www.nhs.uk/conditions/costochondritis/"),
                                                ("abdomen", "https://www.nhs.uk/symptoms/stomach-ache/")])
def test_breathing_keeps_the_region_wording_and_source(region, source):
    question = BANKS[region].by_id["breathing"]
    assert question["wording"] == "Are you struggling to breathe now?"
    assert question["source"] == source
    rule = next(r for r in BANKS[region].rules if r["ruleId"] == "E_breathing")
    assert (rule["source"], rule["level"]) == (source, "EMERGENCY")


@pytest.mark.parametrize("region", REGIONS)
@pytest.mark.parametrize("text", ["I have chest pain", "burning in my chest", "pressure on the chest", "squeezing in the chest",
                                  "seene mein dard", "سینے میں درد"])
def test_typed_chest_pain_would_open_the_chest_question(region, text, monkeypatch):
    # Both regions are still switched off (next test). Switched on here only, to check what their phrases would open.
    monkeypatch.setattr(phrase_detector, "READY_REGIONS", frozenset({"shoulder", region}))
    assert "chest" in [h.question_id for h in phrase_detector.detect(text, region)]


def test_typed_features_stay_off_for_both_regions():
    assert not phrase_detector.supports("chest")
    assert not phrase_detector.supports("abdomen")
