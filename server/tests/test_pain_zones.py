"""Optional pain location on movement results (docs/pain-location-format.md)."""

import copy

import pytest
from test_api import answer, api, complete_screen, patient, send, send_context  # noqa: F401  # noqa: F401

from app import pain_zones, store
from app.narrowing import CLUSTER_MARGIN, MAX_CANDIDATES, narrow

MOVES = ["sideways_raise", "can_position_hold", "outward_push_elbow_at_side", "hand_behind_back", "belly_press", "forward_raise"]
ALL_ZONES = list(pain_zones.ZONE_LABELS)  # the 6 placeholder zones


def mv(movement_id, painful=False, zones=None, zstate="answered", **extra):
    out = {"movementId": movement_id, "painful": painful, "weak": False, "unableToDo": False,
           "measuredAngle": None, "state": "answered"}
    if zones is not None:
        out.update({"painZones": zones, "painZonesState": zstate})
    return {**out, **extra}


def results(painful=(), zones=None):
    """All six movements; the named ones are painful and carry the location."""
    return [mv(m, painful=m in painful, zones=zones if m in painful else None) for m in MOVES]


def ranking(out):
    return [(c["muscleId"], c["confidence"]) for c in out["candidates"]]


@pytest.fixture
def zones_for(monkeypatch):
    """Pretend Zaid filled in which muscle hurts where (the shipped file is empty on purpose)."""
    def apply(**by_muscle):
        for muscle, zones in by_muscle.items():
            monkeypatch.setitem(pain_zones.MUSCLE_ZONES, muscle, frozenset(zones))
    return apply


TIE = ("sideways_raise", "belly_press")                 # subscapularis 0.67 and supraspinatus 0.67, a cluster
CLEAR_LEAD = ("sideways_raise", "hand_behind_back")     # subscapularis 0.67 over supraspinatus 0.50


# ---------------------------------------------------------------- the shipped config is safe and inert

def test_cap_stays_below_the_cluster_margin():
    assert pain_zones.CAP < CLUSTER_MARGIN


def test_shipped_muscle_zone_file_is_empty_so_location_changes_nothing_yet():
    assert pain_zones.MUSCLE_ZONES == {}
    for painful in (TIE, CLEAR_LEAD):
        assert narrow(results(painful, ["front_shoulder"])) == narrow(results(painful))


# ---------------------------------------------------------------- validation: clean_location

@pytest.mark.parametrize("movement,expected", [
    (mv("forward_raise", True), {}),                                                       # not asked: nothing
    (mv("forward_raise", True, ["front_shoulder", "upper_arm"]),
     {"painZones": ["front_shoulder", "upper_arm"], "painZonesState": "answered"}),
    (mv("forward_raise", True, ["front_shoulder", "front_shoulder"]),
     {"painZones": ["front_shoulder"], "painZonesState": "answered"}),                     # de-duplicated
    (mv("forward_raise", True, [], zstate="unknown"), {"painZones": [], "painZonesState": "unknown"}),
    (mv("forward_raise", True, ["front_shoulder"], zstate="unknown"), {}),                  # unknown with zones: invalid
    (mv("forward_raise", False, ["front_shoulder"]), {}),                                  # only after a Pain answer
    ({**mv("forward_raise", True, ["front_shoulder"]), "state": "unknown"}, {}),  # movement not done
    (mv("forward_raise", True, ["not_a_zone"]), {}),                                       # closed list
    (mv("forward_raise", True, ALL_ZONES + ["front_shoulder"]), {}),                       # more than 5
    (mv("forward_raise", True, "front_shoulder"), {}),                                     # not a list
    (mv("forward_raise", True, [7]), {}),
    (mv("forward_raise", True, []), {}),                                                   # answered but empty
    ("not a dict", {}),
])
def test_clean_location(movement, expected):
    assert pain_zones.clean_location(movement) == expected


# ---------------------------------------------------------------- scoring

def test_location_breaks_a_tie_and_adds_a_small_capped_bonus(zones_for):
    base = narrow(results(TIE))
    assert ranking(base) == [("subscapularis", 0.67), ("supraspinatus", 0.67)] and base["cluster"] is True
    zones_for(supraspinatus=["front_shoulder"])
    out = narrow(results(TIE, ["front_shoulder"]))
    assert ranking(out) == [("supraspinatus", 0.69), ("subscapularis", 0.67)]            # 0.67 + STEP
    assert out["cluster"] is base["cluster"] is True                                       # clusters unchanged
    assert {c["muscleId"] for c in out["candidates"]} == {c["muscleId"] for c in base["candidates"]}
    assert "Pain location fits: front of the shoulder." in out["candidates"][0]["reason"]


def test_bonus_is_capped(zones_for):
    zones_for(supraspinatus=ALL_ZONES[:5])
    out = narrow(results(TIE, ALL_ZONES[:5]))
    assert ranking(out)[0] == ("supraspinatus", 0.72)                                      # 0.67 + CAP, not 0.67 + 5 x STEP


def test_location_cannot_overturn_a_clear_lead(zones_for):
    base = narrow(results(CLEAR_LEAD))
    zones_for(supraspinatus=ALL_ZONES[:5])
    out = narrow(results(CLEAR_LEAD, ALL_ZONES[:5]))
    assert [m for m, _ in ranking(out)] == [m for m, _ in ranking(base)] == ["subscapularis", "supraspinatus"]
    assert out["cluster"] is base["cluster"] is False


@pytest.mark.parametrize("make_zones", [
    lambda: None,                       # not asked
    list,                         # asked, "not sure where"
])
def test_absent_or_unknown_location_adds_exactly_zero(zones_for, make_zones):
    """Unknown is not a 'no': it never lowers a candidate."""
    zones_for(supraspinatus=["front_shoulder"], subscapularis=["back_shoulder"])
    base = narrow(results(TIE))
    unknown = results(TIE)
    for m in unknown:
        if m["painful"] and make_zones() is not None:
            m.update({"painZones": [], "painZonesState": "unknown"})
    assert narrow(unknown) == base


def test_zones_that_match_no_muscle_do_not_lower_anyone(zones_for):
    zones_for(supraspinatus=["front_shoulder"])
    assert narrow(results(TIE, ["neck_side"])) == narrow(results(TIE))                    # no penalty in v1


def test_location_cannot_create_a_candidate(zones_for):
    zones_for(supraspinatus=ALL_ZONES[:5], subscapularis=ALL_ZONES[:5])
    nothing_painful = [mv(m, painful=False, zones=["front_shoulder"]) for m in MOVES]     # injected, would be dropped upstream
    assert narrow(nothing_painful)["candidates"] == []


def test_confidence_never_exceeds_one(zones_for):
    base = narrow(results(("outward_push_elbow_at_side",)))
    assert ranking(base)[0][1] == 1.0
    zones_for(infraspinatus=ALL_ZONES[:5], teres_minor=ALL_ZONES[:5])
    out = narrow(results(("outward_push_elbow_at_side",), ALL_ZONES[:5]))
    assert all(c["confidence"] <= 1.0 for c in out["candidates"])
    assert len(out["candidates"]) <= MAX_CANDIDATES


def test_scoring_does_not_mutate_its_input(zones_for):
    zones_for(supraspinatus=["front_shoulder"])
    given = results(TIE, ["front_shoulder"])
    before = copy.deepcopy(given)
    narrow(given)
    assert given == before


# ---------------------------------------------------------------- server carries it

def test_usable_movements_keeps_a_valid_location_and_drops_a_bad_one():
    movements = [
        mv("sideways_raise", True, ["front_shoulder", "upper_arm"]),
        mv("belly_press", True, ["not_a_zone"]),                  # bad: still usable as a movement
        mv("forward_raise", False, ["front_shoulder"]),           # not painful: dropped
        mv("hand_behind_back", True, [], zstate="unknown"),
    ]
    usable, ignored = store.usable_movements(movements)
    by_id = {m["movementId"]: m for m in usable}
    assert ignored == []
    assert by_id["sideways_raise"]["painZones"] == ["front_shoulder", "upper_arm"]
    assert "painZones" not in by_id["belly_press"] and by_id["belly_press"]["painful"] is True
    assert "painZones" not in by_id["forward_raise"]
    assert by_id["hand_behind_back"]["painZonesState"] == "unknown"


def test_doctor_facts_show_the_location():
    context = {"regionId": "shoulder", "movements": [mv("sideways_raise", True, ["front_shoulder", "upper_arm"])]}
    values = {f["label"]: f["value"] for f in store.facts([], context)}
    assert values["Movement sideways_raise"] == "painful; pain location: front of the shoulder, upper arm"


# ---------------------------------------------------------------- numbness uses the normal path

def test_movement_triggered_numbness_is_just_the_canonical_answer(api, patient):  # noqa: F811
    """Numbness reported during a movement is written as the canonical `numb` answer, through the same
    /sync/answers and the same gate as every other answer. It is not a movement field or a pain zone."""
    complete_screen(api, patient, "intake-1")
    send_context(api, patient, "intake-1", regionId="shoulder", appAnswers=[],
                 movements=results(("forward_raise",), ["front_shoulder"]))
    assert api.get("/intakes/intake-1/gate", headers=patient).json()["verdict"] == "SAFE"

    reply = send(api, patient, "intake-1", answer("numb", True))        # patient reports numbness mid-movement

    assert reply["gate"]["verdict"] == "RED_FLAG"
    assert "numb" in [qid for rule in reply["gate"]["firedRules"] for qid in rule["matchedAnswers"]]
    assert api.get("/intakes/intake-1/gate", headers=patient).json()["verdict"] == "RED_FLAG"


def test_reopening_the_sensation_gateway_makes_numbness_a_normal_asked_question(api, patient):  # noqa: F811
    """numb and tingling are only asked once the gateway `sensation` is yes or not sure. So a patient who
    reports numbness during a movement re-answers `sensation`: the gate then asks, and a "not sure" on the
    hard stops can never be SAFE. Same path as any other answer."""
    complete_screen(api, patient, "intake-1")
    assert api.get("/intakes/intake-1/gate", headers=patient).json()["verdict"] == "SAFE"

    opened = send(api, patient, "intake-1", answer("sensation", True))
    assert opened["gate"]["verdict"] == "CLARIFY"
    assert {"M_numb", "M_tingling"} <= {r["ruleId"] for r in opened["gate"]["firedRules"]}

    unsure = send(api, patient, "intake-1", answer("numb", "unsure"))
    assert unsure["gate"]["verdict"] != "SAFE"
    assert "U_numb" in [r["ruleId"] for r in unsure["gate"]["firedRules"]]
