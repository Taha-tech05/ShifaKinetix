# ruff: noqa: F811 - the fixtures are imported from test_api and used as test arguments
"""Condition tables and the ranking, per region. Draft, awaiting clinician review.

NO clinical content is invented here. The tables in these tests are SYNTHETIC, built from the ids of the region's own question
bank and narrowing file, labelled TEST ONLY. The real condition tables for other regions are Zaid's task (Z4) and the doctor's.
"""

import copy
import uuid

import pytest
from test_api import api, doctor, patient  # noqa: F401 - fixtures are used by name

from app import conditions
from app.conditions import (
    LABEL,
    ConditionTableError,
    conditions_for,
    sub_regions_of,
    validate,
)
from app.gate import BANKS
from app.narrowing import SPECS
from app.ranking import _region, rank

KNEE = BANKS["knee"]
KNEE_MOVES = list(SPECS["knee"].movements)


def yesno_questions(bank, hard_stop=None):
    return [q for q in bank.questions if q["type"] == "yesno" and q["tier"] != "context"
            and (hard_stop is None or (q["tier"] == "hardStop") == hard_stop)]


def synthetic_table(region="knee", sub_regions=None):
    """6 conditions from the region's own ids: two DANGER ones (with a defining question), four ordinary ones."""
    bank, moves = BANKS[region], list(SPECS[region].movements)
    hard, soft = yesno_questions(bank, True), yesno_questions(bank, False) or yesno_questions(bank, True)[3:]
    rows = []
    for index in range(6):
        danger = index < 2
        q_features = [{"q": hard[index]["questionId"], "expect": True, "w": 2, **({"defining": True} if danger else {})},
                      {"q": soft[index % len(soft)]["questionId"], "expect": False, "w": 1}]
        if len({f["q"] for f in q_features}) < len(q_features):
            q_features.pop()
        rows.append({"id": f"test_{region}_{index}", "name": f"TEST ONLY condition {index}", "danger": danger,
                     "source": "synthetic test fixture, not clinical", "label": LABEL,
                     "features": [*q_features, {"movement": moves[index % len(moves)], "expect": True, "w": 1}]})
    table = {"schemaVersion": 1, "contentVersion": "test-1", "label": LABEL, "region": region, "conditions": rows}
    if sub_regions:
        table["subRegions"] = sub_regions
        rows[2]["features"].append({"region": sub_regions[0], "expect": True, "w": 1})
    return table


def knee_answers(**changed):
    """A low-risk knee path: every always-asked question answered with its first low-risk value, plus changes."""
    out = {}
    for q in KNEE.questions:
        if q["type"] == "yesno":
            out[q["questionId"]] = q["dangerAnswers"][0] is not True if q.get("dangerAnswers") else False
    out.update(changed)
    return [{"questionId": qid, "type": "yesno", "value": value, "state": "answered"} for qid, value in out.items()
            if any(q["questionId"] == qid and q["type"] == "yesno" for q in KNEE.questions)]


@pytest.fixture
def knee_table(monkeypatch):
    table = synthetic_table()
    monkeypatch.setitem(conditions.TABLES, "knee", table)
    monkeypatch.setitem(conditions._VALID, "knee", validate(table, "knee"))
    return table


@pytest.fixture
def no_knee_table(monkeypatch):
    """The knee has a real table now; these tests need a region without one, so the knee's is taken away for the test."""
    monkeypatch.delitem(conditions.TABLES, "knee")
    monkeypatch.delitem(conditions._VALID, "knee")


# ---------------------------------------------------------------- the loader

#: Regions that now have a table of their own. Each is a provisional draft (docs/provisional-until-doctor.md).
HAVE_TABLE = {"shoulder", "knee"}


def test_the_shoulder_table_is_unchanged_and_other_regions_have_none_yet():
    assert conditions_for("shoulder") is conditions.CONDITIONS and len(conditions.CONDITIONS) >= 6
    assert conditions.load_conditions() == conditions.CONDITIONS and conditions.load_conditions(region="shoulder") == conditions.CONDITIONS
    for region in BANKS:
        if region not in HAVE_TABLE:
            assert conditions_for(region) is None, f"{region}: a real table appeared; Zaid's table needs its own review"


@pytest.mark.parametrize("region", ["hand", "", None, 5, ["shoulder"], "Shoulder", " shoulder", "constructor"])
def test_an_unknown_region_has_no_table(region):
    assert conditions_for(region) is None


def test_every_table_on_disk_is_checked_against_its_own_region_at_start_up():
    assert set(conditions.TABLES) == set(conditions._VALID) >= {"shoulder"}
    for region in conditions._VALID:
        assert region in BANKS


# ---------------------------------------------------------------- the validator is per region

def test_a_table_made_from_a_regions_own_ids_validates_for_that_region():
    assert len(validate(synthetic_table("knee"), "knee")) == 6
    assert len(validate(synthetic_table("lumbar"), "lumbar")) == 6


def test_a_shoulder_question_is_unknown_in_a_knee_table():
    table = synthetic_table()
    shoulder_only = next(q for q in BANKS["shoulder"].questions if q["questionId"] not in KNEE.by_id and q["type"] == "yesno")
    table["conditions"][3]["features"].append({"q": shoulder_only["questionId"], "expect": True, "w": 1})
    with pytest.raises(ConditionTableError, match="unknown question id"):
        validate(table, "knee")
    validate(table, "shoulder") if False else None   # (the same id is valid in the shoulder's own bank; not asserted here)


def test_a_shoulder_movement_is_unknown_in_a_knee_table_and_a_knee_one_is_not():
    table = synthetic_table()
    table["conditions"][3]["features"].append({"movement": "sideways_raise", "expect": True, "w": 1})
    with pytest.raises(ConditionTableError, match="unknown movement"):
        validate(table, "knee")
    assert "sideways_raise" not in SPECS["knee"].movements and KNEE_MOVES[0] in SPECS["knee"].movements


def test_the_options_of_a_choice_question_come_from_the_regions_bank():
    table = synthetic_table()
    choice = next(q for q in KNEE.questions if q["type"] == "choice" and q["tier"] != "context")
    table["conditions"][3]["features"].append({"q": choice["questionId"], "expect": "not-an-option", "w": 1})
    with pytest.raises(ConditionTableError, match="one of the question's options"):
        validate(table, "knee")


def test_a_sub_region_feature_needs_the_region_to_declare_its_sub_regions(no_knee_table):
    table = synthetic_table()
    table["conditions"][3]["features"].append({"region": "front", "expect": True, "w": 1})
    with pytest.raises(ConditionTableError, match="unknown region"):
        validate(table, "knee")                       # the knee has no sub-regions yet
    declared = synthetic_table(sub_regions=["front_knee", "back_knee"])
    assert validate(declared, "knee") and sub_regions_of("knee", declared) == ("front_knee", "back_knee")
    assert sub_regions_of("knee") == () and sub_regions_of("shoulder") == ("front", "back", "top")


def test_a_table_for_another_region_or_for_no_region_is_refused():
    with pytest.raises(ConditionTableError, match="not 'hip'"):
        validate(synthetic_table("knee"), "hip")
    with pytest.raises(ConditionTableError, match="no safety bank"):
        validate(synthetic_table("knee"), "hand")


def test_the_old_rules_still_apply_to_every_region():
    for change, message in ((lambda t: t["conditions"].pop(), "6 to 8"), (lambda t: t["conditions"][0].update(danger="yes"), "danger"),
                            (lambda t: t["conditions"][2].update(label="approved"), "label"),
                            (lambda t: t["conditions"][2].update(source=""), "source"),
                            (lambda t: [f.pop("defining", None) for f in t["conditions"][0]["features"]], "defining")):
        table = synthetic_table()
        change(table)
        if message == "6 to 8":
            table["conditions"] = table["conditions"][:3]
        with pytest.raises(ConditionTableError, match=message):
            validate(table, "knee")


# ---------------------------------------------------------------- the ranking is per region

def test_a_region_without_a_table_returns_no_differential_and_never_the_shoulders(no_knee_table):
    assert rank(knee_answers(), [], "knee_left", "knee") == []
    assert rank([], [], None, "nowhere") == []
    assert rank([], [], None, None) == [] and rank([], [], None, 5) == []


def test_the_default_region_is_the_shoulder_and_its_output_is_unchanged():
    from safety_answers import answers
    a = answers(onset="injury")
    assert rank(a, [], "shoulder_right_top") == rank(a, [], "shoulder_right_top", "shoulder")
    assert [c["conditionId"] for c in rank(a, [], None)] and len(rank(a, [], None)) == len(conditions.CONDITIONS)


def test_a_knee_intake_is_ranked_against_the_knee_table_only(knee_table):
    ranked = rank(knee_answers(), [], "knee_left", "knee")
    assert {r["conditionId"] for r in ranked} == {c["id"] for c in knee_table["conditions"]}
    assert not {r["conditionId"] for r in ranked} & {c["id"] for c in conditions.CONDITIONS}
    assert not {r["name"] for r in ranked} & {c["name"] for c in conditions.CONDITIONS}


def test_knee_answers_are_checked_against_the_knee_bank(knee_table):
    bad = [{"questionId": "unable", "type": "yesno", "value": False, "state": "answered"}]   # a shoulder question
    with pytest.raises(ValueError, match="invalid or conflicting"):
        rank(bad, [], None, "knee")


def test_a_danger_condition_with_its_defining_feature_present_is_pinned_first(knee_table):
    danger = knee_table["conditions"][0]
    defining = next(f for f in danger["features"] if f.get("defining"))["q"]
    ranked = rank(knee_answers(**{defining: True}), [], None, "knee")
    assert ranked[0]["conditionId"] == danger["id"] and ranked[0]["pinned"] and ranked[0]["flagged"]


def test_a_danger_condition_whose_defining_feature_is_unknown_is_flagged_never_treated_as_no(knee_table):
    danger = knee_table["conditions"][1]
    defining = next(f for f in danger["features"] if f.get("defining"))["q"]
    answers = [a for a in knee_answers() if a["questionId"] != defining]
    answers.append({"questionId": defining, "type": "yesno", "value": None, "state": "unknown"})
    item = next(r for r in rank(answers, [], None, "knee") if r["conditionId"] == danger["id"])
    assert item["flagged"] and not item["pinned"] and defining in item["unknownFacts"] and defining not in item["contradictedFacts"]


def test_movements_are_read_with_the_regions_own_narrowing(knee_table):
    target = knee_table["conditions"][2]
    moves = [m["movement"] for m in target["features"] if "movement" in m]
    positive = [{"movementId": moves[0], "painful": True, "weak": False, "unableToDo": False, "measuredAngle": None, "state": "answered"}]
    negative = [{**positive[0], "painful": False}]
    on = next(r for r in rank(knee_answers(), positive, None, "knee") if r["conditionId"] == target["id"])
    off = next(r for r in rank(knee_answers(), negative, None, "knee") if r["conditionId"] == target["id"])
    assert on["score"] > off["score"] and any(moves[0] in fact for fact in on["matchedFacts"])


def test_a_shoulder_movement_in_a_knee_ranking_is_an_error_not_a_guess(knee_table):
    shoulder_move = [{"movementId": "sideways_raise", "painful": True, "weak": False, "unableToDo": False, "measuredAngle": None, "state": "answered"}]
    with pytest.raises(ValueError, match="unknown movementId"):
        rank(knee_answers(), shoulder_move, None, "knee")


def test_sub_regions_come_from_the_regions_own_declaration(monkeypatch):
    table = synthetic_table(sub_regions=["front_knee", "back_knee"])
    monkeypatch.setitem(conditions.TABLES, "knee", table)
    monkeypatch.setitem(conditions._VALID, "knee", validate(table, "knee"))
    target = table["conditions"][2]
    for tapped, expected in (("knee_left_front_knee", "matched"), (None, "unknown")):
        item = next(r for r in rank(knee_answers(), [], tapped, "knee") if r["conditionId"] == target["id"])
        assert any("region_front_knee" in f for f in item[f"{expected}Facts"]), tapped
    for tapped in ("knee_left", "hip_left"):                       # a tapped id that names none of the declared sub-regions is
        with pytest.raises(ValueError, match="unknown regionId"):  # refused, as for the shoulder; the API catches it and retries with None
            rank(knee_answers(), [], tapped, "knee")


def test_a_region_with_no_sub_regions_gives_none_for_any_tapped_id():
    for tapped in (None, "knee_left", "knee", "anything"):
        assert _region(tapped, ()) is None
    assert _region("shoulder_right_top") == "top" and _region(None) is None
    with pytest.raises(ValueError):
        _region("knee_left")                                      # the shoulder's behaviour is unchanged


# ---------------------------------------------------------------- the doctor report

def sync_knee(api, who, intake, answers):
    for answer in answers:
        reply = api.post("/sync/answers", json={"idempotencyKey": str(uuid.uuid4()), "intakeId": intake, "region": "knee",
                                                  "contentVersion": KNEE.content_version, "answer": answer}, headers=who)
        assert reply.status_code == 200, reply.text


def safe_knee_answers():
    import json

    from app.gate import SHARED_DIR
    cases = json.loads((SHARED_DIR / "gate_test_cases_knee.json").read_text(encoding="utf-8"))["cases"]
    return next(c for c in cases if c["expectedOutput"]["verdict"] == "SAFE")["answers"]


def test_without_a_table_a_safe_knee_report_has_no_differential(api, patient, doctor, no_knee_table):
    sync_knee(api, patient, "k0", safe_knee_answers())
    report = api.get("/intakes/k0/doctor-report", headers=doctor).json()
    assert report["gate"]["verdict"] == "SAFE" and report["downstream"] == "no_condition_table" and report["differential"] == []


def test_with_a_table_a_safe_knee_report_is_ranked_with_the_knee_conditions_only(api, patient, doctor, knee_table):
    sync_knee(api, patient, "k1", safe_knee_answers())
    report = api.get("/intakes/k1/doctor-report", headers=doctor).json()
    assert report["downstream"] == "ranked" and report["region"] == "knee"
    assert {d["conditionId"] for d in report["differential"]} == {c["id"] for c in knee_table["conditions"]}
    assert all(d["condition"].startswith("TEST ONLY") for d in report["differential"])
    assert report["muscleNote"] and report["writeUpBy"] == "template"          # tests never call the real model


def test_the_ranking_of_a_red_flag_knee_intake_is_never_shown(api, patient, doctor, knee_table):
    import json

    from app.gate import SHARED_DIR
    cases = json.loads((SHARED_DIR / "gate_test_cases_knee.json").read_text(encoding="utf-8"))["cases"]
    danger = next(c for c in cases if c["expectedOutput"]["verdict"] == "RED_FLAG"
                  and not any(r["ruleId"] == "INPUT_INVALID" for r in c["expectedOutput"]["firedRules"]))
    sync_knee(api, patient, "k2", danger["answers"])
    report = api.get("/intakes/k2/doctor-report", headers=doctor).json()
    assert report["gate"]["verdict"] == "RED_FLAG" and report["differential"] == [] and report["narrowing"] is None


def test_the_patient_report_never_has_the_ranking_even_when_a_table_exists(api, patient, knee_table):
    import json
    sync_knee(api, patient, "k3", safe_knee_answers())
    body = json.dumps(api.get("/intakes/k3/report", headers=patient).json())
    assert "TEST ONLY" not in body and "differential" not in body.lower() and "conditionId" not in body


def test_the_shoulder_report_is_unchanged_and_ranks_the_shoulder_table(api, patient, doctor):
    from test_api import safe_case
    safe_case(api, patient)
    report = api.get("/intakes/intake-1/doctor-report", headers=doctor).json()
    assert report["downstream"] == "ranked" and len(report["differential"]) == len(conditions.CONDITIONS)
    assert {d["conditionId"] for d in report["differential"]} == {c["id"] for c in conditions.CONDITIONS}


def test_a_broken_table_would_stop_the_server_at_start_up_not_rank_wrongly():
    table = copy.deepcopy(synthetic_table())
    table["conditions"][0]["features"][0]["q"] = "no_such_question"
    with pytest.raises(ConditionTableError):
        validate(table, "knee")


def test_every_ranking_call_made_for_a_report_carries_the_intakes_region(api, patient, doctor, knee_table, monkeypatch):
    """The retry for a bad tapped id must not hide a call that forgot the region (it would raise, then be retried)."""
    import app.api as api_module
    calls = []

    def spy(answers, movements=None, region_id=None, region="shoulder"):
        calls.append(region)
        return rank(answers, movements, region_id, region)

    monkeypatch.setattr(api_module, "rank", spy)
    sync_knee(api, patient, "k4", safe_knee_answers())
    assert api.get("/intakes/k4/doctor-report", headers=doctor).json()["downstream"] == "ranked"
    assert calls == ["knee"], calls
