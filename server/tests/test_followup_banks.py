"""The joint, bone and nerve follow-up banks (shared/followup_bank_*.json), set up 2026-12-05, written in part (PR #171).

They cover every region and carry the review label. Every written question must have its own source, the label, and no TODO
left in it. The AI chat asks them (test_chat_followups.py). Draft, awaiting clinician review.
"""

import json

import pytest

from app.gate import SHARED_DIR

REGIONS = {"shoulder", "knee", "lumbar", "ankle", "neck", "hip", "elbow", "wrist", "chest", "abdomen", "calf", "forearm", "head"}
BANKS = {"joint": "JOINT_CAPSULE", "bone": "BONE", "nerve": "NERVE_NECK"}


def load(key):
    return json.loads((SHARED_DIR / f"followup_bank_{key}.json").read_text(encoding="utf-8"))


@pytest.mark.parametrize("key,category", BANKS.items())
def test_each_bank_covers_every_region_and_is_labelled(key, category):
    bank = load(key)
    assert bank["category"] == category
    assert bank["label"] == "draft, awaiting clinician review"
    assert set(bank["regions"]) == REGIONS


@pytest.mark.parametrize("key", BANKS)
def test_a_written_question_is_complete_and_sourced(key):
    seen = set()
    for region, entry in load(key)["regions"].items():
        for q in entry["questions"]:
            assert q["questionId"] not in seen, q["questionId"]
            seen.add(q["questionId"])
            assert q["type"] == "yesno"
            assert q["label"] == "draft, awaiting clinician review"
            assert q["source"].strip(), f"{region} {q['questionId']} has no source"
            assert "TODO" not in json.dumps(q), f"{region} {q['questionId']} still has a TODO"
            assert all(q["text"][lang].strip() for lang in ("en", "ur", "roman"))
