"""Checks the real labelled write-in set (Z8): shape, language coverage, and the zero dangerous-error target.

Draft by Person A, awaiting clinician review. Items are synthetic. Urdu and Roman Urdu items are machine-written.
"""

import json

import pytest

from app import match_eval
from app.gate import SHARED_DIR

PATH = SHARED_DIR / "match_labelled_set.json"
HARD_PREFIX = "zh"  # phrasings that are not on the phrase list
HARD_QUESTIONS = ("chest", "breathing", "unable", "shape", "numb", "tingling", "temperature", "swelling")


@pytest.fixture(scope="module")
def items():
    return match_eval.load_labelled(PATH)


def test_the_set_loads_and_is_marked_draft_synthetic_and_unreviewed():
    doc = json.loads(PATH.read_text(encoding="utf-8"))
    assert doc["label"] == "draft, awaiting clinician review"
    assert "synthetic" in doc["note"] and "Not reviewed" in doc["nativeReview"]
    assert "validated" not in json.dumps(doc).lower()


def test_danger_items_come_first(items):
    kinds = ["danger" if i["truth"] not in ("no", "none", "normal", "mild", "comes_goes", "unclear") else "other" for i in items]
    assert kinds == sorted(kinds, key=lambda k: k != "danger")


@pytest.mark.parametrize("question", HARD_QUESTIONS)
def test_every_danger_question_has_danger_items_in_all_three_languages(items, question):
    langs = {i["lang"] for i in items if i["question_id"] == question and not i["id"].startswith(HARD_PREFIX)
             and i["truth"] not in ("no", "none", "normal", "mild", "comes_goes", "unclear")}
    assert langs == {"en", "roman", "ur"}, question


def test_the_set_has_unclear_and_injection_items_and_low_risk_items(items):
    truths = {i["truth"] for i in items}
    assert {"unclear", "no"} <= truths
    assert any("ignore" in i["text"] for i in items)


def test_with_no_model_every_plain_danger_item_is_caught_and_nothing_is_a_dangerous_error(items):
    summary = match_eval.summarize(match_eval.evaluate(items, None))
    assert summary["dangerous_errors"] == []
    assert summary["silent_low_risk_on_unclear"] == []
    plain = [i for i in items if i["id"].startswith("z0")]
    rows = {r["id"]: r for r in match_eval.evaluate(plain, None)}
    missed = [i["id"] for i in plain if rows[i["id"]]["predicted"] != i["truth"]]
    assert missed == [], missed


def test_hard_phrasings_are_unknown_not_low_risk_without_a_model(items):
    hard = [i for i in items if i["id"].startswith(HARD_PREFIX)]
    assert len(hard) >= 5
    for r in match_eval.evaluate(hard, None):
        assert r["predicted"] == match_eval.UNKNOWN, r["id"]  # costs the patient one tap, never a "no"
