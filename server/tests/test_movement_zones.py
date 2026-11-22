"""Checks the Mode B movement zones, the zone data for the scorer and self-perform safety notes (knee, ankle, lumbar).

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


def _pain():
    return json.loads((SHARED_DIR / "muscle_pain_zones.json").read_text(encoding="utf-8"))


def test_every_offered_zone_is_in_the_regions_closed_list_with_the_same_label(doc):
    closed = json.loads((SHARED_DIR / f"pain_zones_{doc['region']}.json").read_text(encoding="utf-8"))
    labels = {z["id"]: z["label"] for z in closed["zones"]}
    assert len(labels) == len(closed["zones"])
    assert closed["maxZones"] >= max(len(mv["painZones"]) for mv in doc["movements"])
    for mv in doc["movements"]:
        for z in mv["painZones"]:
            assert labels[z["id"]] == z["label"], z["id"]
    for t in doc.get("nerveTests", []):
        for z in t.get("painZones", []):
            assert labels[z["id"]] == z["label"], z["id"]
    assert all(i.startswith(doc["region"] + ".") for i in labels)


def test_muscle_pain_zones_has_one_section_per_region_and_keeps_the_shoulder_alone():
    data = _pain()
    assert data["muscles"] == {}  # the shoulder: still empty until the doctor fills it in
    assert set(data["regions"]) == set(REGIONS)
    assert data["scoring"] == {"step": 0.02, "cap": 0.05}


def test_each_regions_muscles_and_zones_exist_and_are_real_locations(doc):
    section = _pain()["regions"][doc["region"]]
    closed = {z["id"] for z in json.loads((SHARED_DIR / section["zoneList"]).read_text(encoding="utf-8"))["zones"]}
    assert section["label"] == LABEL and section["source"].strip()
    assert set(section["muscles"]) == {m["id"] for m in doc["muscles"]}
    for muscle, zones in section["muscles"].items():
        assert zones and set(zones) <= closed, muscle
        assert not any(z.endswith((".elsewhere", ".spreads")) for z in zones), muscle  # never a typical zone


def test_a_typical_zone_is_offered_by_at_least_one_movement_the_muscle_expects_pain_in(doc):
    section = _pain()["regions"][doc["region"]]["muscles"]
    offered = {mid: {z["id"] for z in mv["painZones"]} for mid, mv in ((mv["id"], mv) for mv in doc["movements"])}
    for m in doc["muscles"]:
        expecting = [mid for mid, entry in m["profile"].items() if entry["expect"]]
        if expecting:  # a muscle no movement expects pain in (for example the knee's tensor fasciae latae) has nothing to reach
            assert set(section[m["id"]]) & set().union(*(offered[mid] for mid in expecting)), m["id"]


def test_the_bonus_cap_stays_below_every_regions_cluster_margin(doc):
    assert _pain()["scoring"]["cap"] < doc["scoring"]["clusterMargin"]


def test_every_zone_names_a_source(doc):
    for mv in doc["movements"]:
        assert all(z["source"].strip() for z in mv["painZones"]), mv["id"]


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
            for entry in m["profile"].values():
                assert set(entry) == {"expect", "w"}  # the narrowing files carry no zone data of their own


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
