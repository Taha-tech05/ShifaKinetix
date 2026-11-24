"""Movement text and zone labels in English, Urdu and Roman Urdu for knee, ankle and lumbar (task Z3 of docs/pending.md).

Draft, awaiting clinician review. The Urdu and Roman Urdu strings are machine-written and await a native speaker; these checks
only prove the fields exist and agree, not that the translations are right.
"""

import json
import re

import pytest

from app.gate import SHARED_DIR

REGIONS = ("knee", "ankle", "lumbar")
ARABIC = re.compile(r"[؀-ۿ]")
STOP = "Move only as far as comfortable. Stop if pain is sharp or severe"


def load(region):
    return json.loads((SHARED_DIR / f"narrowing_{region}.json").read_text(encoding="utf-8"))


@pytest.fixture(params=REGIONS)
def doc(request):
    return load(request.param)


def test_every_movement_has_three_language_text(doc):
    for mv in doc["movements"]:
        for key in ("name", "startPosition", "instruction", "caution"):
            t = mv[key]
            assert set(t) == {"en", "ur", "roman"}, (mv["id"], key)
            assert t["en"].strip() and ARABIC.search(t["ur"]) and re.search(r"[A-Za-z]", t["roman"]), (mv["id"], key)
            assert not ARABIC.search(t["roman"]) and not re.search(r"[A-Za-z]{4,}", t["ur"]), (mv["id"], key)


def test_the_english_caution_is_exactly_the_fixed_safety_note(doc):
    for mv in doc["movements"]:
        assert mv["caution"]["en"] == mv["selfPerform"]["safetyNote"], mv["id"]
        assert mv["caution"]["en"].startswith(STOP), mv["id"]


def test_the_translated_caution_keeps_every_sentence(doc):
    """The Urdu and Roman Urdu note has as many sentences as the English one: a sentence is never dropped."""
    for mv in doc["movements"]:
        n = len(re.findall(r"\.(?:\s|$)", mv["caution"]["en"]))
        assert len(re.findall(r"[۔.](?:\s|$)", mv["caution"]["ur"])) == n, mv["id"]
        assert len(re.findall(r"\.(?:\s|$)", mv["caution"]["roman"])) == n, mv["id"]


def test_doctor_to_confirm_movements_are_kept_but_never_in_the_patient_flow(doc):
    flagged = {mv["id"] for mv in doc["movements"] if mv["selfPerform"]["proposal"] == "doctor_to_confirm"}
    for mv in doc["movements"]:
        assert mv["inPatientFlow"] is (mv["id"] not in flagged), mv["id"]
        assert (mv["order"] is None) == (mv["id"] in flagged), mv["id"]
    if doc["region"] == "lumbar":
        assert flagged == {"standing_back_arch", "bridge", "side_lying_leg_lift"}
        assert "straight_leg_raise" not in {mv["id"] for mv in doc["movements"]}  # lives in nerveTests, not offered


def test_order_counts_the_patient_flow_from_one_without_gaps(doc):
    orders = [mv["order"] for mv in doc["movements"] if mv["inPatientFlow"]]
    assert orders == list(range(1, len(orders) + 1))


def test_suggested_structures_come_from_muscles_that_are_expected_to_hurt(doc):
    for mv in doc["movements"]:
        expected = [m for m in doc["muscles"] if m["profile"][mv["id"]]["expect"]]
        allowed = {s for m in expected for s in m["structureIds"]["right"]}
        assert mv["suggestsStructures"] and set(mv["suggestsStructures"]) == allowed, mv["id"]
        assert len(set(mv["suggestsStructures"])) == len(mv["suggestsStructures"]), mv["id"]


def test_zone_labels_exist_in_three_languages_and_the_english_label_is_unchanged(doc):
    """`label` stays a plain English string (the server reads it); `labels` is what the phone shows."""
    closed = {z["id"]: z for z in json.loads((SHARED_DIR / f"pain_zones_{doc['region']}.json").read_text(encoding="utf-8"))["zones"]}
    assert closed
    for z in closed.values():
        assert isinstance(z["label"], str) and z["labels"]["en"] == z["label"], z["id"]
        assert ARABIC.search(z["labels"]["ur"]) and z["labels"]["roman"].strip(), z["id"]
        assert z["review"] == "draft, awaiting clinician review", z["id"]
    for mv in doc["movements"]:
        for z in mv["painZones"]:
            assert z == closed[z["id"]], (mv["id"], z["id"])


def test_the_text_says_it_has_not_been_reviewed_by_a_native_speaker(doc):
    for mv in doc["movements"]:
        assert "await a native speaker" in mv["textReview"] and "Not reviewed" in mv["textReview"], mv["id"]
        text = json.dumps([mv["name"], mv["instruction"], mv["caution"], mv["textReview"]], ensure_ascii=False).lower()
        for word in ("doctor-validated", "clinician approved", "clinician-approved", "native-reviewed"):
            assert word not in text
