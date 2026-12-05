# ruff: noqa: F811 - the fixtures are imported from test_api and used as test arguments
"""The report-to-AI-chat-to-doctor workflow as the phone runs it. Regression tests for the failures found on 2026-12-05.

1. the chat's explanation contained "if you have", which the patient filter blocks, so it was replaced by "talk to a doctor";
2. the agent ranked the app's own answers (fork, basics, structure, muscle questions) with the safety bank's, rank() refused
   them, and the chat failed closed to an escalation on a SAFE, ROUTINE case;
3. after the patient wrote to the doctor, opening the AI chat replayed the doctor conversation's notice;
4. the doctor report now carries the patient's AI chat (not the doctor conversation itself).
"""

import json
import uuid

import pytest
from test_api import api, doctor, patient  # noqa: F401 - fixtures are used by name
from test_region_sync import cases, post

from app.gate import BANKS, SHARED_DIR
from app.text_filter import blocked_reasons

REGIONS = ["shoulder", "hip", "neck", "knee"]


@pytest.fixture(autouse=True)
def demo_doctor(monkeypatch):
    monkeypatch.setenv("SHIFA_DEMO_DOCTORS", "A=doctor-1")


def routine_answers(region):
    return next(c for c in cases(region) if c["expectedOutput"]["verdict"] == "SAFE"
                and c["expectedOutput"].get("level") in (None, "ROUTINE"))["answers"]


def phone_intake(api, who, region, region_id):
    """start -> safety answers -> a context with the app's own answers, as the phone sends it -> finalize."""
    intake, bank = str(uuid.uuid4()), BANKS[region]
    assert api.post(f"/intakes/{intake}/start", headers=who,
                    json={"region": region, "contentVersion": bank.content_version}).status_code == 200
    answers = routine_answers(region)
    for a in answers:
        body = {"idempotencyKey": str(uuid.uuid4()), "intakeId": intake, "contentVersion": bank.content_version,
                "answer": a, "region": region}
        assert post(api, who, body).status_code == 200
    muscle_questions = json.loads((SHARED_DIR / f"narrowing_bank_{region}.json").read_text(encoding="utf-8"))["questions"]
    app_answers = [
        {"questionId": "Q_FORK_POINT", "type": "chooseone", "value": "region", "state": "answered"},
        {"questionId": "Q_BASICS_PAIN_NOW", "type": "scale0to10", "value": 3, "state": "answered"},
        {"questionId": "Q_ST_NIGHT", "type": "yesno", "value": True, "state": "answered"},
        *({"questionId": q["questionId"], "type": "yesno", "value": i == 0, "state": "answered"}
          for i, q in enumerate(muscle_questions[:3])),
    ]
    key = str(uuid.uuid4())
    context = {"idempotencyKey": key, "intakeId": intake, "contentVersion": bank.content_version, "region": region,
               "context": {"regionId": region_id, "appAnswers": app_answers, "movements": []}}
    assert post(api, who, context, "/sync/context").status_code == 200
    listed = list({a["questionId"]: {"questionId": a["questionId"], "value": a["value"], "state": a["state"]}
                   for a in answers}.values())
    done = api.post(f"/intakes/{intake}/finalize", headers=who, json={"answers": listed, "contextKey": key}).json()
    assert done["gate"] == {"verdict": "SAFE", "level": "ROUTINE"}
    return intake


def answer_ai_questions(api, who, intake):
    reply = api.post(f"/intakes/{intake}/chat", json={"start": True}, headers=who).json()
    asked = 0
    while reply["next"] and reply["next"].get("action") == "ask_question":
        asked += 1
        assert asked <= 8
        reply = api.post(f"/intakes/{intake}/chat", headers=who,
                         json={"questionId": reply["next"]["questionId"], "value": reply["next"]["options"][0]}).json()
    return reply


@pytest.mark.parametrize("region,region_id", [("shoulder", "shoulder_right_top"), ("hip", "hip_right_front"),
                                              ("neck", "neck_front"), ("knee", "knee_right_front")])
def test_after_the_questions_a_safe_case_gets_its_explanation_and_then_answers(api, patient, region, region_id):
    intake = phone_intake(api, patient, region, region_id)
    reply = answer_ai_questions(api, patient, intake)
    assert reply["escalated"] is False and reply["threadStatus"] == "open"
    assert reply["reply"]["kind"] == "explanation" and reply["next"] == {"action": "qa"}
    assert "could not show" not in reply["reply"]["text"] and blocked_reasons(reply["reply"]["text"]) == []
    asked = api.post(f"/intakes/{intake}/chat", json={"text": "What can I do at home?"}, headers=patient).json()
    assert asked["escalated"] is False and asked["next"] == {"action": "qa"}  # no key in tests: the fixed fallback


def test_an_unrecognised_tapped_id_does_not_fail_the_chat_closed(api, patient):
    intake = phone_intake(api, patient, "shoulder", "shoulder_right")  # not a sub-region id
    assert answer_ai_questions(api, patient, intake)["reply"]["kind"] == "explanation"


def test_the_ai_chat_and_the_doctor_work_on_the_same_assessment_and_the_doctor_reads_the_ai_chat(api, patient, doctor):
    intake = phone_intake(api, patient, "hip", "hip_right_front")
    answer_ai_questions(api, patient, intake)
    sent = api.post(f"/intakes/{intake}/assignment", json={"doctorId": "doctor-1"}, headers=patient).json()
    assert sent["state"] == "sent"
    to_doctor = api.post(f"/intakes/{intake}/chat", headers=patient,
                         json={"text": "Please look at my answers.", "to": "doctor", "lang": "en"})
    assert to_doctor.status_code == 200 and to_doctor.json()["escalated"] is False
    # the AI chat resumes from its own last reply, not from the doctor conversation's notice
    resumed = api.post(f"/intakes/{intake}/chat", json={"start": True}, headers=patient).json()
    assert resumed["reply"]["kind"] == "explanation"
    report = api.get(f"/intakes/{intake}/doctor-report", headers=doctor).json()
    chat = report["aiChat"]
    assert chat and {m["role"] for m in chat} == {"patient", "assistant"}
    assert all(set(m) == {"role", "kind", "text", "at"} for m in chat)
    assert any(m["kind"] == "explanation" for m in chat)
    assert "Please look at my answers." not in [m["text"] for m in chat]  # the doctor conversation is in the thread
