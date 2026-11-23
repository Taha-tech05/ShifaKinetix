"""Gate parity for the proposed pain-location field (see docs/pain-location-format.md).

Location fields must never change a gate verdict or which rules fire. These tests use the
real entry point, evaluate_session_gate(answers, movements), and a real /sync/context round trip.
"""

import copy
import json

import pytest
from test_api import (  # noqa: F401
    MOVES,
    SAFE_ROUTINE,
    api,
    complete_screen,
    full_set,
    patient,
    send_context,
)

from app import store
from app.gate import SHARED_DIR
from app.session_gate import evaluate_session_gate

CASES = json.loads((SHARED_DIR / "gate_test_cases.json").read_text(encoding="utf-8"))["cases"]
IDS = [c["caseId"] for c in CASES]
LOCATION = {"painZones": ["front_shoulder", "upper_arm"], "painZonesState": "answered"}


def with_location(movements):
    """Same movements, the painful ones now carrying a pain location."""
    out = copy.deepcopy(movements)
    for m in out:
        if m["painful"]:
            m.update(LOCATION)
    return out


def some_painful(*failed):
    movements = full_set(*failed)
    movements[1]["painful"] = True  # forward_raise hurt
    return movements


@pytest.mark.parametrize("case", CASES, ids=IDS)
def test_location_fields_on_answers_change_nothing(case):
    tagged = copy.deepcopy(case["answers"])
    for a in tagged:
        a.update(LOCATION)
    assert evaluate_session_gate(tagged, []) == evaluate_session_gate(case["answers"], [])


@pytest.mark.parametrize("failed", [(), ("belly_press",)], ids=["none_failed", "one_unable"])
@pytest.mark.parametrize("case", CASES, ids=IDS)
def test_location_on_movement_results_changes_nothing(case, failed):
    plain = some_painful(*failed)
    assert evaluate_session_gate(case["answers"], with_location(plain)) == evaluate_session_gate(case["answers"], plain)


@pytest.mark.parametrize("case", CASES, ids=IDS)
def test_unknown_location_on_movement_results_changes_nothing(case):
    plain = some_painful()
    unknown = copy.deepcopy(plain)
    for m in unknown:
        m.update({"painZones": [], "painZonesState": "unknown"})
    assert evaluate_session_gate(case["answers"], unknown) == evaluate_session_gate(case["answers"], plain)


@pytest.mark.parametrize("case", CASES, ids=IDS)
def test_movement_triggered_numbness_uses_the_normal_path(case):
    """The same canonical answer gives the same verdict whether or not it says it came from a movement."""
    tagged = copy.deepcopy(case["answers"])
    for a in tagged:
        a["source"] = "movement:forward_raise"
    assert evaluate_session_gate(tagged, []) == evaluate_session_gate(case["answers"], [])


def test_server_accepts_stores_and_ignores_location_end_to_end(api, patient):  # noqa: F811
    """/sync/context takes the field today, keeps it in the snapshot, and the gate verdict is unchanged."""
    complete_screen(api, patient, "intake-1")
    send_context(api, patient, "intake-1", regionId="shoulder", appAnswers=[], movements=some_painful())
    before = api.get("/intakes/intake-1/gate", headers=patient).json()

    movements = with_location(some_painful())
    send_context(api, patient, "intake-1", regionId="shoulder", appAnswers=[], movements=movements)
    after = api.get("/intakes/intake-1/gate", headers=patient).json()

    assert before == SAFE_ROUTINE and after == before
    with api.app.state.engine.begin() as c:
        stored = store.current_context(c, "intake-1")["movements"]
    assert [m.get("painZones") for m in stored if m["painful"]] == [LOCATION["painZones"]]
    assert {m["movementId"] for m in stored} == set(MOVES)
