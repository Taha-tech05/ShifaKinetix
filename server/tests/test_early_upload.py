# ruff: noqa: F811 - the fixtures are imported from test_api and used as test arguments
"""docs/pending.md SD-6: an assessment started for early upload can only escalate, never clear, until it is finalized.
Draft, awaiting clinician review."""

import uuid
from datetime import UTC, datetime, timedelta

import pytest
from test_api import api, doctor, login, patient  # noqa: F401 - fixtures are used by name
from test_region_sync import danger_case, event, post, safe_answers, sync_all

from app import chat, db
from app.gate import BANKS
from app.report import referral_for

ALL = list(BANKS)


@pytest.fixture(autouse=True)
def demo_settings(monkeypatch):
    monkeypatch.setenv("SHIFA_DEMO_DOCTORS", "A=doctor-1")
    monkeypatch.setenv("SHIFA_ACK_MINUTES", "5")
    monkeypatch.setenv("SHIFA_REPLY_MINUTES", "30")


def start(api, who, intake, region="shoulder"):
    return api.post(f"/intakes/{intake}/start", headers=who,
                    json={"region": region, "contentVersion": BANKS[region].content_version})


def listed(answers):
    """The phone's current answers: the latest for each question, without anything else about them."""
    latest = {a["questionId"]: {"questionId": a["questionId"], "value": a["value"], "state": a["state"]} for a in answers}
    return list(latest.values())


def finalize(api, who, intake, answers, context_key=None):
    return api.post(f"/intakes/{intake}/finalize", headers=who, json={"answers": listed(answers), "contextKey": context_key})


def completion(api, who, intake):
    return api.get(f"/intakes/{intake}/completion", headers=who).json()["completion"]


def code(reply):
    return reply.json()["detail"]["code"]


def gate_of(api, who, intake):
    return api.get(f"/intakes/{intake}/gate", headers=who).json()


def audit_verdicts(api, doctor, intake):
    return [r["verdict"] for r in api.get(f"/intakes/{intake}/audit", headers=doctor).json()["gateRuns"]]


def begun(api, who, intake, answers, region="shoulder"):
    assert start(api, who, intake, region).status_code == 200
    return sync_all(api, who, intake, answers, region)


# ---------------------------------------------------------------- unfinished is never safe


@pytest.mark.parametrize("region", ALL)
def test_an_unfinished_assessment_is_never_safe_anywhere(api, patient, doctor, region):
    answers = safe_answers(region)
    assert start(api, patient, "half", region).json()["completion"] == "in_progress"
    for answer in answers:  # also after the LAST answer, when the same set would be SAFE if it were finished
        ack = post(api, patient, event("half", answer, region)).json()
        assert ack["gate"]["verdict"] == "CLARIFY", ack["gate"]
    held = gate_of(api, patient, "half")
    assert held["verdict"] == "CLARIFY" and held["level"] is None
    assert [r["ruleId"] for r in held["firedRules"]][-1] == "H_UNFINISHED"
    assert api.get("/intakes/half/report", headers=patient).json()["status"] == "INCOMPLETE"
    report = api.get("/intakes/half/doctor-report", headers=doctor).json()
    assert (report["downstream"], report["differential"], report["narrowing"]) == ("blocked_by_gate", [], None)
    rows = api.get("/intakes", headers=doctor).json()["intakes"]
    assert next(r for r in rows if r["intakeId"] == "half")["lastGateVerdict"] == "CLARIFY"
    assert "SAFE" not in audit_verdicts(api, doctor, "half")  # the log records the held result, never a SAFE nobody was told

    for reply in (api.post("/intakes/half/send", headers=patient),
                  api.post("/intakes/half/assignment", headers=patient, json={"doctorId": "doctor-1"}),
                  api.post("/intakes/half/assignment", headers=patient, json={"doctorId": None})):
        assert reply.status_code == 409 and code(reply) == "NOT_FINISHED", reply.text
    assert api.get("/intakes/half/send", headers=patient).json()["state"] == "not_sent"
    assert api.get("/intakes/half/assignment", headers=patient).json()["choice"] is None

    done = finalize(api, patient, "half", answers)
    assert done.status_code == 200, done.text
    assert (done.json()["completion"], done.json()["gate"]["verdict"]) == ("complete", "SAFE")
    assert completion(api, patient, "half") == "complete" and gate_of(api, patient, "half")["verdict"] == "SAFE"
    assert api.post("/intakes/half/send", headers=patient).json()["state"] == "sent"


@pytest.mark.parametrize("region", ALL)
def test_a_red_flag_is_returned_and_escalated_at_once_while_unfinished(api, patient, doctor, region):
    answers = danger_case(region)["answers"]
    ack = begun(api, patient, "urgent", answers, region)
    assert ack["gate"]["verdict"] == "RED_FLAG" and completion(api, patient, "urgent") == "in_progress"
    view = api.get("/doctor/threads/urgent", headers=doctor).json()
    assert view["thread"]["status"] == "escalated" and view["messages"][-1]["text"] == referral_for(region)
    # connecting to a doctor is part of the red-flag screen: it is not refused for being unfinished
    assert api.post("/intakes/urgent/assignment", headers=patient, json={"doctorId": "doctor-1"}).json()["state"] == "escalated"
    done = finalize(api, patient, "urgent", answers).json()
    assert (done["completion"], done["gate"]["verdict"]) == ("complete", "RED_FLAG")


def test_finishing_with_not_sure_on_a_danger_question_is_not_safe(api, patient):
    answers = safe_answers("shoulder")
    first = next(a for a in answers if a["type"] == "yesno")
    answers = [*[a for a in answers if a["questionId"] != first["questionId"]], {**first, "value": None, "state": "unknown"}]
    begun(api, patient, "unsure", answers)
    done = finalize(api, patient, "unsure", answers).json()
    assert done["completion"] == "complete" and done["gate"]["verdict"] != "SAFE"


def test_finishing_without_every_required_answer_is_not_safe(api, patient):
    answers = safe_answers("shoulder")[:1]
    begun(api, patient, "short", answers)
    assert finalize(api, patient, "short", answers).json()["gate"]["verdict"] == "CLARIFY"


# ---------------------------------------------------------------- finalize accepts only the same data


@pytest.mark.parametrize("change", [
    lambda a: a[:-1],                                                     # the phone has one the server does not (reversed)
    lambda a: [*a, {"questionId": "not-sent", "value": False, "state": "answered"}],
    lambda a: [{**a[0], "value": "something else"}, *a[1:]],              # a later change still on the phone
    lambda a: [{**a[0], "state": "unknown"}, *a[1:]],
    lambda a: [],
])
def test_finalize_is_refused_when_the_server_holds_something_else(api, patient, change):
    answers = safe_answers("shoulder")
    begun(api, patient, "diff", answers)
    reply = finalize(api, patient, "diff", change(listed(answers)))
    assert reply.status_code == 409 and code(reply) == "UPLOAD_INCOMPLETE", reply.text
    assert completion(api, patient, "diff") == "in_progress" and gate_of(api, patient, "diff")["verdict"] == "CLARIFY"


def test_true_is_not_taken_for_one(api, patient):
    answers = safe_answers("shoulder")
    begun(api, patient, "typed-values", answers)
    swapped = [{**a, "value": int(a["value"])} if isinstance(a["value"], bool) else a for a in listed(answers)]
    assert swapped != [] and code(finalize(api, patient, "typed-values", swapped)) == "UPLOAD_INCOMPLETE"


def test_only_the_latest_answer_of_each_question_counts(api, patient):
    answers = safe_answers("shoulder")
    first = answers[0]
    begun(api, patient, "changed", [{**first, "value": None, "state": "unknown"}, *answers])
    assert finalize(api, patient, "changed", answers).json()["gate"]["verdict"] == "SAFE"


def test_the_last_context_snapshot_must_be_on_the_server(api, patient):
    answers = safe_answers("shoulder")
    begun(api, patient, "ctx", answers)
    body = {"idempotencyKey": str(uuid.uuid4()), "intakeId": "ctx", "contentVersion": BANKS["shoulder"].content_version,
            "context": {"regionId": "shoulder_right", "appAnswers": [], "movements": []}}
    assert code(finalize(api, patient, "ctx", answers, body["idempotencyKey"])) == "UPLOAD_INCOMPLETE"  # not sent yet
    assert post(api, patient, body, "/sync/context").json()["gate"]["verdict"] == "CLARIFY"
    assert code(finalize(api, patient, "ctx", answers, None)) == "UPLOAD_INCOMPLETE"
    assert finalize(api, patient, "ctx", answers, body["idempotencyKey"]).json()["completion"] == "complete"


@pytest.mark.parametrize("body", [
    {}, {"answers": []}, {"contextKey": None}, {"answers": "all", "contextKey": None},
    {"answers": [{"questionId": "q"}], "contextKey": None},
    {"answers": [{"questionId": "q", "value": 1, "state": "answered", "rawText": "typed words"}], "contextKey": None},
    {"answers": [{"questionId": "q", "value": 1, "state": "answered"}] * 2, "contextKey": None},
    {"answers": [], "contextKey": 5}, {"answers": [], "contextKey": None, "extra": True},
])
def test_a_malformed_finalize_is_refused_without_echoing_it(api, patient, body):
    start(api, patient, "bad")
    reply = api.post("/intakes/bad/finalize", headers=patient, json=body)
    assert reply.status_code == 422 and code(reply) == "FINALIZE_MALFORMED"
    assert "typed words" not in reply.text


def test_finalizing_twice_is_safe_and_keeps_the_first_time(api, patient):
    answers = safe_answers("shoulder")
    begun(api, patient, "twice", answers)
    first = finalize(api, patient, "twice", answers).json()
    again = finalize(api, patient, "twice", answers).json()
    assert again["completedAt"] == first["completedAt"] and again["gate"] == first["gate"]
    assert start(api, patient, "twice").json()["completion"] == "complete"  # a late retry of start reopens nothing
    assert gate_of(api, patient, "twice")["verdict"] == "SAFE"


def test_a_danger_answer_after_finishing_still_escalates(api, patient, doctor):
    answers = safe_answers("shoulder")
    begun(api, patient, "later", answers)
    finalize(api, patient, "later", answers)
    assert sync_all(api, patient, "later", danger_case("shoulder")["answers"], "shoulder")["gate"]["verdict"] == "RED_FLAG"
    assert api.get("/doctor/threads/later", headers=doctor).json()["thread"]["status"] == "escalated"


# ---------------------------------------------------------------- start


def test_start_is_safe_to_repeat_and_creates_the_chosen_region(api, patient):
    first = start(api, patient, "knee-1", "knee").json()
    assert (first["completion"], first["completedAt"]) == ("in_progress", None)
    assert start(api, patient, "knee-1", "knee").json() == first
    refused = start(api, patient, "knee-1", "ankle")
    assert refused.status_code == 409 and code(refused) == "REGION_MISMATCH"


@pytest.mark.parametrize("body, status, error_code", [
    ({"contentVersion": "x"}, 422, "START_MALFORMED"),  # the region is never assumed
    ({"region": "shoulder"}, 422, "START_MALFORMED"),
    ({"region": "shoulder", "contentVersion": "x", "extra": 1}, 422, "START_MALFORMED"),
    ({"region": "elbow-bone", "contentVersion": "x"}, 422, "REGION_UNSUPPORTED"),
    ({"region": "shoulder", "contentVersion": "old"}, 409, "CONTENT_VERSION_MISMATCH"),
])
def test_a_bad_start_creates_nothing(api, patient, body, status, error_code):
    reply = api.post("/intakes/nothing/start", headers=patient, json=body)
    assert reply.status_code == status and code(reply) == error_code
    assert api.get("/intakes", headers=patient).json()["total"] == 0


def test_only_the_owner_starts_and_finalizes(api, patient, doctor):
    stranger = login(api, "patient-2", "patient")
    start(api, patient, "mine")
    assert code(start(api, stranger, "mine")) == "NOT_YOUR_INTAKE"
    assert finalize(api, stranger, "mine", []).status_code == 403
    assert api.get("/intakes/mine/completion", headers=stranger).status_code == 403
    assert code(start(api, doctor, "mine")) == "PATIENT_ONLY"
    assert finalize(api, doctor, "mine", []).status_code == 403
    assert completion(api, doctor, "mine") == "in_progress"


# ---------------------------------------------------------------- an assessment that was not started behaves as before


@pytest.mark.parametrize("region", ALL)
def test_an_upload_without_start_behaves_as_before(api, patient, region):
    answers = safe_answers(region)
    assert sync_all(api, patient, "plain", answers, region)["gate"]["verdict"] == "SAFE"
    assert completion(api, patient, "plain") == "not_recorded"
    assert code(start(api, patient, "plain", region)) == "ALREADY_UPLOADED"
    reply = finalize(api, patient, "plain", answers)
    assert reply.status_code == 409 and code(reply) == "NOT_STARTED"
    assert api.post("/intakes/plain/send", headers=patient).json()["state"] == "sent"


# ---------------------------------------------------------------- chat, check-in and typed answers on an unfinished one


def test_chat_on_an_unfinished_assessment_runs_no_agent_and_no_model(api, patient, doctor, monkeypatch):
    def never(*args, **kwargs):
        raise AssertionError("no agent and no model on an unfinished assessment")

    monkeypatch.setattr(chat, "build_agent", never)
    monkeypatch.setattr(chat, "run_turn", never)
    begun(api, patient, "talk", safe_answers("shoulder"))
    reply = api.post("/intakes/talk/chat", headers=patient, json={"text": "hello"}).json()
    assert reply["reply"] == {"text": "Please finish the safety questions before continuing.", "kind": "message"}
    assert (reply["gate"]["verdict"], reply["next"], reply["threadStatus"]) == ("CLARIFY", None, "open")
    assert "SAFE" not in audit_verdicts(api, doctor, "talk")


def test_a_danger_phrase_in_that_chat_still_opens_its_question(api, patient):
    begun(api, patient, "numb", safe_answers("shoulder"))
    reply = api.post("/intakes/numb/chat", headers=patient, json={"text": "my arm has gone numb"}).json()
    assert reply["detected"] and reply["gate"]["verdict"] != "SAFE"
    assert reply["escalated"] or reply["next"]["action"] == "ask_question", reply


def test_a_red_flag_met_in_that_chat_escalates(api, patient, doctor):
    answers = danger_case("shoulder")["answers"]
    start(api, patient, "chat-red")
    sync_all(api, patient, "chat-red", answers, "shoulder")
    reply = api.post("/intakes/chat-red/chat", headers=patient, json={"text": "hello"}).json()
    assert reply["escalated"] is True and reply["gate"]["verdict"] == "RED_FLAG"


def test_a_check_in_on_an_unfinished_assessment_is_not_safe(api, patient, doctor):
    begun(api, patient, "check", safe_answers("shoulder"))
    reply = api.post("/intakes/check/check-in", headers=patient, json={"checkInId": "c1", "status": "better", "answers": []})
    assert reply.status_code == 200, reply.text
    assert reply.json()["gate"]["verdict"] == "CLARIFY" and "SAFE" not in audit_verdicts(api, doctor, "check")


def test_a_confirmed_typed_answer_does_not_clear_an_unfinished_assessment(api, patient, doctor):
    answers = safe_answers("shoulder")
    begun(api, patient, "typed", answers)
    question = next(a["questionId"] for a in answers if a["type"] == "yesno")
    match = api.post("/answers/match", headers=patient,
                     json={"intake_id": "typed", "question_id": question, "text": "no not at all", "lang": "en"}).json()
    done = api.post(f"/answers/match/{match['match_id']}/confirm", headers=patient,
                    json={"confirmed": True, "final_option_id": "no"})
    assert done.status_code == 200, done.text
    assert done.json()["gate"]["verdict"] == "CLARIFY" and "SAFE" not in audit_verdicts(api, doctor, "typed")


def test_unfinished_intake_expires_after_30_days_and_cannot_be_finalized(api, patient, doctor):
    answers = danger_case("shoulder")["answers"]
    begun(api, patient, "expired-red", answers)
    # The escalated case is immediately visible on the shared doctor thread list while unassigned.
    queue = api.get("/doctor/threads?status=escalated", headers=doctor).json()
    assert any(row["intakeId"] == "expired-red" for row in queue["threads"])

    with api.app.state.engine.begin() as c:
        c.execute(db.intake_progress.update().where(db.intake_progress.c.intake_id == "expired-red")
                  .values(started_at=datetime.now(UTC) - timedelta(days=31)))

    assert completion(api, patient, "expired-red") == "expired"
    queue = api.get("/doctor/threads?status=escalated", headers=doctor).json()
    assert all(row["intakeId"] != "expired-red" for row in queue["threads"])
    assert api.get("/doctor/threads/expired-red", headers=doctor).status_code == 410
    reply = finalize(api, patient, "expired-red", answers)
    assert reply.status_code == 410 and code(reply) == "INTAKE_EXPIRED"
