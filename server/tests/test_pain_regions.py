"""Pain location and narrowing for regions other than the shoulder (knee, ankle, lumbar): per-region zone lists."""

import itertools

import pytest

from app import narrowing, pain_zones
from app.narrowing import CLUSTER_MARGIN, SPECS, narrow, spec_for
from app.pain_zones import (
    ALL_ZONE_LABELS,
    CAP,
    REGION_MUSCLE_ZONES,
    STEP,
    ZONE_LABELS,
    ZONE_LISTS,
    clean_location,
    location_bonus,
)

REGIONS = ["knee", "ankle", "lumbar"]


def result(movement_id, painful=True, weak=False, **location):
    return {"movementId": movement_id, "painful": painful, "weak": weak, "unableToDo": False,
            "measuredAngle": None, "state": "answered", **location}


def unknown(movement_id):
    return {"movementId": movement_id, "painful": False, "weak": False, "unableToDo": False, "measuredAngle": None,
            "state": "unknown"}


def first_zone(region):
    return next(iter(ZONE_LISTS[region].labels))


# ---------------------------------------------------------------- the zone lists

@pytest.mark.parametrize("region", REGIONS)
def test_every_region_has_its_own_closed_zone_list_with_prefixed_ids(region):
    zone_list = ZONE_LISTS[region]
    assert zone_list.labels and 0 < zone_list.max_zones <= len(zone_list.labels)
    assert all(z.startswith(f"{region}.") for z in zone_list.labels)


def test_no_zone_id_belongs_to_two_regions_and_the_shoulder_keeps_its_ids():
    assert len(ALL_ZONE_LABELS) == sum(len(z.labels) for z in ZONE_LISTS.values())
    assert set(ZONE_LABELS) == set(ZONE_LISTS["shoulder"].labels) and all("." not in z for z in ZONE_LABELS)


def test_every_muscle_zone_is_in_its_own_regions_list_and_the_muscle_exists():
    for region, muscles in REGION_MUSCLE_ZONES.items():
        known = {m["id"] for m in spec_for(region).muscles}
        for muscle, zones in muscles.items():
            assert muscle in known and zones <= set(ZONE_LISTS[region].labels), (region, muscle)


def test_the_shoulder_names_are_unchanged():
    assert pain_zones.MUSCLE_ZONES is REGION_MUSCLE_ZONES["shoulder"]
    assert narrow([], "shoulder") == narrow([])


# ---------------------------------------------------------------- reading a location, per region

@pytest.mark.parametrize("region", REGIONS)
def test_a_region_accepts_its_own_zones_and_nothing_else(region):
    zone = first_zone(region)
    painful = result("m", painful=True, painZones=[zone], painZonesState="answered")
    assert clean_location(painful, region) == {"painZones": [zone], "painZonesState": "answered"}
    assert clean_location(painful) == {}                                              # judged as a shoulder location
    assert clean_location(result("m", painZones=["front_shoulder"], painZonesState="answered"), region) == {}
    other = next(r for r in REGIONS if r != region)
    assert clean_location(result("m", painZones=[first_zone(other)], painZonesState="answered"), region) == {}


@pytest.mark.parametrize("region", REGIONS)
def test_one_zone_over_the_regions_limit_is_dropped(region):
    zones = list(ZONE_LISTS[region].labels)[: ZONE_LISTS[region].max_zones]
    assert clean_location(result("m", painZones=zones, painZonesState="answered"), region)["painZones"] == zones
    too_many = [*zones, *[z for z in ZONE_LISTS[region].labels if z not in zones]]
    if len(too_many) > ZONE_LISTS[region].max_zones:
        assert clean_location(result("m", painZones=too_many, painZonesState="answered"), region) == {}


@pytest.mark.parametrize("state", ["unknown", "not_asked"])
@pytest.mark.parametrize("region", ["shoulder", *REGIONS])
def test_unknown_and_not_asked_keep_no_zones_in_every_region(region, state):
    assert clean_location(result("m", painZones=[], painZonesState=state), region) == {"painZones": [], "painZonesState": state}
    assert clean_location(result("m", painZonesState=state), region) == {"painZones": [], "painZonesState": state}
    zone = first_zone(region)
    assert clean_location(result("m", painZones=[zone], painZonesState=state), region) == {}  # zones with "not sure": dropped


@pytest.mark.parametrize("bad", [{"painZonesState": "maybe"}, {"painZonesState": None, "painZones": ["x"]}, {"painZonesState": 5}])
def test_a_state_that_is_not_one_of_the_three_is_dropped(bad):
    assert clean_location(result("m", **bad), "knee") == {}


def test_a_location_is_only_read_for_a_painful_completed_movement_in_any_region():
    zone = first_zone("knee")
    assert clean_location(result("m", painful=False, painZones=[zone], painZonesState="answered"), "knee") == {}
    assert clean_location({**result("m", painZones=[zone], painZonesState="answered"), "state": "unknown"}, "knee") == {}
    assert clean_location(result("m", painZones=[zone], painZonesState="answered"), "no-such-region") == {}


# ---------------------------------------------------------------- the bonus, per region

@pytest.mark.parametrize("region", REGIONS)
def test_the_bonus_uses_the_regions_own_muscle_table_and_is_capped(region):
    muscle, zones = max(REGION_MUSCLE_ZONES[region].items(), key=lambda item: len(item[1]))
    one = min(zones)
    assert location_bonus(muscle, [one], region) == (STEP, [one])
    assert location_bonus(muscle, sorted(zones), region)[0] == min(CAP, STEP * len(zones))
    assert location_bonus(muscle, [], region) == (0.0, [])
    assert location_bonus(muscle, [one]) == (0.0, [])  # the shoulder's table does not know a knee muscle


def test_a_muscle_with_no_entry_gets_zero_whatever_is_reported():
    assert location_bonus("no_such_muscle", [first_zone("knee")], "knee") == (0.0, [])


# ---------------------------------------------------------------- narrowing, per region

def test_every_region_with_a_narrowing_file_is_loaded_and_the_cap_stays_below_every_margin():
    assert {"shoulder", *REGIONS} <= set(SPECS) and len(SPECS) >= 12
    assert all(CAP < spec.cluster_margin for spec in SPECS.values())


def test_an_unknown_region_has_no_narrowing():
    for bad in ("hand", "", None, 5):
        with pytest.raises(ValueError):
            narrow([], bad)


def test_a_movement_of_another_region_is_rejected():
    with pytest.raises(ValueError, match="unknown movementId"):
        narrow([result("sideways_raise")], "knee")
    knee_movement = next(iter(spec_for("knee").movements))
    with pytest.raises(ValueError, match="unknown movementId"):
        narrow([result(knee_movement)])  # default region is the shoulder


@pytest.mark.parametrize("region", ["shoulder", *REGIONS])
def test_nothing_positive_or_everything_unknown_gives_no_candidates(region):
    spec = spec_for(region)
    assert narrow([unknown(m) for m in spec.movements], region) == {"candidates": [], "cluster": False}
    assert narrow([result(m, painful=False) for m in spec.movements], region) == {"candidates": [], "cluster": False}


def positives_for(region, count):
    """The first `count` movements of the region reported painful, the rest not painful."""
    ids = list(spec_for(region).movements)
    return [result(m, painful=index < count) for index, m in enumerate(ids)]


@pytest.mark.parametrize("region", REGIONS)
def test_each_region_narrows_to_muscles_of_that_region(region):
    muscles = {m["id"] for m in spec_for(region).muscles}
    for count in range(1, len(spec_for(region).movements) + 1):
        for candidate in narrow(positives_for(region, count), region)["candidates"]:
            assert candidate["muscleId"] in muscles
            assert 0 <= candidate["confidence"] <= 1 and candidate["reason"]


def results_with_location(region, count, zones, state="answered"):
    return [{**r, "painZones": zones, "painZonesState": state} if r["painful"] else r for r in positives_for(region, count)]


@pytest.mark.parametrize("region", REGIONS)
def test_location_never_changes_which_muscles_are_chosen_or_the_cluster_flag(region):
    """Capped, post-ratio, only for muscles already chosen: the same set and cluster flag with and without it."""
    every_zone = list(ZONE_LISTS[region].labels)[: ZONE_LISTS[region].max_zones]
    for count in range(1, len(spec_for(region).movements) + 1):
        without = narrow(positives_for(region, count), region)
        for zones in ([every_zone[0]], every_zone, list(reversed(every_zone))):
            with_zones = narrow(results_with_location(region, count, zones), region)
            assert {c["muscleId"] for c in with_zones["candidates"]} == {c["muscleId"] for c in without["candidates"]}
            assert with_zones["cluster"] == without["cluster"]
            for after in with_zones["candidates"]:
                before = next(c for c in without["candidates"] if c["muscleId"] == after["muscleId"])
                assert before["confidence"] <= after["confidence"] <= before["confidence"] + CAP + 0.005


@pytest.mark.parametrize("state", ["unknown", "not_asked"])
@pytest.mark.parametrize("region", REGIONS)
def test_unknown_or_not_asked_location_changes_nothing(region, state):
    for count in range(1, len(spec_for(region).movements) + 1):
        base = narrow(positives_for(region, count), region)
        assert narrow(results_with_location(region, count, [], state), region) == base


@pytest.mark.parametrize("region", REGIONS)
def test_a_matching_zone_raises_confidence_and_says_so(region):
    """Find a case where the chosen muscle has a typical zone, then report that zone."""
    found = False
    for count in range(1, len(spec_for(region).movements) + 1):
        base = narrow(positives_for(region, count), region)
        for candidate in base["candidates"]:
            typical = sorted(REGION_MUSCLE_ZONES[region].get(candidate["muscleId"], ()))
            if not typical:
                continue
            boosted = narrow(results_with_location(region, count, [typical[0]]), region)
            after = next(c for c in boosted["candidates"] if c["muscleId"] == candidate["muscleId"])
            assert after["confidence"] > candidate["confidence"] or candidate["confidence"] >= 1.0
            assert "Pain location fits" in after["reason"] and ALL_ZONE_LABELS[typical[0]] in after["reason"]
            found = True
    assert found, f"no {region} muscle with a typical zone was chosen in any test case"


def test_zones_of_the_wrong_region_add_nothing():
    knee_zone = first_zone("knee")
    for_ankle = {**positives_for("knee", 3)[0], "painZones": [knee_zone], "painZonesState": "answered"}
    assert clean_location(for_ankle, "ankle") == {}  # a knee zone is not a valid ankle location
    # and the ankle narrowing, given a knee-prefixed zone, reads no location at all
    ankle = [{**r, "painZones": [knee_zone], "painZonesState": "answered"} for r in positives_for("ankle", 3)]
    assert narrow(ankle, "ankle") == narrow(positives_for("ankle", 3), "ankle")


def test_every_ordering_of_the_same_results_gives_the_same_answer():
    base = results_with_location("knee", 3, [first_zone("knee")])
    outputs = {repr(narrow(list(order), "knee")) for order in itertools.islice(itertools.permutations(base), 24)}
    assert len(outputs) == 1


def test_module_level_shoulder_names_still_exist_for_other_modules():
    assert narrowing.MOVEMENTS and narrowing.MUSCLES and narrowing.CLUSTERS and narrowing.SPEC
    assert CLUSTER_MARGIN == spec_for("shoulder").cluster_margin
