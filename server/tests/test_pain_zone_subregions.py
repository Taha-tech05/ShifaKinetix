"""Z3b: every body-area pain zone of knee, ankle and lumbar names sub-regions that exist in that region's own map.

Draft by Person A, awaiting clinician review. The map files are Taha's (mobile/src/regions/data); this test only reads them.
"""

import json

import pytest

from app.gate import SHARED_DIR

REGIONS = ("knee", "ankle", "lumbar")
NOT_BODY_AREAS = ("spreads", "elsewhere")  # and every slr_* zone
MAPS = SHARED_DIR.parent / "mobile" / "src" / "regions" / "data"


def load(path):
    return json.loads(path.read_text(encoding="utf-8"))


def is_body_area(zone_id):
    local = zone_id.split(".", 1)[1]
    return local not in NOT_BODY_AREAS and not local.startswith("slr_")


@pytest.fixture(params=REGIONS)
def region(request):
    return request.param


def test_every_body_area_zone_names_sub_regions_from_its_own_map(region):
    map_ids = {s["id"] for s in load(MAPS / f"regions_{region}.json")["subRegions"]}
    for zone in load(SHARED_DIR / f"pain_zones_{region}.json")["zones"]:
        subs = zone.get("subRegions")
        if is_body_area(zone["id"]):
            assert subs and set(subs) <= map_ids, zone["id"]
            assert subs == [zone["id"].split(".", 1)[1]], zone["id"]  # for these three regions: the zone id without its prefix
        else:
            assert "subRegions" not in zone, zone["id"]  # a chip, never a place on the body


def test_every_sub_region_of_the_map_is_used_by_some_zone(region):
    used = {s for z in load(SHARED_DIR / f"pain_zones_{region}.json")["zones"] for s in z.get("subRegions", [])}
    assert used == {s["id"] for s in load(MAPS / f"regions_{region}.json")["subRegions"]}


def test_a_movement_zone_has_the_same_sub_regions_as_the_closed_list(region):
    closed = {z["id"]: z.get("subRegions") for z in load(SHARED_DIR / f"pain_zones_{region}.json")["zones"]}
    doc = load(SHARED_DIR / f"narrowing_{region}.json")
    zones = [z for mv in doc["movements"] for z in mv["painZones"]]
    zones += [z for t in doc.get("nerveTests", []) for z in t.get("painZones", [])]
    assert zones
    for z in zones:
        assert z.get("subRegions") == closed[z["id"]], z["id"]


def test_the_zone_ids_did_not_change(region):
    """The ids are the contract with the answers already stored and with the server's closed list."""
    doc = load(SHARED_DIR / f"narrowing_{region}.json")
    for mv in doc["movements"]:
        ids = [z["id"] for z in mv["painZones"]]
        assert all(i.startswith(region + ".") for i in ids) and ids[-1] == f"{region}.elsewhere", mv["id"]
