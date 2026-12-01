# ruff: noqa: F811 - the fixtures are imported from test_api and used as test arguments
"""docs/pending.md SD-3: sending a safe or unclear assessment to a doctor. Draft, awaiting clinician review."""

import pytest
from sqlalchemy import text
from test_all_regions import chat_say, safe_intake
from test_api import api, doctor, login, patient  # noqa: F401 - fixtures are used by name
from test_region_sync import danger_case, safe_answers, sync_all

from app import phrase_detector, store
from app.gate import BANKS
from app.report import referral_for

ALL = list(BANKS)
REPLY = "Please come to the clinic this week."


@pytest.fixture
def every_region_ready(monkeypatch):
    """For one test only, so chat answers for every region. Nothing is switched on."""
    monkeypatch.setattr(phrase_detector, "READY_REGIONS", frozenset(ALL))


def send(api, who, intake):
    return api.post(f"/intakes/{intake}/send", headers=who)


def state(api, who, intake):
    return api.get(f"/intakes/{intake}/send", headers=who).json()


def answer(api, doctor, intake, words=REPLY):
    return api.post(f"/doctor/sent/{intake}/reply", headers=doctor, json={"replyText": words})


def chat_page(api, who, intake):
    return api.get(f"/intakes/{intake}/chat", headers=who).json()


def thread_status(api, doctor, intake):
    reply = api.get(f"/doctor/threads/{intake}", headers=doctor)
    return reply.json()["thread"]["status"] if reply.status_code == 200 else None


def go_red(api, patient, region, intake):
    """The patient's later danger answers arrive the way the phone sends them (new idempotency keys)."""
    sync_all(api, patient, intake, danger_case(region)["answers"], region)


@pytest.mark.parametrize("region", ALL)
def test_a_safe_assessment_is_sent_once_and_the_thread_is_not_escalated(api, patient, doctor, region):
    intake = safe_intake(api, patient, region, f"s-{region}")
    assert state(api, patient, intake)["state"] == "not_sent"
    first = send(api, patient, intake)
    assert first.status_code == 200, first.text
    data = first.json()
    assert (data["state"], data["gate"]["verdict"], data["message"], data["repliedAt"]) == ("sent", "SAFE", None, None)
    assert send(api, patient, intake).json()["sentAt"] == data["sentAt"]  # a retry changes nothing
    listed = api.get("/doctor/sent", headers=doctor).json()
    assert listed["total"] == 1
    assert (listed["cases"][0]["intakeId"], listed["cases"][0]["region"], listed["cases"][0]["state"],
            listed["cases"][0]["lastGateVerdict"]) == (intake, region, "sent", "SAFE")
    assert api.get("/doctor/threads", headers=doctor).json()["total"] == 0  # nothing new in the list today's app reads


@pytest.mark.parametrize("region", ALL)
def test_a_later_red_flag_still_escalates_a_sent_case(api, patient, doctor, region):
    intake = safe_intake(api, patient, region, f"later-{region}")
    send(api, patient, intake)
    go_red(api, patient, region, intake)
    assert thread_status(api, doctor, intake) == "escalated"
    assert state(api, patient, intake)["state"] == "escalated"
    refused = answer(api, doctor, intake)
    assert refused.status_code == 409 and refused.json()["detail"]["code"] == "CASE_ESCALATED"
    assert [m for m in chat_page(api, patient, intake)["messages"] if m["role"] == "doctor"] == []


@pytest.mark.parametrize("region", ALL)
def test_a_red_flag_after_the_doctors_reply_still_escalates(api, patient, doctor, region):
    """The reply to a sent case must not move the thread forward, or a later red flag would raise nothing."""
    intake = safe_intake(api, patient, region, f"after-{region}")
    send(api, patient, intake)
    assert answer(api, doctor, intake).json()["state"] == "replied"
    assert thread_status(api, doctor, intake) == "open"
    go_red(api, patient, region, intake)
    assert thread_status(api, doctor, intake) == "escalated" and state(api, patient, intake)["state"] == "escalated"
    detail = api.get(f"/doctor/threads/{intake}", headers=doctor).json()
    assert detail["latestDraft"]["status"] == "draft" and detail["thread"]["escalation"]["verdict"] == "RED_FLAG"
    assert referral_for(region) in [m["text"] for m in chat_page(api, patient, intake)["messages"]]


@pytest.mark.parametrize("region", ALL)
def test_a_red_flag_is_never_sent_it_escalates(api, patient, doctor, region):
    intake = f"red-{region}"
    go_red(api, patient, region, intake)
    data = send(api, patient, intake).json()
    assert (data["state"], data["gate"]["verdict"], data["sentAt"], data["message"]) == (
        "escalated", "RED_FLAG", None, referral_for(region))
    assert api.get("/doctor/sent", headers=doctor).json()["total"] == 0


def test_the_doctors_reply_reaches_the_patient_with_no_new_value_in_the_chat_reply(api, patient, doctor):
    intake = safe_intake(api, patient, "knee", "reply")
    send(api, patient, intake)
    done = answer(api, doctor, intake, f"  {REPLY}  ")
    assert done.status_code == 200 and done.json()["repliedAt"]
    page = chat_page(api, patient, intake)
    assert page["status"] == "open" and page["doctorReplied"] is True
    assert [(m["role"], m["kind"], m["text"]) for m in page["messages"]] == [("doctor", "reply", REPLY)]
    again = answer(api, doctor, intake, "A second message.")
    assert again.status_code == 409 and again.json()["detail"]["code"] == "ALREADY_REPLIED"
    assert len(chat_page(api, patient, intake)["messages"]) == 1


def test_the_ai_chat_stays_available_after_sending_and_after_the_reply(api, patient, doctor):
    intake = safe_intake(api, patient, "shoulder", "chatting")
    send(api, patient, intake)
    for _ in range(2):
        reply = chat_say(api, patient, intake, "hello")
        assert (reply["threadStatus"], reply["escalated"], reply["reply"]["kind"]) == ("open", False, "message")
        if state(api, patient, intake)["state"] == "sent":
            answer(api, doctor, intake)
    assert state(api, patient, intake)["state"] == "replied"


def test_a_danger_phrase_in_chat_after_sending_still_holds_and_a_tap_still_escalates(api, patient, doctor, every_region_ready):
    intake = safe_intake(api, patient, "shoulder", "phrase")
    send(api, patient, intake)
    assert chat_say(api, patient, intake, "I can't breathe")["gate"]["verdict"] == "CLARIFY"
    go_red(api, patient, "shoulder", intake)
    assert state(api, patient, intake)["state"] == "escalated"


@pytest.mark.parametrize("words,reason", [
    ("Take ibuprofen 400 mg tonight.", "drug"), ("You have a fracture.", "definite_diagnosis"),
])
def test_a_flagged_reply_is_refused_and_the_case_can_still_be_answered(api, patient, doctor, words, reason):
    intake = safe_intake(api, patient, "hip", "filtered")
    send(api, patient, intake)
    refused = answer(api, doctor, intake, words)
    assert refused.status_code == 422 and refused.json()["detail"]["code"] == "REPLY_BLOCKED"
    assert reason in refused.json()["detail"]["message"] and words not in refused.text
    assert chat_page(api, patient, intake)["messages"] == [] and state(api, patient, intake)["state"] == "sent"
    assert answer(api, doctor, intake).status_code == 200


@pytest.mark.parametrize("body", [{}, {"replyText": ""}, {"replyText": "   "}, {"replyText": 4}, {"replyText": "a" * 2001}])
def test_a_malformed_reply_is_refused(api, patient, doctor, body):
    intake = safe_intake(api, patient, "calf", "bad-reply")
    send(api, patient, intake)
    refused = api.post(f"/doctor/sent/{intake}/reply", headers=doctor, json=body)
    assert refused.status_code == 422 and refused.json()["detail"]["code"] == "REPLY_MALFORMED"


def test_an_unclear_assessment_can_be_sent_and_is_shown_as_unclear(api, patient, doctor):
    sync_all(api, patient, "unclear", safe_answers("neck")[:1], "neck")  # unfinished: the gate cannot call it safe
    data = send(api, patient, "unclear").json()
    assert (data["state"], data["gate"]["verdict"], data["message"]) == ("sent", "CLARIFY", None)
    assert api.get("/doctor/sent", headers=doctor).json()["cases"][0]["lastGateVerdict"] == "CLARIFY"


def test_nothing_to_send_without_a_stored_answer(api, patient):
    with api.app.state.engine.begin() as c:
        c.execute(text("INSERT INTO intakes (id, patient_id, content_version, region) VALUES ('bare', 'patient-1', 'v', 'knee')"))
    refused = send(api, patient, "bare")
    assert refused.status_code == 409 and refused.json()["detail"]["code"] == "NOTHING_TO_SEND"
    assert state(api, patient, "bare")["state"] == "not_sent"


def test_only_the_owner_sends_and_only_a_doctor_lists_or_replies(api, patient, doctor):
    intake = safe_intake(api, patient, "wrist", "mine")
    other, physio = login(api, "patient-2", "patient"), login(api, "physio-1", "physiotherapist")
    assert send(api, other, intake).status_code == 403 and send(api, doctor, intake).status_code == 403
    assert send(api, physio, intake).status_code == 403 and api.post(f"/intakes/{intake}/send").status_code == 401
    assert api.get(f"/intakes/{intake}/send", headers=other).status_code == 403
    assert api.get(f"/intakes/{intake}/send", headers=physio).status_code == 403
    assert state(api, patient, intake)["state"] == "not_sent"
    send(api, patient, intake)
    for who in (patient, other, physio):
        assert api.get("/doctor/sent", headers=who).status_code == 403
        assert answer(api, who, intake).status_code == 403


def test_a_doctor_cannot_reply_to_a_case_that_was_not_sent(api, patient, doctor):
    intake = safe_intake(api, patient, "elbow", "unsent")
    refused = answer(api, doctor, intake)
    assert refused.status_code == 404 and refused.json()["detail"]["code"] == "CASE_NOT_SENT"


def test_sending_and_replying_are_in_the_audit_and_doctor_records(api, patient, doctor):
    intake = safe_intake(api, patient, "ankle", "records")
    send(api, patient, intake)
    answer(api, doctor, intake)
    runs = api.get(f"/intakes/{intake}/audit", headers=doctor).json()["gateRuns"]
    assert {"case_send", "sent_case_reply"} <= {r["cause"] for r in runs}
    with api.app.state.engine.connect() as c:
        actions = [r[0] for r in c.execute(text("SELECT action FROM doctor_actions WHERE intake_id = :i"), {"i": intake})]
    assert "replied_to_sent_case" in actions


def test_sent_cases_page(api, patient, doctor):
    for n in range(3):
        send(api, patient, safe_intake(api, patient, "head", f"p{n}"))
    pages = [api.get(f"/doctor/sent?limit=1&offset={n}", headers=doctor).json() for n in range(3)]
    assert [p["total"] for p in pages] == [3, 3, 3]
    assert sorted(p["cases"][0]["intakeId"] for p in pages) == ["p0", "p1", "p2"]
    assert api.get("/doctor/sent?limit=0", headers=doctor).status_code == 422


def test_a_red_flag_found_only_at_reply_time_is_saved_even_though_the_reply_is_refused(api, patient, doctor, monkeypatch):
    """A backstop: every known route already escalates. Here the gate is made to say RED_FLAG only when the doctor replies."""
    intake = safe_intake(api, patient, "forearm", "backstop")
    send(api, patient, intake)
    real = store.run_gate
    rule = {"ruleId": "H_test", "matchedAnswers": [], "source": "test", "reason": "test"}

    def red_at_reply(c, intake_id, cause):
        gate = real(c, intake_id, cause)
        return {**gate, "verdict": "RED_FLAG", "level": "URGENT", "firedRules": [rule]} if cause == "sent_case_reply" else gate

    monkeypatch.setattr(store, "run_gate", red_at_reply)
    refused = answer(api, doctor, intake)
    assert refused.status_code == 409 and refused.json()["detail"]["code"] == "CASE_ESCALATED"
    monkeypatch.setattr(store, "run_gate", real)
    assert thread_status(api, doctor, intake) == "escalated"  # not rolled back with the refusal
    assert [m for m in chat_page(api, patient, intake)["messages"] if m["role"] == "doctor"] == []
