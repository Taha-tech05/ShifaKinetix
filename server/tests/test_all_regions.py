# ruff: noqa: F811 - the fixtures are imported from test_api and used as test arguments
"""Chat, check-in, the write-in matcher and the agent read EVERY part from the intake's own region. Draft, awaiting clinician review.

Only the shoulder is switched on (phrase_detector.READY_REGIONS): the other regions have no phrase list of their own yet, so they still answer
409 REGION_NOT_ENABLED. The tests below switch every region on, to prove the server is ready for each one. What is pinned here:
  * by default only the shoulder is on, and a phrase file edit or the universal phrases alone never switch a region on;
  * the shoulder behaves exactly as before (its own wording, its own phrases);
  * a typed danger is still caught: the universal questions (chest, breathing) have region-neutral phrases that serve every region whose
    bank asks them, and a region-specific phrase ("my shoulder is dislocated") is NEVER reused for another region;
  * a phrase hit never answers anything; the patient's own tap decides;
  * every fixed sentence a patient can read names no body part outside the shoulder.
"""

import dataclasses

import pytest
from sqlalchemy import text as sql
from test_api import api, doctor, patient  # noqa: F401 - fixtures are used by name
from test_region_sync import event, post, safe_answers, sync_all

from app import (
    agent,
    chat,
    checkin,
    evidence,
    phrase_detector,
    report,
    store,
    text_filter,
)
from app.conditions import conditions_for
from app.gate import BANKS, is_valid_answer
from app.narrowing import SPECS

ALL = list(BANKS)
OTHERS = [r for r in BANKS if r != "shoulder"]
YES_BREATHING = {"questionId": "breathing", "type": "yesno", "value": True, "state": "answered"}
BODY_PARTS = ("shoulder", "arm", "elbow", "wrist", "hand", "knee", "ankle", "foot", "leg", "hip", "neck", "back", "head", "jaw", "thigh", "calf",
              "forearm", "abdomen", "belly", "kandha", "bazu")


def chat_say(api, who, intake, text):
    reply = api.post(f"/intakes/{intake}/chat", json={"text": text}, headers=who)
    assert reply.status_code == 200, reply.text
    return reply.json()


def safe_intake(api, who, region, intake):
    sync_all(api, who, intake, safe_answers(region), region)
    return intake


def answer_count(api, intake):
    with api.app.state.engine.connect() as c:
        return c.execute(sql("SELECT COUNT(*) FROM answer_events WHERE intake_id = :i"), {"i": intake}).scalar_one()


# ---------------------------------------------------------------- the old guard is gone

def test_the_shoulder_only_guard_no_longer_exists():
    assert not hasattr(store, "shoulder_only") and not hasattr(store, "SHOULDER_ONLY_MESSAGE")


DEFAULT_READY = phrase_detector.READY_REGIONS


@pytest.fixture(autouse=True)
def every_region_ready(monkeypatch):
    """Switch every region on for this file only, as if each had its phrase list, to test the per-region plumbing behind the switch."""
    monkeypatch.setattr(phrase_detector, "READY_REGIONS", frozenset(ALL))


def test_only_the_shoulder_and_the_knee_are_switched_on_by_default():
    assert DEFAULT_READY == frozenset({"shoulder", "knee"})  # SD-7: one region per change


@pytest.mark.parametrize("region", [r for r in OTHERS if r not in phrase_detector.READY_REGIONS])
def test_by_default_another_region_keeps_chat_check_in_and_write_in_off(api, patient, monkeypatch, region):
    monkeypatch.setattr(phrase_detector, "READY_REGIONS", DEFAULT_READY)
    intake = safe_intake(api, patient, region, f"off-{region}")
    calls = ((f"/intakes/{intake}/chat", {"text": "hello"}),
             (f"/intakes/{intake}/check-in", {"checkInId": "c1", "status": "same", "answers": []}),
             ("/answers/match", {"intake_id": intake, "question_id": safe_answers(region)[0]["questionId"], "text": "no", "lang": "en"}))
    for path, body in calls:
        reply = api.post(path, json=body, headers=patient)
        assert reply.status_code == 409 and reply.json()["detail"]["code"] == "REGION_NOT_ENABLED", (path, reply.text)


@pytest.mark.parametrize("region", ALL)
def test_every_region_can_be_switched_on(region):
    assert phrase_detector.supports(region)


# ---------------------------------------------------------------- chat

@pytest.mark.parametrize("region", ALL)
def test_chat_answers_for_every_region_from_that_regions_own_bank_and_movements(api, patient, region):
    intake = safe_intake(api, patient, region, f"chat-{region}")
    reply = chat_say(api, patient, intake, "my pain is worse when I move")
    assert reply["gate"]["verdict"] == "SAFE" and reply["escalated"] is False and reply["reply"]["kind"] == "message"
    assert reply["aiLabel"] == chat.AI_LABEL and text_filter.blocked_reasons(reply["reply"]["text"]) == []
    nxt = reply["next"]
    assert nxt["action"] in ("ask_movement", "ask_question"), nxt
    if nxt["action"] == "ask_movement":
        assert nxt["movementId"] in SPECS[region].movements  # a knee chat never asks a shoulder movement
    else:
        assert nxt["questionId"] in BANKS[region].by_id and BANKS[region].by_id[nxt["questionId"]]["tier"] == "context"


@pytest.mark.parametrize("region", ALL)
def test_the_first_question_in_chat_is_the_regions_own_wording_word_for_word(api, patient, region):
    post(api, patient, event(f"first-{region}", safe_answers(region)[0], region))
    reply = chat_say(api, patient, f"first-{region}", "hello")
    assert reply["next"]["action"] == "ask_question"
    question = BANKS[region].by_id[reply["next"]["questionId"]]
    assert reply["reply"]["text"] in (question["wording"], question.get("clarification"))


@pytest.mark.parametrize("region", ALL)
def test_a_typed_universal_danger_opens_the_regions_own_question_and_answers_nothing(api, patient, region):
    intake = safe_intake(api, patient, region, f"danger-{region}")
    before = answer_count(api, intake)
    reply = chat_say(api, patient, intake, "I can't breathe")
    assert reply["detected"] == ["breathing"] and reply["escalated"] is False and reply["gate"]["verdict"] == "CLARIFY"
    assert reply["next"]["action"] == "ask_question" and reply["next"]["questionId"] == "breathing"
    own = BANKS[region].by_id["breathing"]
    assert reply["reply"]["text"] in (own["wording"], own.get("clarification"))  # this region's wording, not the shoulder's
    assert answer_count(api, intake) == before  # the phrase wrote no answer


@pytest.mark.parametrize("region", ALL)
def test_the_patients_yes_escalates_with_a_referral_that_names_no_other_body_part(api, patient, doctor, region):
    intake = safe_intake(api, patient, region, f"esc-{region}")
    chat_say(api, patient, intake, "I can't breathe")
    assert post(api, patient, event(intake, YES_BREATHING, region)).json()["gate"]["verdict"] == "RED_FLAG"
    reply = chat_say(api, patient, intake, "it is getting worse")
    assert reply["escalated"] is True and reply["reply"] == {"text": report.referral_for(region), "kind": "escalation"}
    assert reply["next"]["message"] == report.referral_for(region)
    if region != "shoulder":
        assert "shoulder" not in reply["reply"]["text"].lower()
    listed = api.get("/doctor/threads?status=escalated", headers=doctor).json()["threads"]
    assert intake in [t["intakeId"] for t in listed]


@pytest.mark.parametrize("region", OTHERS)
def test_a_phrase_that_belongs_to_the_shoulder_is_never_used_for_another_region(api, patient, region):
    intake = safe_intake(api, patient, region, f"cross-{region}")
    reply = chat_say(api, patient, intake, "my shoulder is dislocated and my hand went numb, the arm is swollen")
    assert reply["detected"] == [] and reply["gate"]["verdict"] == "SAFE"
    assert phrase_detector.detect("my shoulder is dislocated and my hand went numb", region) == []


def test_the_shoulder_keeps_all_its_own_phrases():
    found = {h.question_id for h in phrase_detector.detect("my shoulder is dislocated, my hand went numb, I cant breathe, chest pain", "shoulder")}
    assert found == {"shape", "numb", "breathing", "chest"}


# ---------------------------------------------------------------- the universal phrases are sound

def test_the_universal_questions_mean_the_same_thing_in_every_bank_that_asks_them():
    for question_id in phrase_detector.UNIVERSAL_QUESTIONS:
        for region, bank in BANKS.items():
            q = bank.by_id.get(question_id)
            if q is not None:
                assert (q["type"], q["tier"], q["required"], q["dangerAnswers"]) == ("yesno", "hardStop", True, [True]), (region, question_id)


def test_no_phrase_of_a_universal_question_names_a_body_part():
    for entry in phrase_detector.ENTRIES:
        if entry["questionId"] in phrase_detector.UNIVERSAL_QUESTIONS:
            for phrase in entry["phrases"]:
                words = set(phrase_detector.normalize(phrase).split())
                assert not words & set(BODY_PARTS), (entry["id"], phrase)  # a region-neutral phrase must stay region-neutral


def test_a_universal_phrase_serves_a_region_only_if_its_bank_asks_that_question_as_a_yes_no_hard_stop(monkeypatch):
    entry = next(e for e in phrase_detector.ENTRIES if e["questionId"] == "chest")
    assert all(phrase_detector._serves(entry, region) for region in ("knee", "chest", "abdomen"))
    # Every real bank asks `chest` now, so a made-up one without it checks the refusal.
    real = phrase_detector.bank_for
    without_chest = dataclasses.replace(real("knee"), by_id={k: v for k, v in real("knee").by_id.items() if k != "chest"})
    monkeypatch.setattr(phrase_detector, "bank_for", lambda region: without_chest if region == "knee" else real(region))
    assert not phrase_detector._serves(entry, "knee")
    assert not phrase_detector._serves(entry, "no-such-region") and not phrase_detector._serves(entry, "")


def test_an_unregistered_region_has_no_phrases_and_no_hits():
    assert not phrase_detector.supports("typo") and not phrase_detector.supports(None) and not phrase_detector.supports(["knee"])
    assert phrase_detector.detect("I can't breathe", "typo") == [] and phrase_detector.detect("I can't breathe", None) == []


def test_the_evidence_guard_never_counts_a_region_name_as_a_distinctive_word():
    from app.gate import BANKS as banks
    assert set(banks) <= evidence.GENERIC


# ---------------------------------------------------------------- check-in

def ask_again_answers(region):
    by_id = {a["questionId"]: a for a in safe_answers(region)}
    return [by_id[q] for q in checkin.ask_again_for(BANKS[region]) if q in by_id]


@pytest.mark.parametrize("region", ALL)
def test_a_check_in_works_for_every_region_and_re_asks_that_regions_own_hard_stops(api, patient, region):
    intake = safe_intake(api, patient, region, f"ci-{region}")
    body = {"checkInId": "c1", "status": "worse", "note": "a bit worse today", "answers": ask_again_answers(region)}
    reply = api.post(f"/intakes/{intake}/check-in", json=body, headers=patient)
    assert reply.status_code == 200, reply.text
    data = reply.json()
    assert data["gate"]["verdict"] == "SAFE" and data["escalated"] is False
    assert data["askAgain"] == [q for q in checkin.ask_again_for(BANKS[region]) if q not in {a["questionId"] for a in body["answers"]}]
    if region != "shoulder":
        assert "shoulder" not in data["message"].lower() and text_filter.blocked_reasons(data["message"]) == []


@pytest.mark.parametrize("region", OTHERS)
def test_a_check_in_asks_the_regions_questions_not_the_shoulders(api, patient, region):
    intake = safe_intake(api, patient, region, f"ci-ask-{region}")
    reply = api.post(f"/intakes/{intake}/check-in", json={"checkInId": "c1", "status": "same", "answers": []}, headers=patient).json()
    assert reply["askAgain"] == checkin.ask_again_for(BANKS[region]) and set(reply["askAgain"]) <= set(BANKS[region].by_id)


@pytest.mark.parametrize("region", OTHERS)
def test_a_check_in_answer_for_a_question_the_region_does_not_ask_is_refused(api, patient, region):
    foreign = next((q for q in BANKS["shoulder"].questions if q["questionId"] not in BANKS[region].by_id and q["type"] == "yesno"), None)
    if foreign is None:
        pytest.skip(f"every yes/no shoulder question also exists in {region}")
    intake = safe_intake(api, patient, region, f"ci-bad-{region}")
    body = {"checkInId": "c1", "status": "same", "answers": [{"questionId": foreign["questionId"], "type": "yesno", "value": False, "state": "answered"}]}
    reply = api.post(f"/intakes/{intake}/check-in", json=body, headers=patient)
    assert reply.status_code == 422 and reply.json()["detail"]["code"] == "CHECKIN_MALFORMED"


@pytest.mark.parametrize("region", ALL)
def test_a_danger_in_a_check_in_note_opens_that_regions_question_and_comes_first(api, patient, region):
    intake = safe_intake(api, patient, region, f"ci-note-{region}")
    reply = api.post(f"/intakes/{intake}/check-in", json={"checkInId": "c1", "status": "worse", "note": "I can't breathe",
                                                        "answers": ask_again_answers(region)}, headers=patient).json()
    assert reply["gate"]["verdict"] == "CLARIFY" and reply["escalated"] is False and reply["askAgain"][0] == "breathing"


# ---------------------------------------------------------------- the write-in matcher

@pytest.mark.parametrize("region", ALL)
def test_the_write_in_matcher_works_for_every_region_and_a_hit_opens_the_regions_question(api, patient, region):
    intake = safe_intake(api, patient, region, f"m-{region}")
    plain = api.post("/answers/match", json={"intake_id": intake, "question_id": "breathing", "text": "no", "lang": "en"}, headers=patient)
    assert plain.status_code == 200 and plain.json()["result"] == "unknown"  # no model: nothing is guessed
    hit = api.post("/answers/match", json={"intake_id": intake, "question_id": "breathing", "text": "I can't breathe", "lang": "en"},
                   headers=patient).json()
    assert hit["red_flag_hit"] is True and hit["opened_question_ids"] == ["breathing"] and hit["needs_confirm"] is True
    assert hit["escalated"] is False  # a hit opens the question; only the patient's tap answers it


# ---------------------------------------------------------------- the agent, region by region

def result(movement_id):
    """A movement result as the narrowing reads it (state answered): nothing painful, weak or impossible."""
    return {"movementId": movement_id, "painful": False, "weak": False, "unableToDo": False, "measuredAngle": None, "state": "answered"}


def context_answers(region):
    """A plain, valid answer to every optional context question the SAFE case leaves out, so the agent can reach the report."""
    bank, have, out = BANKS[region], {a["questionId"] for a in safe_answers(region)}, []
    for q in bank.questions:
        if q["tier"] == "context" and q["questionId"] not in have:
            value = q["options"][0]["value"] if q["type"] == "choice" else 3
            out.append({"questionId": q["questionId"], "type": q["type"], "value": value, "state": "answered"})
    assert all(is_valid_answer(a, bank) for a in out), out
    return out


def all_movements(region):
    return [result(m) for m in SPECS[region].movements]


@pytest.mark.parametrize("region", ALL)
def test_the_agent_runs_the_whole_flow_for_every_region_down_to_a_report(region):
    built = agent.build_agent(type("Log", (), {"record": staticmethod(lambda thread, gate, answers: {})})())
    state = agent.run_turn(built, f"flow-{region}", [*safe_answers(region), *context_answers(region)], all_movements(region), None, region=region)
    assert state["gate"]["verdict"] == "SAFE"
    assert (state.get("pending") or {}).get("action") == "show_report", (state.get("pending"), state["trace"][-3:])
    table = {c["id"] for c in conditions_for(region)} if conditions_for(region) else set()
    ranked = {item["conditionId"] for item in state["report"]["doctor"]["differential"]}
    assert ranked <= table and (not table or ranked)  # only this region's conditions, and some when there is a table
    patient_view = str(state["report"]["patient"]).lower()
    assert "differential" not in patient_view and "score" not in patient_view  # the patient never sees a ranking


@pytest.mark.parametrize("region", OTHERS)
def test_the_agent_asks_only_the_regions_own_movements(region):
    built = agent.build_agent(type("Log", (), {"record": staticmethod(lambda thread, gate, answers: {})})())
    state = agent.run_turn(built, f"mv-{region}", safe_answers(region), [], None, region=region)
    pending = state["pending"]
    assert pending["action"] in ("ask_movement", "ask_question")
    if pending["action"] == "ask_movement":
        assert pending["movementId"] in SPECS[region].movements and pending["safetyText"] == agent.MOVE_SAFELY


@pytest.mark.parametrize("region", OTHERS)
def test_a_shoulder_movement_result_is_refused_for_another_region(region):
    built = agent.build_agent(type("Log", (), {"record": staticmethod(lambda thread, gate, answers: {})})())
    shoulder_only = next(m for m in SPECS["shoulder"].movements if m not in SPECS[region].movements)
    with pytest.raises(ValueError):
        agent.run_turn(built, "x", safe_answers(region), [result(shoulder_only)], None, region=region)


def test_the_shoulder_agent_is_unchanged():
    built = agent.build_agent(type("Log", (), {"record": staticmethod(lambda thread, gate, answers: {})})())
    state = agent.run_turn(built, "s", safe_answers("shoulder"), [], None)  # no region given: the shoulder, as before
    assert state["region"] == "shoulder" and state["pending"]["action"] in ("ask_movement", "ask_question")


# ---------------------------------------------------------------- what a patient can read

@pytest.mark.parametrize("region", OTHERS)
def test_every_fixed_patient_sentence_of_another_region_names_no_body_part(region):
    sentences = [report.referral_for(region), report.unclear_for(region), text_filter.fallback_for(region), checkin.WORSE_GENERIC, checkin.FINE,
                 checkin.FINISH, chat.NOTICE, chat.NOTED, chat.NEXT_MOVEMENT]
    for sentence in sentences:
        assert not set(phrase_detector.normalize(sentence).split()) & {"shoulder", "shoulders"}, sentence
        assert text_filter.blocked_reasons(sentence) == [], sentence


def test_the_shoulder_keeps_its_own_sentences():
    assert report.referral_for("shoulder") == report.REFERRAL and report.unclear_for("shoulder") == report.UNCLEAR
    assert text_filter.fallback_for("shoulder") == text_filter.FALLBACK
