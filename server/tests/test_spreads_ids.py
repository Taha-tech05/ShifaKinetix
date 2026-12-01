"""The "spreads or travels" and "somewhere else" ids of the ankle and the shoulder (ZD-5). Draft, awaiting clinician review."""

import pytest

from app import pain_zones

IDS = [("ankle", "ankle.spreads"), ("ankle", "ankle.elsewhere"), ("shoulder", "spreads"), ("shoulder", "elsewhere")]


def movement(zones):
    return {"movementId": "m", "painful": True, "weak": False, "unableToDo": False, "measuredAngle": None, "state": "answered",
            "painZones": zones, "painZonesState": "answered"}


@pytest.mark.parametrize("region,zone", IDS)
def test_the_id_is_kept_and_has_a_label(region, zone):
    assert pain_zones.clean_location(movement([zone]), region) == {"painZones": [zone], "painZonesState": "answered"}
    assert pain_zones.zone_label(zone).strip()


@pytest.mark.parametrize("region,zone", IDS)
def test_no_muscle_has_it_as_a_typical_zone(region, zone):
    assert all(zone not in zones for zones in pain_zones.REGION_MUSCLE_ZONES.get(region, {}).values())


def test_the_prefixed_form_is_not_a_shoulder_id():
    """The shoulder's ids have no prefix. Until the phone sends this form, it keeps dropping both (Taha)."""
    assert pain_zones.clean_location(movement(["shoulder.spreads"]), "shoulder") == {}
