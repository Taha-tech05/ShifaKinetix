"""Chat must never ask for a movement the patient flow does not allow (docs/pending.md SA-5). Draft, awaiting clinician review.

The patient flow (mobile/src/movement/regionMovements.ts) offers guided movements for the shoulder, and for the knee, ankle and
lower back only those marked `inPatientFlow`, never one still waiting for the doctor and never a straight leg raise. Every other
region offers NONE. The expected ids are written out here on purpose: a data change that offers a new movement must fail a test.
"""

import json

import pytest

from app import agent
from app.audit import InMemoryAuditLog
from app.gate import BANKS, SHARED_DIR
from app.session_gate import evaluate_session_gate
from tests.test_region_sync import safe_answers

ALLOWED = {
    "shoulder": {"sideways_raise", "can_position_hold", "outward_push_elbow_at_side", "hand_behind_back", "belly_press", "forward_raise"},
    "knee": {"seated_knee_straighten", "seated_heel_pull", "sit_to_stand", "calf_raise", "seated_turn_in", "seated_turn_out"},
    "ankle": {"heel_walk", "standing_calf_raise", "seated_calf_raise", "sole_out_against_hand", "sole_in_against_hand", "toe_curl"},
    "lumbar": {"standing_side_bend", "seated_knee_lift", "seated_leg_turn_out"},
}
NEVER = {"standing_back_arch", "bridge", "side_lying_leg_lift", "straight_leg_raise"}


def _greedy(state, allowed):  # the most dangerous planner for this rule: it asks for a movement whenever it can
    return "ask_movement" if "ask_movement" in allowed else agent.default_pick(state, allowed)


def _asked(region):
    """Every movement chat asks for when the patient keeps doing what it asks, in order."""
    graph = agent.build_agent(InMemoryAuditLog(), pick_next=_greedy)
    answers = safe_answers(region)
    assert evaluate_session_gate(answers, [], (), region)["verdict"] == "SAFE", region
    done: list[dict] = []
    for _ in range(20):
        state = agent.run_turn(graph, "t", answers, done, region=region)
        pending = state.get("pending") or {}
        if pending.get("action") != "ask_movement":
            return [m["movementId"] for m in done]
        done = [*done, {"movementId": pending["movementId"], "painful": False, "weak": False, "unableToDo": False,
                        "measuredAngle": None, "state": "answered"}]
    raise AssertionError(f"{region}: chat never stopped asking for movements")


@pytest.mark.parametrize("region", sorted(BANKS))
def test_chat_can_only_choose_allowed_movements(region):
    left = agent._movements_left({"region": region, "movements": [], "gate": {"verdict": "SAFE"}})
    assert set(left) == ALLOWED.get(region, set())
    assert not set(left) & NEVER


@pytest.mark.parametrize("region", sorted(BANKS))
def test_a_chat_turn_never_asks_for_a_movement_that_is_not_allowed(region):
    asked = _asked(region)
    assert set(asked) <= ALLOWED.get(region, set()), asked
    if region not in ALLOWED:
        assert asked == []


def test_all_13_regions_are_covered():
    assert len(BANKS) == 13 and set(ALLOWED) <= set(BANKS)


@pytest.mark.parametrize("region", ["knee", "ankle", "lumbar"])
def test_the_allowed_movements_are_asked_in_the_patient_flow_order(region):
    data = json.loads((SHARED_DIR / f"narrowing_{region}.json").read_text(encoding="utf-8"))
    order = {m["id"]: m["order"] for m in data["movements"] if m["id"] in ALLOWED[region]}
    left = agent._movements_left({"region": region, "movements": [], "gate": {"verdict": "SAFE"}})
    assert left == sorted(order, key=order.get)


@pytest.mark.parametrize("region", sorted(BANKS))
def test_the_soon_care_level_still_skips_every_movement(region):
    assert agent._movements_left({"region": region, "movements": [], "gate": {"verdict": "SAFE", "level": "SOON"}}) == []
