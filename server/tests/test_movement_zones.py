"""Checks the Mode B movement zones, expected zones and self-perform safety notes (knee, ankle, lumbar).

Draft by Person A, awaiting clinician review. Synthetic checks only; the zone lists are proposals for the doctor.
"""

import json

import pytest

from app.gate import SHARED_DIR

LABEL = "draft, awaiting clinician review"
REGIONS = ("knee", "ankle", "lumbar")
PROPOSALS = {"safe_seated", "safe_with_support", "doctor_to_confirm"}
STOP_NOTE = "Move only as far as comfortable. Stop if pain is sharp or severe"


@pytest.fixture(params=REGIONS)
def doc(request):
    return json.loads((SHARED_DIR / f"narrowing_{request.param}.json").read_text(encoding="utf-8"))


def test_every_movement_offers_four_to_six_unique_zones(doc):
    for mv in doc["movements"]:
        ids = [z["id"] for z in mv["painZones"]]
        assert 4 <= len(ids) <= 6, mv["id"]
        assert len(set(ids)) == len(ids), mv["id"]
        assert all(i.startswith(doc["region"] + ".") and z["label"].strip() for i, z in zip(ids, mv["painZones"])), mv["id"]
        assert ids[-1] == f"{doc['region']}.elsewhere", mv["id"]  # a patient with pain elsewhere is never forced into a wrong zone
        assert LABEL in (mv["label"], ) and "Draft, awaiting clinician review" in mv["painZonesSource"], mv["id"]


def test_the_same_zone_id_always_has_the_same_label(doc):
    seen = {}
    for mv in doc["movements"]:
        for z in mv["painZones"]:
            assert seen.setdefault(z["id"], z["label"]) == z["label"], z["id"]


def test_expected_zones_belong_to_the_movement_and_exist_when_pain_is_expected(doc):
    zones = {mv["id"]: {z["id"] for z in mv["painZones"]} for mv in doc["movements"]}
    for m in doc["muscles"]:
        assert set(m["profile"]) == set(zones), m["id"]
        for mid, entry in m["profile"].items():
            assert set(entry["expectedZones"]) <= zones[mid], (m["id"], mid)
            assert bool(entry["expectedZones"]) == entry["expect"], (m["id"], mid)


def test_expected_zones_never_include_the_elsewhere_or_spreads_zone(doc):
    for m in doc["muscles"]:
        for entry in m["profile"].values():
            assert not any(z.endswith((".elsewhere", ".spreads")) for z in entry["expectedZones"]), m["id"]


def test_every_zone_and_expected_location_names_a_source(doc):
    for mv in doc["movements"]:
        assert all(z["source"].strip() for z in mv["painZones"]), mv["id"]
    for m in doc["muscles"]:
        assert m["expectedZonesSource"].strip(), m["id"]


def test_knee_and_lumbar_movements_offer_a_spreads_zone():
    for region in ("knee", "lumbar"):
        d = json.loads((SHARED_DIR / f"narrowing_{region}.json").read_text(encoding="utf-8"))
        for mv in d["movements"]:
            assert f"{region}.spreads" in {z["id"] for z in mv["painZones"]}, (region, mv["id"])


def test_the_new_fields_are_optional_and_nothing_else_changes_without_them():
    """Removing every added field gives back a valid narrowing file, so a loader that ignores them still works."""
    for region in REGIONS:
        d = json.loads((SHARED_DIR / f"narrowing_{region}.json").read_text(encoding="utf-8"))
        for mv in d["movements"]:
            for k in ("painZones", "painZonesSource", "selfPerform"):
                mv.pop(k)
            assert {"id", "description", "positiveWhen", "source", "label"} <= set(mv)
        for m in d["muscles"]:
            m.pop("expectedZonesSource")
            for entry in m["profile"].values():
                entry.pop("expectedZones")
                assert set(entry) == {"expect", "w"}


def test_every_movement_has_a_safety_note_and_a_proposal(doc):
    for mv in doc["movements"]:
        sp = mv["selfPerform"]
        assert sp["proposal"] in PROPOSALS, mv["id"]
        assert sp["safetyNote"].startswith(STOP_NOTE) and "numbness or tingling" in sp["safetyNote"], mv["id"]
        assert sp["reason"].strip(), mv["id"]
        if sp["proposal"] == "safe_with_support":
            assert "wall or a sturdy chair" in sp["safetyNote"], mv["id"]


def test_no_movement_is_called_approved_or_validated(doc):
    text = json.dumps([mv["selfPerform"] for mv in doc["movements"]]).lower()
    for word in ("doctor-validated", "clinician approved", "clinician-approved", "validated"):
        assert word not in text


def test_the_straight_leg_raise_is_not_offered_for_self_performing():
    doc = json.loads((SHARED_DIR / "narrowing_lumbar.json").read_text(encoding="utf-8"))
    slr = next(t for t in doc["nerveTests"] if t["id"] == "straight_leg_raise")
    ids = {z["id"] for z in slr["painZones"]}
    assert {"lumbar.slr_low_back", "lumbar.slr_back_thigh", "lumbar.slr_below_knee"} <= ids
    assert slr["selfPerform"]["proposal"] == "doctor_to_confirm"
