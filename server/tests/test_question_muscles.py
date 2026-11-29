# ruff: noqa: F811 - the fixtures are imported from test_api and used as test arguments
"""Doctor-report muscles for the nine regions with no movements (docs/pending.md SA-4). Draft, awaiting clinician review."""

import json
import uuid

import pytest
from test_api import api, doctor, patient  # noqa: F401 - fixtures are used by name
from test_region_sync import danger_case, safe_answers, sync_all

from app import question_muscles as qm
from app.gate import BANKS, SHARED_DIR
from app.narrowing import PATIENT_MOVEMENT_REGIONS, SPECS

NINE = ["abdomen", "calf", "chest", "elbow", "forearm", "head", "hip", "neck", "wrist"]


def yes(question_id, value=True):
    return {"questionId": question_id, "type": "yesno", "value": value, "state": "answered"}


def unsure(question_id):
    return {"questionId": question_id, "type": "yesno", "value": None, "state": "unknown"}


def upload_context(api, who, intake, region, app_answers, movements=()):
    body = {"idempotencyKey": str(uuid.uuid4()), "intakeId": intake, "region": region,
            "contentVersion": BANKS[region].content_version,
            "context": {"regionId": None, "appAnswers": app_answers, "movements": list(movements)}}
    reply = api.post("/sync/context", json=body, headers=who)
    assert reply.status_code == 200, reply.text
    return reply.json()


def report_for(api, patient, doctor, intake, region, app_answers):
    sync_all(api, patient, intake, safe_answers(region), region)
    assert upload_context(api, patient, intake, region, app_answers)["gate"]["verdict"] == "SAFE"
    reply = api.get(f"/intakes/{intake}/doctor-report", headers=doctor)
    assert reply.status_code == 200, reply.text
    return reply.json()


def test_the_nine_regions_are_every_region_without_patient_movements():
    assert sorted(qm.BANKS) == NINE == sorted(set(BANKS) - PATIENT_MOVEMENT_REGIONS)


@pytest.mark.parametrize("region", NINE)
def test_the_questions_and_muscles_are_the_phones_own_data(region):
    bank = json.loads((SHARED_DIR / f"narrowing_bank_{region}.json").read_text(encoding="utf-8"))["questions"]
    assert qm.BANKS[region] == {q["questionId"]: tuple(q["supports"]) for q in bank}
    assert {m for s in qm.BANKS[region].values() for m in s} <= {m["id"] for m in SPECS[region].muscles}
    config = json.loads((SHARED_DIR / "narrowing_config.json").read_text(encoding="utf-8"))
    assert (qm.FULL_MATCH, qm.AGAINST_WEIGHT, qm.MAX_SHOWN) == (
        config["fullMatchCriteria"], config["contradictionWeight"], config["maxCandidatesShown"])


@pytest.mark.parametrize("region", NINE)
def test_every_question_answered_yes_gives_only_muscles_it_speaks_about(region):
    for question_id, supports in qm.BANKS[region].items():
        found = qm.narrow_from_answers([yes(question_id)], region)
        got = [c["muscleId"] for c in found["candidates"]]
        assert got == sorted(supports)[: qm.MAX_SHOWN], question_id
        assert found["cluster"] is (len(supports) > 1)
        assert all(c["confidence"] == 0.5 and question_id in c["reason"] for c in found["candidates"])


@pytest.mark.parametrize("region", NINE)
def test_unknown_doubtful_and_no_answers_add_nothing(region):
    ids = list(qm.BANKS[region])
    empty = {"candidates": [], "cluster": False}
    assert qm.narrow_from_answers([], region) == empty
    assert qm.narrow_from_answers([unsure(q) for q in ids], region) == empty
    assert qm.narrow_from_answers([yes(q, False) for q in ids], region) == empty
    assert qm.narrow_from_answers([yes(q, "yes") for q in ids] + [yes(ids[0], 1)], region) == empty
    assert qm.narrow_from_answers([yes(q) for q in ids] + [yes(q, False) for q in ids], region) == empty  # they disagree
    one = qm.narrow_from_answers([yes(ids[0])], region)
    with_unknowns = qm.narrow_from_answers([yes(ids[0]), *(unsure(q) for q in ids[1:])], region)
    assert one == with_unknowns


def test_a_no_counts_half_against_a_yes_like_the_phone(monkeypatch):
    """Phone: strength = (yes - 0.5 * no) / 2, kept between 0 and 1. One muscle, a made-up bank, so nothing else competes."""
    monkeypatch.setitem(qm.BANKS, "neck", {q: ("scalenes",) for q in ("a", "b", "c")})

    def score(*answers):
        return [c["confidence"] for c in qm.narrow_from_answers(list(answers), "neck")["candidates"]]

    assert score(yes("a")) == [0.5]
    assert score(yes("a"), yes("b")) == [1.0]
    assert score(yes("a"), yes("b"), yes("c")) == [1.0]
    assert score(yes("a"), yes("b", False)) == [0.25]
    assert score(yes("a"), yes("b", False), yes("c", False)) == []  # a score of 0 is not a candidate


@pytest.mark.parametrize("region", ["shoulder", "knee", "ankle", "lumbar", "nowhere"])
def test_a_region_with_movements_or_unknown_is_never_ranked_from_questions(region):
    assert qm.narrow_from_answers([yes("Q_NK_BACK")], region) == {"candidates": [], "cluster": False}


@pytest.mark.parametrize("region", NINE)
def test_the_doctor_report_has_muscles_after_a_positive_answer(api, patient, doctor, region):
    question_id, supports = next(iter(qm.BANKS[region].items()))
    report = report_for(api, patient, doctor, f"q-{region}", region, [yes(question_id)])
    assert [c["muscleId"] for c in report["narrowing"]["candidates"]] == sorted(supports)[: qm.MAX_SHOWN]
    # the same shape the phone already accepts (mobile/src/reports/validation.ts validNarrowing): no new key
    assert set(report["narrowing"]) == {"candidates", "cluster"}
    assert all(set(c) == {"muscleId", "confidence", "reason"} for c in report["narrowing"]["candidates"])
    if report["muscleNote"] is not None:
        assert "Movement testing" not in report["muscleNote"]


@pytest.mark.parametrize("region", ["neck", "chest"])
def test_with_no_positive_answer_the_note_never_claims_movements_were_tested(api, patient, doctor, region):
    report = report_for(api, patient, doctor, f"none-{region}", region, [])
    assert report["narrowing"] == {"candidates": [], "cluster": False}
    assert report["muscleNote"] == "The fixed muscle questions did not point to a specific muscle."


@pytest.mark.parametrize("region", NINE)
def test_the_patient_report_is_unchanged_and_shows_no_muscle_from_the_questions(api, patient, doctor, region):
    question_id, supports = next(iter(qm.BANKS[region].items()))
    report_for(api, patient, doctor, f"p-{region}", region, [yes(question_id)])
    seen = api.get(f"/intakes/p-{region}/report", headers=patient).json()
    assert seen["status"] == "READY" and seen["musclesThatMayBeInvolved"] == [] and not any(m in str(seen) for m in supports)


@pytest.mark.parametrize("region", NINE)
def test_a_stopped_patient_gets_no_muscle_ranking(api, patient, doctor, region):
    sync_all(api, patient, f"stop-{region}", danger_case(region)["answers"], region)
    upload_context(api, patient, f"stop-{region}", region, [yes(next(iter(qm.BANKS[region])))])
    report = api.get(f"/intakes/stop-{region}/doctor-report", headers=doctor).json()
    assert report["gate"]["verdict"] == "RED_FLAG" and report["narrowing"] is None
