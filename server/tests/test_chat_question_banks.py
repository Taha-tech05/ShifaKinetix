"""The demo chat follow-ups are separate from the safety and basics questions."""

import json
from pathlib import Path

import pytest

from app.agent import _optional_questions_left
from app.chat_questions import LABEL, REGIONS, questions_for

SHARED = Path(__file__).resolve().parents[2] / "shared"
BASICS_IDS = {"pain_score", "duration", "side", "onset"}


@pytest.mark.parametrize("region", sorted(REGIONS))
def test_each_chat_bank_has_four_review_labelled_questions_with_sources(region):
    bank = json.loads((SHARED / f"chat_questions_{region}.json").read_text(encoding="utf-8"))
    questions = questions_for(region)
    assert bank["label"] == LABEL
    assert len(questions) == 4
    assert all(q["source"].strip() and q["label"] == LABEL for q in questions)
    assert all(q["id"].startswith(f"CHAT_{region.upper()}_") for q in questions)
    patient_text = " ".join(text for q in questions for text in [q["wording"], *q["options"]]).lower()
    assert not any(term in patient_text for term in ("numb", "fever", "swell", "chest", "weak", "injur",
                                                       "medicine", "diet", "exercise", "self-care"))


@pytest.mark.parametrize("region", sorted(REGIONS))
def test_chat_ids_do_not_collide_with_safety_or_basics(region):
    chat_ids = {q["id"] for q in questions_for(region)}
    safety_ids = set()
    for safety_file in [*SHARED.glob("questions_*.json"), SHARED / "questions_universal.json"]:
        safety_ids.update(q["questionId"] for q in json.loads(safety_file.read_text(encoding="utf-8"))["questions"])
    assert not chat_ids & (safety_ids | BASICS_IDS)


def test_unknown_and_unbanked_regions_have_no_questions():
    assert questions_for("unknown") == []
    assert questions_for("universal") == []


def test_every_region_safety_bank_has_a_chat_bank():
    safety_regions = {path.stem.removeprefix("questions_") for path in SHARED.glob("questions_*.json")
                      if path.stem != "questions_universal"}
    assert safety_regions == REGIONS


@pytest.mark.parametrize("region", sorted(REGIONS))
def test_four_question_cap_and_no_repeat_hold_per_region(region):
    bank = questions_for(region)
    state = {"region": region, "movements": [], "answers": [], "chat_answers": [],
             "asked_count": 0, "asked_questions": []}
    remaining = _optional_questions_left(state)
    assert remaining == [q["id"] for q in bank]
    state["asked_questions"] = [remaining[0]]
    state["asked_count"] = 1
    assert _optional_questions_left(state) == remaining[1:]
    state["asked_questions"] = remaining
    state["asked_count"] = 4
    assert _optional_questions_left(state) == []


def test_unsupported_region_never_uses_another_regions_questions():
    assert _optional_questions_left({"region": "unknown", "movements": [], "answers": [],
                                     "chat_answers": [], "asked_count": 0, "asked_questions": []}) == []
