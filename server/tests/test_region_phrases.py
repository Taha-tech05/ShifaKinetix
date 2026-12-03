"""The drafted phrase lists for the 12 regions other than the shoulder (S10). Draft, awaiting clinician review.

The draft file is not read by the server. These tests prove the lists are complete per question, well formed and isolated if they
were loaded, and that today they are switched OFF. They do NOT
prove that the lists catch what patients really type: matching is word for word, so other wordings are missed.
"""

import json
import sys

import pytest

from app import phrase_detector
from app.gate import BANKS, SHARED_DIR, bank_for

sys.path.insert(0, str(SHARED_DIR.parent / "scripts"))
import build_region_phrases as build

ALL_OTHERS = tuple(r for r in BANKS if r != "shoulder")
REGIONS = tuple(r for r in ALL_OTHERS if r not in build.SWITCHED_ON)  # the regions whose phrases are still only a draft
DRAFT = json.loads((SHARED_DIR / "red_flag_phrases_draft_s10.json").read_text(encoding="utf-8"))
ENTRIES = DRAFT["entries"]
EVERY_ENTRY = [*phrase_detector.ENTRIES, *ENTRIES]  # the live list plus the draft


@pytest.fixture
def switched_on(monkeypatch):
    """Load the live list (and any remaining draft) and switch every region on, for one test only."""
    monkeypatch.setattr(phrase_detector, "_PATTERNS", phrase_detector._compile(EVERY_ENTRY))
    monkeypatch.setattr(phrase_detector, "READY_REGIONS", frozenset(BANKS))
    phrase_detector._patterns_for.cache_clear()
    yield
    phrase_detector._patterns_for.cache_clear()


@pytest.mark.parametrize("region", REGIONS)
def test_the_draft_is_not_loaded_and_does_not_switch_a_region_on(region):
    assert not {e["id"] for e in ENTRIES} & {e["id"] for e in phrase_detector.ENTRIES}
    assert region not in phrase_detector.READY_REGIONS and not phrase_detector.supports(region)
    for entry in (e for e in ENTRIES if e["region"] == region):
        assert phrase_detector.detect(entry["phrases"][0], region) == []


def test_the_draft_covers_every_region_that_is_not_switched_on():
    assert {e["region"] for e in ENTRIES} == set(REGIONS) == set(build.PHRASES) - set(build.SWITCHED_ON)


@pytest.mark.parametrize("region", build.SWITCHED_ON)
def test_a_switched_on_region_is_loaded_and_ready_and_not_left_in_the_draft(region):
    """SD-7: the live list holds the region's entries, exactly as the script writes them; the draft no longer does."""
    live = [e for e in phrase_detector.ENTRIES if e.get("region") == region]
    assert live == build.region_entries(region) and region in phrase_detector.READY_REGIONS and phrase_detector.supports(region)
    assert not any(e["region"] == region for e in ENTRIES)
    assert all(e["review"] == build.REVIEW[e["lang"]] for e in live)
    for entry in live:  # the first phrase of each entry opens its own question
        hits = {h.question_id: h.value for h in phrase_detector.detect(entry["phrases"][0], region)}
        assert hits.get(entry["questionId"]) == entry["value"], entry["id"]


def test_the_json_is_what_the_script_writes():
    assert DRAFT == build.document()
    live_text = (SHARED_DIR / "red_flag_phrases.json").read_text(encoding="utf-8").replace("\r\n", "\n")
    assert live_text == build.render(build.live_document(), build.LIVE_KEYS)
    assert build.SHEET.read_text(encoding="utf-8") == build.sheet()


@pytest.mark.parametrize("region", ALL_OTHERS)
def test_every_hard_stop_of_the_region_has_phrases_in_all_three_languages(region):
    bank = bank_for(region)
    wanted = {q for q, v in bank.by_id.items() if v.get("dangerAnswers") and v["tier"] == "hardStop"}
    wanted -= phrase_detector.UNIVERSAL_QUESTIONS  # chest and breathing use the existing region-neutral phrases
    found = {(e["questionId"], e["lang"]) for e in EVERY_ENTRY if e.get("region") == region and e["phrases"]}
    assert found == {(q, lang) for q in wanted for lang in build.LANGS}


def test_every_new_entry_is_marked_as_not_reviewed():
    new = [e for e in EVERY_ENTRY if e.get("region", "shoulder") != "shoulder"]
    assert new and all(e["review"] == build.REVIEW[e["lang"]] for e in new)
    assert not ENTRIES  # T17: the draft is empty; every list is live
    assert len({e["id"] for e in EVERY_ENTRY}) == len(EVERY_ENTRY)


def test_every_phrase_opens_its_own_question(switched_on):
    for entry in EVERY_ENTRY:
        for phrase in entry["phrases"]:
            hits = {h.question_id: h.value for h in phrase_detector.detect(phrase, entry.get("region", "shoulder"))}
            assert hits.get(entry["questionId"]) == entry["value"], (entry["id"], phrase)


def test_a_regions_hits_come_only_from_its_own_list_or_the_universal_phrases(switched_on):
    everything = [(e, p) for e in EVERY_ENTRY for p in e["phrases"]]
    by_id = {e["id"]: e for e in EVERY_ENTRY}
    for region in BANKS:
        for _, phrase in everything:
            for hit in phrase_detector.detect(phrase, region):
                source = by_id[hit.entry_id]
                assert source.get("region", "shoulder") == region or source["questionId"] in phrase_detector.UNIVERSAL_QUESTIONS


@pytest.mark.parametrize("region", REGIONS)
@pytest.mark.parametrize("text", ["hello", "it hurts a little when I move", "thank you"])
def test_ordinary_text_opens_nothing(switched_on, region, text):
    assert phrase_detector.detect(text, region) == []


@pytest.mark.parametrize("region", ["knee", "ankle", "lumbar"])  # none of these banks asks about a hand
def test_another_body_part_opens_nothing(switched_on, region):
    assert phrase_detector.detect("my hand went numb", region) == []
