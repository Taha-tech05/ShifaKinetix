"""Optional pain location on Mode B movement results. Draft, awaiting clinician review.

See docs/pain-location-format.md. A movement result may carry:

    "painZones": ["front_shoulder", ...], "painZonesState": "answered" | "unknown"

It is read only after a Pain answer. It is never a safety input: the gate ignores it,
and it only refines the ranking of muscles narrowing already chose (narrowing.py).
Content (zone ids, which muscle hurts where) is owned by Taha and Zaid, not hard-coded here.
"""

import json
from typing import Any

from app.gate import SHARED_DIR
from app.session_gate import COMPLETED_MOVEMENT_STATES


def _load(filename: str) -> dict[str, Any]:
    with open(SHARED_DIR / filename, encoding="utf-8") as f:
        return json.load(f)


_ZONES = _load("pain_zones_shoulder.json")
ZONE_LABELS: dict[str, str] = {z["id"]: z["label"] for z in _ZONES["zones"]}
MAX_ZONES: int = _ZONES["maxZones"]

_MUSCLE_ZONES = _load("muscle_pain_zones.json")
STEP: float = _MUSCLE_ZONES["scoring"]["step"]
CAP: float = _MUSCLE_ZONES["scoring"]["cap"]
MUSCLE_ZONES: dict[str, frozenset[str]] = {m: frozenset(z) for m, z in _MUSCLE_ZONES["muscles"].items()}

for _muscle, _zones in MUSCLE_ZONES.items():
    _unknown = _zones - ZONE_LABELS.keys()
    if _unknown:
        raise ValueError(f"muscle_pain_zones.json: {_muscle} uses unknown zones {sorted(_unknown)}")
if not 0 < STEP <= CAP:
    raise ValueError("muscle_pain_zones.json: need 0 < step <= cap")


def clean_location(movement: Any) -> dict[str, Any]:
    """The valid pain location of one movement result, or {} (absent, malformed or not allowed).

    Allowed only for a completed, painful movement. Every id must be in the closed zone list
    and there are at most MAX_ZONES. "unknown" keeps no zones. A bad location is dropped here;
    it never blocks the movement itself.
    """
    if (
        not isinstance(movement, dict)
        or movement.get("painful") is not True
        or movement.get("state") not in COMPLETED_MOVEMENT_STATES
    ):
        return {}
    state, zones = movement.get("painZonesState"), movement.get("painZones")
    if state == "unknown":
        return {"painZones": [], "painZonesState": "unknown"} if zones in (None, []) else {}
    if (
        state == "answered"
        and isinstance(zones, list)
        and 0 < len(zones) <= MAX_ZONES
        and all(isinstance(z, str) and z in ZONE_LABELS for z in zones)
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


def location_bonus(muscle_id: str, zones: list[str]) -> tuple[float, list[str]]:
    """(bonus, matched zones). Zero when no zones were reported or none match: unknown never lowers a muscle."""
    matched = [z for z in zones if z in MUSCLE_ZONES.get(muscle_id, ())]
    return (min(CAP, STEP * len(matched)) if matched else 0.0), matched
