"""Version 3 adds optional keys (answer: source, rawText; movement: painZones, painZonesState). The gate must ignore them.

Draft, awaiting clinician review. For every region's shared cases, the gate output with the extra keys equals the output
without them, and the extra keys never turn a danger case into SAFE.
"""

import copy
import json

import pytest

from app.gate import BANKS, SHARED_DIR, evaluate_region

EXTRA_ANSWER_KEYS = {"source": "chip", "rawText": "typed words", "somethingNew": [1, 2]}


def cases(region):
    name = "gate_test_cases.json" if region == "shoulder" else f"gate_test_cases_{region}.json"
    return json.loads((SHARED_DIR / name).read_text(encoding="utf-8"))["cases"]


@pytest.mark.parametrize("region", list(BANKS))
def test_extra_answer_keys_never_change_the_gate_output(region):
    for case in cases(region):
        plain = evaluate_region(copy.deepcopy(case["answers"]), region)
        extra = [{**a, **EXTRA_ANSWER_KEYS} for a in copy.deepcopy(case["answers"])]
        assert evaluate_region(extra, region) == plain, case["caseId"]
        assert plain == case["expectedOutput"], case["caseId"]


@pytest.mark.parametrize("region", list(BANKS))
def test_a_source_value_never_makes_an_unknown_answer_safe(region):
    """An answer with source 'not_sure' or 'skip' keeps its state: the gate reads the state, not the source."""
    for case in cases(region):
        if case["expectedVerdict"] == "SAFE":
            continue
        extra = [{**a, "source": "chip" if a["state"] == "answered" else "not_sure", "rawText": None} for a in case["answers"]]
        assert evaluate_region(extra, region)["verdict"] == case["expectedVerdict"], case["caseId"]
