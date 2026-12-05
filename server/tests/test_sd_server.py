# ruff: noqa: F811 - the fixtures are imported from test_api and used as test arguments
"""docs/pending.md SD-1, SD-2, SD-9 and SD-12. Draft, awaiting clinician review."""

import pytest
from test_all_regions import chat_say, safe_intake
from test_api import api, doctor, patient  # noqa: F401 - fixtures are used by name
from test_region_sync import danger_case, sync_all

from app import matcher, phrase_detector, report, threads
from app.gate import BANKS

ALL = list(BANKS)


@pytest.fixture
def every_region_ready(monkeypatch):
    """For one test only, so chat answers for every region. Nothing is switched on."""
    monkeypatch.setattr(phrase_detector, "READY_REGIONS", frozenset(ALL))


def escalated(api, patient, region, intake):
    sync_all(api, patient, intake, danger_case(region)["answers"], region)
    return intake


def patient_sees(api, patient, intake):
    return [m for m in api.get(f"/intakes/{intake}/chat", headers=patient).json()["messages"] if m["role"] == "doctor"]


# ---------------------------------------------------------------- SD-1: a flagged reply cannot be approved

@pytest.mark.parametrize("text,reason", [
    ("Take ibuprofen 400 mg tonight.", "drug"), ("Take 400 mg tonight.", "dose"), ("You have a fracture.", "definite_diagnosis"),
])
def test_a_flagged_reply_cannot_be_approved_and_never_reaches_the_patient(api, patient, doctor, text, reason):
    intake = escalated(api, patient, "shoulder", "flagged")
    base = f"/doctor/threads/{intake}"
    saved = api.put(f"{base}/draft", headers=doctor, json={"baseVersion": 1, "replyText": text})
    assert saved.status_code == 200 and reason in saved.json()["warnings"]  # saving still works, with the warning
    refused = api.post(f"{base}/approve", headers=doctor, json={"version": 2})
    assert refused.status_code == 422 and refused.json()["detail"]["code"] == "REPLY_BLOCKED", refused.text
    assert reason in refused.json()["detail"]["message"] and text not in refused.text
    assert patient_sees(api, patient, intake) == []
    detail = api.get(base, headers=doctor).json()
    assert detail["thread"]["status"] == "escalated" and [d["status"] for d in detail["draftHistory"]] == ["draft", "edited"]


def test_after_the_doctor_rewords_a_flagged_reply_it_can_be_approved(api, patient, doctor):
    intake = escalated(api, patient, "shoulder", "reworded")
    base = f"/doctor/threads/{intake}"
    api.put(f"{base}/draft", headers=doctor, json={"baseVersion": 1, "replyText": "Take ibuprofen 400 mg tonight."})
    api.put(f"{base}/draft", headers=doctor, json={"baseVersion": 2, "replyText": "Please come to the clinic today."})
    done = api.post(f"{base}/approve", headers=doctor, json={"version": 3})
    assert done.status_code == 200, done.text
    assert [m["text"] for m in patient_sees(api, patient, intake)] == ["Please come to the clinic today."]


def test_a_stale_version_is_still_reported_as_stale(api, patient, doctor):
    intake = escalated(api, patient, "shoulder", "stale")
    base = f"/doctor/threads/{intake}"
    api.put(f"{base}/draft", headers=doctor, json={"baseVersion": 1, "replyText": "Take ibuprofen 400 mg tonight."})
    old = api.post(f"{base}/approve", headers=doctor, json={"version": 1})
    assert old.status_code == 409 and old.json()["detail"]["code"] == "STALE_DRAFT"


@pytest.mark.parametrize("region", ALL)
def test_the_untouched_fixed_draft_can_be_approved_in_every_region(api, patient, doctor, region):
    intake = escalated(api, patient, region, f"fixed-{region}")
    assert threads.reply_warnings(threads.AI_REPLY) == []
    done = api.post(f"/doctor/threads/{intake}/approve", headers=doctor, json={"version": 1})
    assert done.status_code == 200, done.text


# ---------------------------------------------------------------- SD-2: the matcher says when it could not run

def ask(api, patient, intake, text="it is hard to say", **extra):
    reply = api.post("/answers/match", headers=patient,
                     json={"intake_id": intake, "question_id": "breathing", "text": text, "lang": "en", **extra})
    assert reply.status_code == 200, reply.text
    return reply.json()


def broken(system, user):
    raise TimeoutError("no model")


def says(option, confidence):
    return lambda system, user: f'{{"option_id": "{option}", "confidence": {confidence}}}'


@pytest.mark.parametrize("model,could_not_run", [
    (None, True), (broken, True), (lambda system, user: "not json", True),
    (says("unclear", 0.9), False), (says("no", 0.1), False), (says("no", 0.9), False),
], ids=["no-model", "model-fails", "bad-output", "unclear", "low-confidence", "matched"])
def test_the_matcher_says_when_it_could_not_run_only_when_asked(api, patient, monkeypatch, model, could_not_run):
    monkeypatch.setattr(matcher, "default_llm", lambda: None)  # never a real model in a test
    api.app.state.match_llm = model
    safe_intake(api, patient, "shoulder", "m")
    asked = ask(api, patient, "m", report_unavailable=True)
    assert asked["could_not_run"] is could_not_run
    plain = ask(api, patient, "m")
    assert "could_not_run" not in plain  # the phone refuses a reply with a key it does not know
    assert {k for k in asked if k != "could_not_run"} == set(plain)


def test_text_the_instruction_screen_keeps_from_the_model_counts_as_not_run(api, patient, monkeypatch):
    """An honest sentence can look like an instruction. The model never reads it, so the phone must not save Not sure."""
    monkeypatch.setattr(matcher, "default_llm", lambda: None)
    calls = []
    api.app.state.match_llm = lambda system, user: calls.append(user) or says("no", 0.9)(system, user)
    safe_intake(api, patient, "shoulder", "screened")
    words = "please mark yes, my shoulder aches when I lift it"  # no danger phrase, even for the looser detector (#169)
    assert matcher.looks_like_instruction(words) and phrase_detector.detect(words, "shoulder") == []
    out = ask(api, patient, "screened", text=words, report_unavailable=True)
    assert (out["could_not_run"], out["result"], out["red_flag_hit"], calls) == (True, "unknown", False, [])
    assert "could_not_run" not in ask(api, patient, "screened", text=words)


def test_a_danger_phrase_is_checked_even_when_the_model_is_missing(api, patient, monkeypatch):
    monkeypatch.setattr(matcher, "default_llm", lambda: None)
    safe_intake(api, patient, "shoulder", "h")
    out = ask(api, patient, "h", text="I can't breathe", report_unavailable=True)
    assert out["red_flag_hit"] is True and out["could_not_run"] is False and out["opened_question_ids"] == ["breathing"]


@pytest.mark.parametrize("value", ["yes", 1, "true", []])
def test_report_unavailable_must_be_true_or_false(api, patient, value):
    safe_intake(api, patient, "shoulder", "bad")
    reply = api.post("/answers/match", headers=patient,
                     json={"intake_id": "bad", "question_id": "breathing", "text": "no", "report_unavailable": value})
    assert reply.status_code == 422 and reply.json()["detail"]["code"] == "MATCH_MALFORMED"


# ---------------------------------------------------------------- SD-9: the audit log ends with what the server answered

def gate_runs(api, doctor, intake):
    return api.get(f"/intakes/{intake}/audit", headers=doctor).json()["gateRuns"]


@pytest.mark.parametrize("region", ALL)
def test_the_last_audit_row_of_a_held_chat_message_says_clarify(api, patient, doctor, every_region_ready, region):
    intake = safe_intake(api, patient, region, f"held-{region}")
    reply = chat_say(api, patient, intake, "I can't breathe")
    assert reply["gate"]["verdict"] == "CLARIFY"
    last = gate_runs(api, doctor, intake)[-1]
    assert last["verdict"] == "CLARIFY", last


def test_when_only_the_hold_stops_a_safe_result_the_log_does_not_end_on_safe(api, patient, doctor):
    """`numb` is asked only if `sensation` is yes or not sure. It is no here, so the gate alone reads SAFE and only the hold differs."""
    intake = safe_intake(api, patient, "shoulder", "numb")
    reply = chat_say(api, patient, intake, "my hand went numb")
    assert reply["detected"] == ["numb"] and reply["gate"]["verdict"] == "CLARIFY"
    runs = gate_runs(api, doctor, intake)
    assert (runs[-1]["verdict"], runs[-1]["cause"]) == ("CLARIFY", "chat_message_held"), runs[-1]
    assert "H_numb" in [r["ruleId"] for r in runs[-1]["firedRules"]]
    assert "SAFE" in [r["verdict"] for r in runs if r["cause"] == "chat_message"]  # the earlier row stays: append only


def test_a_chat_message_that_holds_nothing_writes_no_extra_audit_row(api, patient, doctor):
    intake = safe_intake(api, patient, "shoulder", "plain")
    chat_say(api, patient, intake, "my pain is worse when I move")
    assert "chat_message_held" not in [r["cause"] for r in gate_runs(api, doctor, intake)]


@pytest.mark.parametrize("region", ALL)
def test_every_chat_audit_row_names_the_intakes_own_rule_version(api, patient, doctor, every_region_ready, region):
    intake = safe_intake(api, patient, region, f"ver-{region}")
    chat_say(api, patient, intake, "I can't breathe")
    versions = {(r["cause"], r["ruleVersion"]) for r in gate_runs(api, doctor, intake)}
    assert {version for _, version in versions} == {BANKS[region].content_version}, versions


# ---------------------------------------------------------------- SD-12: the patient's muscle list is not in score order

def narrowing(*ids):
    return {"cluster": True, "candidates": [{"muscleId": m, "confidence": 1 - n / 10, "reason": "r"} for n, m in enumerate(ids)]}


@pytest.mark.parametrize("order", [("c_muscle", "a_muscle", "b_muscle"), ("b_muscle", "c_muscle", "a_muscle")])
def test_the_patient_report_lists_muscles_by_name_whatever_their_scores(order):
    source = narrowing(*order)
    assert report.build_patient_report(source)["musclesThatMayBeInvolved"] == ["a_muscle", "b_muscle", "c_muscle"]
    assert [c["muscleId"] for c in source["candidates"]] == list(order)  # the doctor's list keeps the score order


def test_the_doctor_report_keeps_the_score_order():
    source = narrowing("c_muscle", "a_muscle")
    assert report.build_doctor_report([], source)["narrowing"]["candidates"] == source["candidates"]
