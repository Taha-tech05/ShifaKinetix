"""A region with no registered safety bank fails closed, in the gate and in the session gate. Never SAFE, never the shoulder."""

import dataclasses
import json

import pytest

from app import gate
from app.gate import BANKS, SHARED_DIR, SHOULDER, bank_for, evaluate, evaluate_region
from app.session_gate import evaluate_session_gate

EXPECTED = {
    "verdict": "RED_FLAG",
    "level": "URGENT",
    "score": 0,
    "firedRules": [{
        "ruleId": "REGION_UNSUPPORTED",
        "matchedAnswers": [],
        "source": "docs/gate-contract.md",
        "reason": "No safety questions for this region; clinical review required.",
    }],
}
UNREGISTERED = ["hand", "", " knee", "KNEE", "knee_left", "constructor", "__proto__", "toString", "hasOwnProperty",
                "shoulder ", "Shoulder", None, 5, True, ["knee"], {"region": "knee"}]


def cases(region):
    name = "gate_test_cases.json" if region == "shoulder" else f"gate_test_cases_{region}.json"
    return json.loads((SHARED_DIR / name).read_text(encoding="utf-8"))["cases"]


SAFE_SHOULDER = next(c for c in cases("shoulder") if c["caseId"] == "routine_low_risk")["answers"]
OTHER_REGIONS = [r for r in BANKS if r != "shoulder"]


# ---------------------------------------------------------------- looking up a bank

def test_every_registered_region_has_its_bank():
    assert set(BANKS) >= {"shoulder", "knee", "lumbar", "ankle"}
    for region, bank in BANKS.items():
        assert bank_for(region) is bank


@pytest.mark.parametrize("region", UNREGISTERED)
def test_an_unregistered_region_has_no_bank_and_the_lookup_never_raises(region):
    assert bank_for(region) is None


# ---------------------------------------------------------------- the gate

@pytest.mark.parametrize("region", UNREGISTERED)
def test_an_unregistered_region_fails_closed_even_for_a_perfectly_safe_set_of_answers(region):
    assert evaluate_region(SAFE_SHOULDER, region) == EXPECTED
    assert evaluate_region(SAFE_SHOULDER, region)["verdict"] != "SAFE"


@pytest.mark.parametrize("region", UNREGISTERED)
def test_it_fails_closed_whatever_the_answers_are(region):
    for answers in (SAFE_SHOULDER, [], None, "x", [{"questionId": "chest"}]):
        assert evaluate_region(answers, region) == EXPECTED


def test_a_missing_or_made_up_bank_fails_closed_instead_of_raising_or_using_the_shoulder():
    assert evaluate(SAFE_SHOULDER, None) == EXPECTED
    assert evaluate(SAFE_SHOULDER, "shoulder") == EXPECTED            # a name is not a bank
    assert evaluate(SAFE_SHOULDER, {}) == EXPECTED
    forged = dataclasses.replace(SHOULDER)                              # equal to the shoulder bank, but not registered
    assert evaluate(SAFE_SHOULDER, forged) == EXPECTED


def test_with_no_bank_argument_it_is_still_the_shoulder_gate():
    assert evaluate(SAFE_SHOULDER)["verdict"] == "SAFE"
    assert evaluate(SAFE_SHOULDER) == evaluate(SAFE_SHOULDER, SHOULDER) == evaluate_region(SAFE_SHOULDER, "shoulder")


@pytest.mark.parametrize("region", ["shoulder", *OTHER_REGIONS])
def test_a_registered_region_gives_exactly_its_own_gate_output(region):
    for case in cases(region):
        assert evaluate_region(case["answers"], region) == case["expectedOutput"], case["caseId"]


def test_another_regions_answers_are_not_read_as_shoulder_answers():
    knee_safe = next(c for c in cases("knee") if c["expectedOutput"]["verdict"] == "SAFE")["answers"]
    assert evaluate_region(knee_safe, "knee")["verdict"] == "SAFE"
    assert evaluate_region(knee_safe, "shoulder")["verdict"] != "SAFE"


def test_the_output_is_a_fresh_object_each_time():
    first = evaluate_region(SAFE_SHOULDER, "nowhere")
    first["verdict"] = "SAFE"
    first["firedRules"].clear()
    assert evaluate_region(SAFE_SHOULDER, "nowhere") == EXPECTED


# ---------------------------------------------------------------- the session gate

@pytest.mark.parametrize("region", UNREGISTERED)
def test_the_session_gate_fails_closed_for_an_unregistered_region(region):
    assert evaluate_session_gate(SAFE_SHOULDER, [], (), region) == EXPECTED


def test_the_session_gate_fails_closed_before_it_looks_at_malformed_input():
    assert evaluate_session_gate("garbage", "garbage", (), "hand") == EXPECTED


def test_the_session_gate_default_is_the_shoulder():
    assert evaluate_session_gate(SAFE_SHOULDER)["verdict"] == "SAFE"
    assert evaluate_session_gate(SAFE_SHOULDER) == evaluate_session_gate(SAFE_SHOULDER, [], (), "shoulder")


@pytest.mark.parametrize("region", ["shoulder", *OTHER_REGIONS])
def test_the_session_gate_matches_the_gate_for_every_registered_region(region):
    checked = 0
    for case in cases(region):
        if any(rule["ruleId"] == "INPUT_INVALID" for rule in case["expectedOutput"]["firedRules"]):
            continue  # the session layer drops unknown ids; only the plain gate calls them invalid
        assert evaluate_session_gate(case["answers"], [], (), region) == case["expectedOutput"], case["caseId"]
        checked += 1
    assert checked >= 20


def six_failed_movements():
    return [{"movementId": f"m{i}", "painful": False, "weak": False, "unableToDo": True, "measuredAngle": None,
             "state": "answered"} for i in range(6)]


def test_failed_movements_only_contradict_a_bank_that_has_the_can_you_move_it_question():
    knee_safe = next(c for c in cases("knee") if c["expectedOutput"]["verdict"] == "SAFE")["answers"]
    assert "unable" not in BANKS["knee"].by_id and "unable" in BANKS["shoulder"].by_id
    assert evaluate_session_gate(knee_safe, six_failed_movements(), (), "knee") == evaluate_region(knee_safe, "knee")
    # the shoulder, with "I can move my arm" answered yes and six movements failed, still asks again
    shoulder = [a if a["questionId"] != "unable" else {**a, "value": False, "state": "answered"} for a in SAFE_SHOULDER]
    if any(a["questionId"] == "unable" for a in shoulder):
        result = evaluate_session_gate(shoulder, six_failed_movements(), (), "shoulder")
        assert any(rule["ruleId"] == "F_unable" for rule in result["firedRules"])


def test_the_wording_of_the_rule_is_the_same_as_in_the_documented_contract():
    contract = (gate.SHARED_DIR.parent / "docs" / "gate-contract.md").read_text(encoding="utf-8")
    assert "REGION_UNSUPPORTED" in contract and EXPECTED["firedRules"][0]["reason"] in contract
