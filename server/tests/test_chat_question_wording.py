# ruff: noqa: F811 - the fixtures are imported from test_api and used as test arguments
"""A safety question must reach the patient in the chat. Draft, awaiting clinician review.

Found while building the API examples: the patient-text filter treated "you have" as a definite diagnosis, so it blocked the
QUESTION "Do you have chest pressure or tightness now?" and the chat showed the fallback sentence instead of the first red-flag
question. 72 of 520 question strings across the 13 banks were affected.

Two fixes, both narrow:
  * the filter checks the `definite_diagnosis` patterns on statements only, never on questions (every other pattern still
    applies to the whole text, questions included);
  * the chat shows a question's own wording and clarification verbatim from the bank (fixed, reviewed content that the phone shows
    unfiltered too), and still filters every other reply.
"""

import glob
import json
from pathlib import Path

import pytest
from test_api import api, patient  # noqa: F401 - fixtures are used by name

from app import chat, text_filter
from app.gate import _QUESTIONS_BY_ID, QUESTIONS, SHARED_DIR

# Fixed bank strings the filter STILL blocks (17 of 520): they use words the patient-text rules forbid ("injured", "infection",
# a named painkiller, "if you have ..."). They are clinical wording, not ours to change here: they are listed so that nothing new
# can join them unnoticed, and so Zaid and the doctor can decide on each (reword it, or accept it). A string that gets fixed simply
# drops out of this list's reach: the test only checks that no NEW string is blocked.
KNOWN_BLOCKED = {
    ("ankle", "crack", "wording"), ("calf", "history_serious", "wording"), ("elbow", "snap_shape", "wording"),
    ("elbow", "history_serious", "wording"), ("forearm", "snap_shape", "wording"), ("forearm", "history_serious", "wording"),
    ("head", "head_injury_3m", "clarification"), ("knee", "fever", "clarification"), ("knee", "infection_risk", "wording"),
    ("lumbar", "history_serious", "wording"), ("neck", "fever", "clarification"), ("neck", "painkillers_failed", "wording"),
    ("neck", "painkillers_failed", "clarification"), ("shoulder", "infection_risk", "wording"),
    ("shoulder", "cancer", "clarification"), ("wrist", "snap", "wording"), ("wrist", "history_serious", "wording"),
}


# ---------------------------------------------------------------- the filter: questions are not diagnoses

@pytest.mark.parametrize("question", [
    "Do you have chest pressure or tightness now?", "Do you have pins and needles in this arm?", "Do you have severe pain in both shoulders?",
    "Have you had surgery, or do you have diabetes or reduced immunity?", "DO YOU HAVE any numbness?",
    "Do you have chest pressure now? Answer Yes or No.",     # a question followed by an instruction that states nothing
])
def test_a_question_is_not_a_definite_diagnosis(question):
    assert text_filter.blocked_reasons(question) == []


@pytest.mark.parametrize("statement", [
    "You have a rotator cuff problem.", "you've got something serious", "You definitely have it.", "This is definitely serious.",
    "Do you have chest pain? You have a heart problem.",      # a statement after a question is still checked
    "You have it, don't you.", "Your diagnosis is clear", "You are diagnosed with something",
])
def test_a_statement_is_still_blocked(statement):
    assert "definite_diagnosis" in text_filter.blocked_reasons(statement)


@pytest.mark.parametrize("text,reason", [
    ("Do you have a fracture?", "condition_name"), ("Do you take ibuprofen 400 mg?", "dose"), ("Do you take ibuprofen?", "drug"),
    ("Is it torn?", "injury_wording"), ("Did you get injured?", "injury_wording"), ("Do you have arthritis?", "condition_name"),
])
def test_every_other_rule_still_applies_to_questions(text, reason):
    assert reason in text_filter.blocked_reasons(text)


def test_the_urdu_question_mark_also_ends_a_question():
    question_mark = chr(0x061F)
    # "you have" in Roman Urdu is covered by the same exemption through the sentence split, not by a separate list
    sentence = f"Do you have pain{question_mark}"
    assert text_filter.blocked_reasons(sentence) == []


def test_no_new_bank_string_is_blocked():
    blocked = set()
    for path in sorted(glob.glob(str(SHARED_DIR / "questions_*.json"))):
        region = Path(path).stem.removeprefix("questions_")
        for q in json.loads(Path(path).read_text(encoding="utf-8"))["questions"]:
            for field in ("wording", "clarification"):
                if q.get(field) and text_filter.blocked_reasons(q[field]):
                    blocked.add((region, q["questionId"], field))
    assert blocked <= KNOWN_BLOCKED, f"new question strings the patient filter blocks: {sorted(blocked - KNOWN_BLOCKED)}"
    assert len(KNOWN_BLOCKED) == 17


def test_the_known_list_only_contains_strings_that_exist():
    banks = {}
    for path in glob.glob(str(SHARED_DIR / "questions_*.json")):
        banks[Path(path).stem.removeprefix("questions_")] = {q["questionId"]: q for q in json.loads(Path(path).read_text(encoding="utf-8"))["questions"]}
    for region, question_id, field in KNOWN_BLOCKED:
        assert banks[region][question_id].get(field), (region, question_id, field)


# ---------------------------------------------------------------- the chat shows the bank's own wording

def pending(question_id, clarification=False):
    return {"pending": {"action": "ask_question", "questionId": question_id, "clarification": clarification}, "gate": {"verdict": "CLARIFY"}}


def test_every_shoulder_question_reaches_the_patient_verbatim():
    for q in QUESTIONS:
        assert chat._patient_reply(pending(q["questionId"])) == q["wording"], q["questionId"]
        if q.get("clarification"):
            assert chat._patient_reply(pending(q["questionId"], True)) == q["clarification"], q["questionId"]


def test_the_five_questions_that_used_to_fall_back_are_shown():
    for question_id in ("chest", "sensation", "tingling", "infection_risk", "bilateral"):
        reply = chat._patient_reply(pending(question_id))
        assert reply == _QUESTIONS_BY_ID[question_id]["wording"] and reply != text_filter.FALLBACK


def test_every_other_reply_is_still_filtered(monkeypatch):
    monkeypatch.setattr(chat, "NOTED", "Take ibuprofen 400 mg for this.")
    assert chat._patient_reply({"pending": {"action": "nothing"}}) == text_filter.FALLBACK
    monkeypatch.setattr(chat, "NEXT_MOVEMENT", "You have a fracture.")
    assert chat._patient_reply({"pending": {"action": "ask_movement"}}) == text_filter.FALLBACK
    # The report reply is now built from fixed sentences (#169); a blocked sentence in it must still be replaced.
    monkeypatch.setattr(chat, "WARNING_SIGNS", "Take ibuprofen 400 mg for this.")
    report = {"pending": {"action": "show_report"}, "report": {"patient": {"guidance": "", "musclesThatMayBeInvolved": []}}}
    assert chat._patient_reply(report) == text_filter.FALLBACK


def test_the_first_chat_reply_is_the_first_safety_question_not_the_fallback(api, patient):
    body = api.post("/intakes/q1/chat", json={"text": "my shoulder hurts at night"}, headers=patient).json()
    assert body["next"]["action"] == "ask_question"
    assert body["reply"]["text"] == _QUESTIONS_BY_ID[body["next"]["questionId"]]["wording"]
    assert body["reply"]["text"] != text_filter.FALLBACK


def test_the_fixed_referral_text_passes_the_filter():
    assert text_filter.blocked_reasons(chat.REFERRAL) == [] and chat.REFERRAL.strip()
