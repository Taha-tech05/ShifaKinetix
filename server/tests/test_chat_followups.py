# ruff: noqa: F811 - the fixtures are imported from test_api and used as test arguments
"""The AI chat asks the joint, bone and nerve follow-up questions (decision by Taha, 2026-12-05).

When the phone's structure step ends on a joint, bone or nerve, the phone says so when it starts the AI chat. The chat then asks
that category's fixed follow-up questions for the region (shared/followup_bank_<key>.json) before its own questions, leaving out
any the patient already answered in the structure step, in every region. Which questions a region has is decided by the banks
(Zaid placed each one only where its source applies, PR #177), so the expectations below are read from them. The gate is not
changed by any of it. Fictional input only. Draft, awaiting clinician review.
"""

import json
import uuid

import pytest
from test_api import api, doctor, patient  # noqa: F401 - fixtures are used by name
from test_region_sync import cases, post

from app.chat_questions import (
    FOLLOWUP_BANKS,
    REGIONS,
    followup_questions,
    questions_for,
)
from app.gate import BANKS, SHARED_DIR

PREFIX = {"JOINT_CAPSULE": "JOINT", "BONE": "BONE", "NERVE_NECK": "NERVE"}


@pytest.fixture(autouse=True)
def demo_doctor(monkeypatch):
    monkeypatch.setenv("SHIFA_DEMO_DOCTORS", "A=doctor-1")


def structure_ids(region):
    bank = json.loads((SHARED_DIR / f"structure_type_bank_{region}.json").read_text(encoding="utf-8"))
    return [q["questionId"] for q in bank["questions"]]


def intake_after_structure_step(api, who, region):
    """A SAFE, ROUTINE intake whose context holds an answer to every structure question, as the phone sends it."""
    intake, bank = str(uuid.uuid4()), BANKS[region]
    assert api.post(f"/intakes/{intake}/start", headers=who,
                    json={"region": region, "contentVersion": bank.content_version}).status_code == 200
    answers = next(c for c in cases(region) if c["expectedOutput"]["verdict"] == "SAFE"
                   and c["expectedOutput"].get("level") in (None, "ROUTINE"))["answers"]
    for a in answers:
        body = {"idempotencyKey": str(uuid.uuid4()), "intakeId": intake, "contentVersion": bank.content_version,
                "answer": a, "region": region}
        assert post(api, who, body).status_code == 200
    app_answers = [{"questionId": q, "type": "yesno", "value": True, "state": "answered"} for q in structure_ids(region)]
    key = str(uuid.uuid4())
    context = {"idempotencyKey": key, "intakeId": intake, "contentVersion": bank.content_version, "region": region,
               "context": {"regionId": region, "appAnswers": app_answers, "movements": []}}
    assert post(api, who, context, "/sync/context").status_code == 200
    listed = list({a["questionId"]: {"questionId": a["questionId"], "value": a["value"], "state": a["state"]}
                   for a in answers}.values())
    done = api.post(f"/intakes/{intake}/finalize", headers=who, json={"answers": listed, "contextKey": key}).json()
    assert done["gate"] == {"verdict": "SAFE", "level": "ROUTINE"}
    return intake


def chat_through(api, who, intake, first):
    """Answer every chat question ("Yes" or the first option) until the explanation; the questions asked, in order."""
    reply, asked = first, []
    while reply["next"] and reply["next"].get("action") == "ask_question":
        asked.append(reply["next"]["questionId"])
        assert len(asked) <= 8
        value = "Yes" if "Yes" in reply["next"]["options"] else reply["next"]["options"][0]
        reply = api.post(f"/intakes/{intake}/chat", headers=who,
                         json={"questionId": reply["next"]["questionId"], "value": value}).json()
    return asked, reply


def bank_questions(region, category):
    data = json.loads((SHARED_DIR / f"followup_bank_{FOLLOWUP_BANKS[category]}.json").read_text(encoding="utf-8"))
    return sorted(data["regions"][region]["questions"], key=lambda q: q.get("order", 0))


def test_every_written_bank_question_is_offered_in_order_when_nothing_was_answered():
    for region in REGIONS:
        for category in FOLLOWUP_BANKS:
            ids = [q["id"] for q in followup_questions(region, category)]
            assert ids == [q["questionId"] for q in bank_questions(region, category)], (region, category)


def test_a_question_already_answered_in_the_structure_step_is_left_out():
    every = {q["id"] for q in followup_questions("knee", "BONE")}
    assert "Q_BONE_KNEE_NIGHT" in every
    left = {q["id"] for q in followup_questions("knee", "BONE", {"Q_ST_NIGHT", "Q_ST_BONE_POINT"})}
    assert left == {"Q_BONE_KNEE_LOAD_WEEKS"}


def test_muscle_or_an_unknown_type_has_no_follow_ups():
    for value in ("MUSCLE_TENDON", "UNCLEAR", None, 3, "bone"):
        assert followup_questions("knee", value) == []


@pytest.mark.parametrize("region", sorted(REGIONS))
@pytest.mark.parametrize("category", sorted(FOLLOWUP_BANKS))
def test_the_ai_chat_asks_the_follow_up_first_then_explains_without_naming_muscles(api, patient, region, category):
    intake = intake_after_structure_step(api, patient, region)
    first = api.post(f"/intakes/{intake}/chat", headers=patient, json={"start": True, "structureType": category}).json()
    asked, end = chat_through(api, patient, intake, first)
    # the follow-ups not answered in the structure step come first, in the bank's order (none where the bank's section is empty)
    expected = [q["questionId"] for q in bank_questions(region, category) if q.get("structureQuestionId") is None]
    assert asked[:len(expected)] == expected
    assert not any(q.startswith(f"Q_{PREFIX[category]}_") for q in asked[len(expected):])  # the rest were answered already
    assert set(asked[len(expected):]) <= {q["id"] for q in questions_for(region)}  # then the region's own chat questions
    assert end["reply"]["kind"] == "explanation" and end["next"] == {"action": "qa"}
    assert "Muscles that may be involved" not in end["reply"]["text"]
    assert end["gate"] == {"verdict": "SAFE", "level": "ROUTINE"}  # the follow-ups never change the gate


def test_the_follow_up_wording_is_the_banks_and_the_doctor_reads_it(api, patient, doctor):
    intake = intake_after_structure_step(api, patient, "knee")
    first = api.post(f"/intakes/{intake}/chat", headers=patient, json={"start": True, "structureType": "BONE"}).json()
    assert first["next"]["options"] == ["Yes", "No"]
    wording = next(q["wording"] for q in followup_questions("knee", "BONE") if q["id"] == "Q_BONE_KNEE_LOAD_WEEKS")
    assert first["reply"]["text"] == wording
    chat_through(api, patient, intake, first)
    assert api.post(f"/intakes/{intake}/assignment", json={"doctorId": "doctor-1"}, headers=patient).json()["state"] == "sent"
    report = api.get(f"/intakes/{intake}/doctor-report", headers=doctor).json()
    assert wording in [m["text"] for m in report["aiChat"]]


def test_the_structure_type_is_kept_from_the_start_and_a_later_one_is_ignored(api, patient):
    intake = intake_after_structure_step(api, patient, "hip")
    first = api.post(f"/intakes/{intake}/chat", headers=patient, json={"start": True, "structureType": "NERVE_NECK"}).json()
    assert first["next"]["questionId"] == "Q_NERVE_HIP_SPREAD"
    again = api.post(f"/intakes/{intake}/chat", headers=patient, json={"start": True, "structureType": "BONE"}).json()
    assert again["next"]["questionId"] == "Q_NERVE_HIP_SPREAD"  # resumed, not restarted with another type


def test_without_a_structure_type_the_chat_is_unchanged(api, patient):
    intake = intake_after_structure_step(api, patient, "shoulder")
    first = api.post(f"/intakes/{intake}/chat", headers=patient, json={"start": True}).json()
    assert first["next"]["questionId"] == questions_for("shoulder")[0]["id"]


@pytest.mark.parametrize("body", [{"start": True, "structureType": "MUSCLE_TENDON"}, {"start": True, "structureType": "bone"},
                                  {"text": "hello", "structureType": "BONE"}])
def test_a_wrong_structure_type_is_refused(api, patient, body):
    intake = intake_after_structure_step(api, patient, "knee")
    response = api.post(f"/intakes/{intake}/chat", headers=patient, json=body)
    assert response.status_code == 422 and response.json()["detail"]["code"] == "CHAT_START_MALFORMED"
