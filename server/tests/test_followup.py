# ruff: noqa: F811 - the fixtures are imported from test_api and used as test arguments
"""Scheduled follow-up check-ins: the doctor asks when to check in again, the same fixed check-in does it."""

from test_all_regions import safe_intake
from test_api import api, doctor, login, patient  # noqa: F401 - fixtures are used by name
from test_region_sync import danger_case, sync_all

from app import checkin
from app.gate import bank_for

REPLY = "Please check in again tomorrow."


def low_risk(region):
    """The re-asked hard-stop questions of THIS region, each answered with no sign."""
    bank = bank_for(region)
    by_id = {q["questionId"]: q for q in bank.questions}
    return [{"questionId": qid, "type": by_id[qid]["type"],
             "value": False if by_id[qid]["type"] == "yesno" else (by_id[qid].get("options") or [{"value": 0}])[0]["value"],
             "state": "answered"} for qid in checkin.ask_again_for(bank)]


def follow_up(api, who, intake):
    return api.get(f"/intakes/{intake}/follow-up", headers=who).json()


def schedule(api, doctor, intake, hours=24):
    return api.post(f"/doctor/threads/{intake}/follow-up", headers=doctor, json={"hours": hours})


def send(api, patient, intake):
    reply = api.post(f"/intakes/{intake}/send", headers=patient)
    assert reply.status_code == 200, reply.text
    return reply.json()


def reply(api, doctor, intake, words=REPLY):
    done = api.post(f"/doctor/sent/{intake}/reply", headers=doctor, json={"replyText": words})
    assert done.status_code == 200, done.text
    return done.json()


def check_in(api, patient, intake, region="knee", client_id="f1"):
    body = {"checkInId": client_id, "status": "same", "answers": low_risk(region)}
    done = api.post(f"/intakes/{intake}/check-in", json=body, headers=patient)
    assert done.status_code == 200, done.text
    return done.json()


def test_a_doctors_reply_makes_a_check_in_due_and_a_check_in_completes_it(api, patient, doctor):
    intake = safe_intake(api, patient, "knee", "fu-due")
    send(api, patient, intake)
    assert follow_up(api, patient, intake)["scheduled"] is False
    reply(api, doctor, intake)
    state = follow_up(api, patient, intake)
    assert (state["scheduled"], state["due"], state["hours"], state["completedAt"]) == (True, True, 0, None)
    summary = api.get("/follow-ups/summary", headers=patient).json()["followUps"]
    assert [(f["intakeId"], f["due"]) for f in summary] == [(intake, True)]
    check_in(api, patient, intake)
    state = follow_up(api, patient, intake)
    assert state["scheduled"] is True and state["due"] is False and state["completedAt"]
    assert (state["lastCheckIn"]["status"], state["lastCheckIn"]["gateVerdict"]) == ("same", "SAFE")
    summary = api.get("/follow-ups/summary", headers=patient).json()["followUps"]
    assert summary[0]["due"] is False and summary[0]["completedAt"]


def test_a_check_in_with_no_schedule_changes_nothing(api, patient):
    intake = safe_intake(api, patient, "knee", "fu-no-schedule")
    check_in(api, patient, intake)
    state = follow_up(api, patient, intake)
    assert state["scheduled"] is False and state["due"] is False and state["lastCheckIn"]["status"] == "same"


def test_scheduling_is_24_48_or_72_and_only_a_case_the_patient_sent(api, patient, doctor):
    intake = safe_intake(api, patient, "knee", "fu-schedule")
    send(api, patient, intake)
    for hours in (24, 48, 72):
        done = schedule(api, doctor, intake, hours)
        assert done.status_code == 200, done.text
        state = done.json()
        assert (state["scheduled"], state["due"], state["hours"]) == (True, False, hours)
    bad = schedule(api, doctor, intake, 12)
    assert bad.status_code == 422 and bad.json()["detail"]["code"] == "FOLLOWUP_MALFORMED"
    not_sent = safe_intake(api, patient, "knee", "fu-not-sent")
    missing = schedule(api, doctor, not_sent, 24)
    assert missing.status_code == 409 and missing.json()["detail"]["code"] == "CASE_NOT_SENT"
    escalated = safe_intake(api, patient, "knee", "fu-escalated")
    sync_all(api, patient, escalated, danger_case("knee")["answers"], "knee")
    refused = schedule(api, doctor, escalated, 24)
    assert refused.status_code == 409 and refused.json()["detail"]["code"] == "CASE_ESCALATED"


def test_a_reply_after_a_completed_check_in_makes_a_new_one_due(api, patient, doctor):
    intake = safe_intake(api, patient, "knee", "fu-again")
    send(api, patient, intake)
    reply(api, doctor, intake)
    check_in(api, patient, intake)
    assert follow_up(api, patient, intake)["due"] is False
    again = api.post(f"/doctor/sent/{intake}/followups", headers=doctor,
                     json={"replyText": "Please check in again tomorrow.", "lastSeenMessageId": 0})
    assert again.status_code == 200, again.text
    state = follow_up(api, patient, intake)
    assert (state["due"], state["hours"], state["completedAt"]) == (True, 0, None)


def test_the_escalation_reason_is_the_gates_own_words(api, patient, doctor):
    intake = safe_intake(api, patient, "shoulder", "fu-reason")
    assert api.get(f"/intakes/{intake}/escalation", headers=patient).json()["reason"] is None
    sync_all(api, patient, intake, danger_case("shoulder")["answers"], "shoulder")
    reason = api.get(f"/intakes/{intake}/escalation", headers=patient).json()["reason"]
    assert isinstance(reason, str) and reason.strip()
    assert api.get(f"/intakes/{intake}/escalation", headers=doctor).json()["reason"] == reason
