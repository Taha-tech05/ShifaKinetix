# ruff: noqa: F811 - the fixtures are imported from test_api and used as test arguments
"""Readiness of the typed features outside the shoulder, with the DRAFT phrases loaded (docs/pending.md SA-6). Draft, awaiting clinician review.

NOTHING IS SWITCHED ON. The draft file and the extra ready regions are loaded for one test at a time. test_all_regions.py already
runs the flows with the region-neutral chest and breathing phrases; these tests run them with each region's OWN draft phrases, for
chat, the check-in note and the write-in matcher. They show what the server does with a phrase that matches. They do NOT show that
the phrases catch what patients really type (matching is word for word), and they do not replace the phrase checks (ZD-3).
"""

import json

import pytest
from test_all_regions import answer_count, chat_say, safe_intake
from test_api import api, doctor, patient  # noqa: F401 - fixtures are used by name
from test_chat_question_wording import KNOWN_BLOCKED
from test_region_sync import event, post, safe_answers

from app import chat, phrase_detector
from app.gate import BANKS, SHARED_DIR

DRAFT = json.loads((SHARED_DIR / "red_flag_phrases_draft_s10.json").read_text(encoding="utf-8"))["entries"]
# the entries of a region that is already switched on are in the live list, and go through the same flows as the drafts
POOL = [*DRAFT, *(e for e in phrase_detector.ENTRIES if e.get("region", "shoulder") != "shoulder")]
REGIONS = [r for r in BANKS if r != "shoulder"]


def first_per_question():
    """One entry for each (region, question), taking the three languages in turn so each one goes through the flows."""
    found: dict[tuple[str, str], list] = {}
    for entry in POOL:
        found.setdefault((entry["region"], entry["questionId"]), []).append(entry)
    return [entries[n % len(entries)] for n, (_, entries) in enumerate(sorted(found.items()))]


CASES = first_per_question()
IDS = [f"{e['region']}-{e['questionId']}-{e['lang']}" for e in CASES]

# The patient answers the opened question with the danger value and the result is still NOT a red flag. These are the existing gate
# rules (they also need something else, for example that the pain began with an injury), not something the typed path adds or
# removes. Listed so that nothing new can join unnoticed, and so Zaid and the doctor can look at each one.
STAYS_SAFE_AFTER_THE_DANGER_ANSWER = {
    ("ankle", "crack"), ("ankle", "malleolus_tender"), ("ankle", "midfoot_tender"), ("ankle", "numb"),
    ("hip", "numb_leg"),
    ("knee", "colour_injury"), ("knee", "fibula_tender"), ("knee", "numb_injury"), ("knee", "ottawa_age"), ("knee", "patella_tender"),
    ("neck", "age65"), ("neck", "cannot_turn"), ("neck", "dangerous_mechanism"), ("neck", "limb_tingling"),
}


@pytest.fixture(autouse=True)
def drafts_loaded_for_this_test_only(monkeypatch):
    monkeypatch.setattr(phrase_detector, "_PATTERNS", phrase_detector._compile([*phrase_detector.ENTRIES, *DRAFT]))
    monkeypatch.setattr(phrase_detector, "READY_REGIONS", frozenset(BANKS))
    phrase_detector._patterns_for.cache_clear()
    yield
    phrase_detector._patterns_for.cache_clear()


def own_texts(region, question_id):
    question = BANKS[region].by_id[question_id]
    return (question["wording"], question.get("clarification"))


def tap(api, who, intake, region, question_id, value):
    """The patient's own answer, sent the way the phone sends it."""
    answer = {"questionId": question_id, "type": BANKS[region].by_id[question_id]["type"], "value": value, "state": "answered"}
    reply = post(api, who, event(intake, answer, region))
    assert reply.status_code == 200 and reply.json()["answerValid"] is True, reply.text
    return reply.json()["gate"]


@pytest.mark.parametrize("entry", CASES, ids=IDS)
def test_chat_opens_the_regions_own_question_answers_nothing_and_the_patients_tap_decides(api, patient, entry):
    region, question_id = entry["region"], entry["questionId"]
    intake = safe_intake(api, patient, region, "r")
    before = answer_count(api, intake)
    reply = chat_say(api, patient, intake, entry["phrases"][0])
    assert question_id in reply["detected"], reply
    assert reply["escalated"] is False and reply["gate"]["verdict"] == "CLARIFY"  # a phrase alone never decides, and is never safe
    assert answer_count(api, intake) == before
    asked = reply["next"]["questionId"]
    assert reply["next"]["action"] == "ask_question" and asked in reply["detected"]
    assert reply["reply"]["text"] in own_texts(region, asked)
    verdict = tap(api, patient, intake, region, question_id, entry["value"])["verdict"]
    if (region, question_id) not in STAYS_SAFE_AFTER_THE_DANGER_ANSWER:
        assert verdict == "RED_FLAG", verdict


@pytest.mark.parametrize("entry", CASES, ids=IDS)
def test_a_check_in_note_puts_the_opened_question_first(api, patient, entry):
    region = entry["region"]
    intake = safe_intake(api, patient, region, "r")
    before = answer_count(api, intake)
    reply = api.post(f"/intakes/{intake}/check-in", headers=patient,
                     json={"checkInId": "c1", "status": "same", "note": entry["phrases"][0], "answers": []})
    assert reply.status_code == 200, reply.text
    data = reply.json()
    assert data["gate"]["verdict"] == "CLARIFY" and data["escalated"] is False
    assert entry["questionId"] in data["askAgain"] and data["askAgain"][0] in BANKS[region].by_id
    assert answer_count(api, intake) == before


@pytest.mark.parametrize("entry", CASES, ids=IDS)
def test_the_matcher_names_the_opened_question_and_answers_nothing(api, patient, entry):
    region = entry["region"]
    intake = safe_intake(api, patient, region, "r")
    before = answer_count(api, intake)
    reply = api.post("/answers/match", headers=patient, json={
        "intake_id": intake, "question_id": entry["questionId"], "text": entry["phrases"][0], "lang": entry["lang"]})
    if entry["lang"] not in phrase_detector.READY_LANGUAGES:  # since #169 the matcher refuses a language not yet reviewed
        assert reply.status_code == 409 and reply.json()["detail"]["code"] == "LANGUAGE_NOT_ENABLED", reply.text
        assert answer_count(api, intake) == before
        return
    assert reply.status_code == 200, reply.text
    data = reply.json()
    assert data["red_flag_hit"] is True and entry["questionId"] in data["opened_question_ids"]
    assert data["needs_confirm"] is True and data["escalated"] is False
    assert answer_count(api, intake) == before


def two_questions(region):
    """Two yes/no draft entries of one region whose phrases together open both of their questions."""
    entries = [e for e in POOL if e["region"] == region and e["lang"] == "en"
               and BANKS[region].by_id[e["questionId"]]["type"] == "yesno"]
    first = entries[0]
    second = next(e for e in entries if e["questionId"] != first["questionId"])
    return first, second


@pytest.mark.parametrize("region", REGIONS)
def test_after_one_of_two_opened_questions_is_answered_the_server_still_asks_the_other(api, patient, region):
    intake = safe_intake(api, patient, region, "r")
    first, second = two_questions(region)
    reply = chat_say(api, patient, intake, f"{first['phrases'][0]} and {second['phrases'][0]}")
    opened = set(reply["detected"])
    assert {first["questionId"], second["questionId"]} <= opened
    asked = reply["next"]["questionId"]
    safe = next((a["value"] for a in safe_answers(region) if a["questionId"] == asked), False)
    gate = tap(api, patient, intake, region, asked, safe)
    assert gate["verdict"] != "SAFE"  # something the patient's words opened is still waiting
    again = chat_say(api, patient, intake, "hello")
    assert again["escalated"] is False and again["gate"]["verdict"] != "SAFE"
    assert again["next"]["action"] == "ask_question" and again["next"]["questionId"] in opened - {asked}, again["next"]


@pytest.mark.parametrize("region,question_id,field", sorted(KNOWN_BLOCKED))
def test_chat_shows_the_texts_the_filter_would_block_word_for_word(region, question_id, field):
    """The 17 strings in KNOWN_BLOCKED are not replaced in chat: a question's own wording and clarification are not filtered."""
    pending = {"action": "ask_question", "questionId": question_id, "clarification": field == "clarification"}
    assert chat._patient_reply({"pending": pending}, region) == BANKS[region].by_id[question_id][field]
