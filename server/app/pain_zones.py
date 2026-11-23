"""Optional pain location on Mode B movement results. Draft, awaiting clinician review.

See docs/pain-location-format.md. A movement result may carry:

    "painZones": ["front_shoulder", ...], "painZonesState": "answered" | "unknown" | "not_asked"

It is read only after a Pain answer. It is never a safety input: the gate ignores it,
and it only refines the ranking of muscles narrowing already chose (narrowing.py).
Content (zone ids, which muscle hurts where) is owned by Taha and Zaid, not hard-coded here.

Regions: the shoulder keeps its original ids (`front_shoulder`) and the top-level `muscles` of
muscle_pain_zones.json. Every other region has a section in `regions` with its own closed zone list
(`pain_zones_<region>.json`) whose ids start with the region name (`knee.front_thigh`). A location is
checked against the zone list of ITS region only, so a knee id can never be accepted for a shoulder.
"""

import json
from dataclasses import dataclass
from typing import Any

from app.gate import SHARED_DIR
from app.session_gate import COMPLETED_MOVEMENT_STATES

SHOULDER = "shoulder"
NO_ANSWER_STATES = ("unknown", "not_asked")  # neither scores anything and neither is ever read as a "no"


def _load(filename: str) -> dict[str, Any]:
    with open(SHARED_DIR / filename, encoding="utf-8") as f:
        return json.load(f)


@dataclass(frozen=True)
class ZoneList:
    region: str
    labels: dict[str, str]
    max_zones: int


_ZONES = _load("pain_zones_shoulder.json")
ZONE_LABELS: dict[str, str] = {z["id"]: z["label"] for z in _ZONES["zones"]}  # the shoulder's, as before
MAX_ZONES: int = _ZONES["maxZones"]

_MUSCLE_ZONES = _load("muscle_pain_zones.json")
STEP: float = _MUSCLE_ZONES["scoring"]["step"]
CAP: float = _MUSCLE_ZONES["scoring"]["cap"]
MUSCLE_ZONES: dict[str, frozenset[str]] = {m: frozenset(z) for m, z in _MUSCLE_ZONES["muscles"].items()}  # the shoulder's

ZONE_LISTS: dict[str, ZoneList] = {SHOULDER: ZoneList(SHOULDER, ZONE_LABELS, MAX_ZONES)}
REGION_MUSCLE_ZONES: dict[str, dict[str, frozenset[str]]] = {SHOULDER: MUSCLE_ZONES}
for _region, _section in _MUSCLE_ZONES.get("regions", {}).items():
    _list = _load(_section["zoneList"])
    if _list.get("region") != _region:
        raise ValueError(f"{_section['zoneList']}: region is {_list.get('region')!r}, expected {_region!r}")
    ZONE_LISTS[_region] = ZoneList(_region, {z["id"]: z["label"] for z in _list["zones"]}, _list["maxZones"])
    REGION_MUSCLE_ZONES[_region] = {m: frozenset(z) for m, z in _section["muscles"].items()}

ALL_ZONE_LABELS: dict[str, str] = {}
for _zone_list in ZONE_LISTS.values():
    _clash = ALL_ZONE_LABELS.keys() & _zone_list.labels.keys()
    if _clash:
        raise ValueError(f"zone ids used by two regions: {sorted(_clash)}")
    ALL_ZONE_LABELS.update(_zone_list.labels)

for _region, _muscles in REGION_MUSCLE_ZONES.items():
    for _muscle, _zones in _muscles.items():
        _unknown = _zones - ZONE_LISTS[_region].labels.keys()
        if _unknown:
            raise ValueError(f"muscle_pain_zones.json ({_region}): {_muscle} uses unknown zones {sorted(_unknown)}")
if not 0 < STEP <= CAP:
    raise ValueError("muscle_pain_zones.json: need 0 < step <= cap")


def zone_label(zone_id: str) -> str:
    """The label of a zone of any region."""
    return ALL_ZONE_LABELS[zone_id]


def clean_location(movement: Any, region: str = SHOULDER) -> dict[str, Any]:
    """The valid pain location of one movement result, or {} (absent, malformed or not allowed).

    Allowed only for a completed, painful movement. Every id must be in the closed zone list of `region`
    and there are at most that list's maxZones. "unknown" and "not_asked" keep no zones. A bad location is
    dropped here; it never blocks the movement itself.
    """
    zone_list = ZONE_LISTS.get(region)
    if (
        zone_list is None
        or not isinstance(movement, dict)
        or movement.get("painful") is not True
        or movement.get("state") not in COMPLETED_MOVEMENT_STATES
    ):
        return {}
    state, zones = movement.get("painZonesState"), movement.get("painZones")
    if state in NO_ANSWER_STATES:
        return {"painZones": [], "painZonesState": state} if zones in (None, []) else {}
    if (
        state == "answered"
        and isinstance(zones, list)
        and 0 < len(zones) <= zone_list.max_zones
        and all(isinstance(z, str) and z in zone_list.labels for z in zones)
    ):
        return {"painZones": list(dict.fromkeys(zones)), "painZonesState": "answered"}
    return {}


def reported_zones(results: list[dict[str, Any]]) -> list[str]:
    """Every zone the patient reported across their movements, once each, in the order given."""
    seen: dict[str, None] = {}
    for r in results:
        if r.get("painZonesState") == "answered":
            for z in r.get("painZones") or []:
                seen.setdefault(z)
    return list(seen)


def location_bonus(muscle_id: str, zones: list[str], region: str = SHOULDER) -> tuple[float, list[str]]:
    """(bonus, matched zones). Zero when no zones were reported or none match: unknown never lowers a muscle."""
    typical = REGION_MUSCLE_ZONES.get(region, {}).get(muscle_id, ())
    matched = [z for z in zones if z in typical]
    return (min(CAP, STEP * len(matched)) if matched else 0.0), matched
