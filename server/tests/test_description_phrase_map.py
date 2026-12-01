"""shared/description_phrase_map.json (ZD-MAP) against the live phrase list and the question banks.

The loader rules of docs/trace-and-description-plan.md section 8. Nothing reads the file yet. Draft, awaiting clinician review.
"""

import json

import pytest

from app import phrase_detector
from app.gate import BANKS, SHARED_DIR

MAP = json.loads((SHARED_DIR / "description_phrase_map.json").read_text(encoding="utf-8"))
ENTRIES = {e["id"]: e for e in phrase_detector.ENTRIES}
CASES = [(region, topic) for region, v in MAP["regions"].items() for topic in v["map"]]


def test_it_is_labelled_a_draft():
    assert MAP["schemaVersion"] == 1 and MAP["label"] == "draft, awaiting clinician review" and MAP["source"]


def test_every_live_phrase_entry_belongs_to_exactly_one_topic_and_none_is_unknown():
    listed = [i for topic in MAP["topics"].values() for i in topic["phraseEntryIds"]]
    assert sorted(listed) == sorted(ENTRIES), "add a new phrase entry to a topic, or remove a stale id"


def test_topics_reference_ids_and_copy_no_phrase():
    assert all(set(topic) == {"phraseEntryIds"} and topic["phraseEntryIds"] for topic in MAP["topics"].values())


def test_every_region_lists_every_universal_topic():
    assert set(MAP["regions"]) == set(BANKS)
    assert set(MAP["universalTopics"]) == set(phrase_detector.UNIVERSAL_QUESTIONS)
    for region, value in MAP["regions"].items():
        assert set(MAP["universalTopics"]) <= set(value["map"]), region


def test_coverage_and_topics_follow_the_live_phrase_list():
    """A region with its own live phrases must map each of them; a region without any says it screens the universal topics only."""
    for region, value in MAP["regions"].items():
        own = {i for i, e in ENTRIES.items() if e.get("region", phrase_detector.DEFAULT_REGION) == region}
        mine = {name for name, topic in MAP["topics"].items() if own & set(topic["phraseEntryIds"])}
        assert set(value["map"]) == mine | set(MAP["universalTopics"]), region
        assert value["screening"] == ("universal_and_region" if own else "universal_only"), region


@pytest.mark.parametrize("region,topic", CASES)
def test_a_mapped_question_exists_takes_a_tap_and_lists_the_value_as_dangerous(region, topic):
    target = MAP["regions"][region]["map"][topic]
    if target.get("unmapped"):
        assert target.get("note")
        return
    question = BANKS[region].by_id[target["questionId"]]
    assert question["type"] in ("yesno", "choice") and "prefillFrom" not in question
    assert any(type(v) is type(target["value"]) and v == target["value"] for v in question["dangerAnswers"])
    for entry_id in MAP["topics"][topic]["phraseEntryIds"]:
        # the same danger the phrase states: never a similar-looking question or another value
        assert (ENTRIES[entry_id]["questionId"], ENTRIES[entry_id]["value"]) == (target["questionId"], target["value"])
        assert phrase_detector._serves(ENTRIES[entry_id], region)
