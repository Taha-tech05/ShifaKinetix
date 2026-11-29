"""Movement-based narrowing. Draft, awaiting clinician review.

Movement results go in; 1 to 3 "muscles that may be involved" come out, or one
labelled cluster when muscles cannot be told apart. Deterministic code only: no
LLM. An unknown movement adds nothing to a muscle's score but stays in the
denominator, so "not sure" lowers confidence and never counts as "no pain".
"""

import json
import re
from dataclasses import dataclass
from typing import Any

from app.gate import SHARED_DIR
from app.pain_zones import (
    CAP,
    MUSCLE_ZONES,
    REGION_MUSCLE_ZONES,
    SHOULDER,
    location_bonus,
    reported_zones,
    zone_label,
)

with open(SHARED_DIR / "narrowing_shoulder.json", encoding="utf-8") as _f:
    SPEC: dict[str, Any] = json.load(_f)

MOVEMENTS: dict[str, dict[str, Any]] = {m["id"]: m for m in SPEC["movements"]}
MUSCLES: list[dict[str, Any]] = SPEC["muscles"]
CLUSTERS: list[dict[str, Any]] = SPEC["clusters"]
MIN_CONFIDENCE: float = SPEC["scoring"]["minConfidence"]
CLUSTER_MARGIN: float = SPEC["scoring"]["clusterMargin"]
MAX_CANDIDATES: int = SPEC["scoring"]["maxCandidates"]
CONTENT_VERSION: str = SPEC["contentVersion"]

_FLAGS = ("painful", "weak", "unableToDo")


@dataclass(frozen=True)
class RegionSpec:
    """One region's narrowing content. Every region uses the same scoring code."""

    region: str
    movements: dict[str, dict[str, Any]]
    muscles: list[dict[str, Any]]
    clusters: list[dict[str, Any]]
    min_confidence: float
    cluster_margin: float
    max_candidates: int


def _region_spec(region: str, spec: dict[str, Any]) -> RegionSpec:
    scoring = spec["scoring"]
    return RegionSpec(region, {m["id"]: m for m in spec["movements"]}, spec["muscles"], spec["clusters"],
                      scoring["minConfidence"], scoring["clusterMargin"], scoring["maxCandidates"])


#: Regions that have a narrowing file. The shoulder uses the module-level names above; the others are read from
#: shared/narrowing_<region>.json. A region missing here has no movement narrowing yet.
SPECS: dict[str, RegionSpec] = {SHOULDER: _region_spec(SHOULDER, SPEC)}
for _path in sorted(SHARED_DIR.glob("narrowing_*.json")):
    with open(_path, encoding="utf-8") as _f:
        _data = json.load(_f)
    if _data.get("region") and all(k in _data for k in ("movements", "muscles", "clusters", "scoring")):
        SPECS[_data["region"]] = _region_spec(_data["region"], _data)


#: Regions whose patients may be asked to do a guided movement. The same rule as the phone (mobile/src/movement/regionMovements.ts):
#: no self-performed movement for any other region (docs/pending.md DEC-1; neck, chest, abdomen and head never). Adding a region here
#: is a safety change, not a data edit.
PATIENT_MOVEMENT_REGIONS = frozenset({SHOULDER, "knee", "ankle", "lumbar"})
_NEVER_ASKED = re.compile(r"straight.?leg", re.IGNORECASE)  # an examiner's test, never self-performed


def patient_movements(region: str) -> tuple[str, ...]:
    """Ids of the movements a patient of this region may be ASKED to do, in order. Fail closed: any other region has none.

    This is only about asking. Scoring and report code still reads every movement of the narrowing file.
    """
    spec = SPECS.get(region) if region in PATIENT_MOVEMENT_REGIONS else None
    if spec is None:
        return ()
    if region == SHOULDER:  # the six animated shoulder movements, in the order of the file
        return tuple(i for i in spec.movements if not _NEVER_ASKED.search(i))
    offered = [m for m in spec.movements.values()
               if m.get("inPatientFlow") is True and isinstance(m.get("order"), int)
               and (m.get("selfPerform") or {}).get("proposal") != "doctor_to_confirm" and not _NEVER_ASKED.search(m["id"])]
    return tuple(m["id"] for m in sorted(offered, key=lambda m: m["order"]))


def spec_for(region: str) -> RegionSpec:
    if not isinstance(region, str) or region not in SPECS:
        raise ValueError(f"no narrowing content for region {region!r}")
    return SPECS[region]


# Pain location (docs/pain-location-format.md) may only refine; it must never overturn a clear lead.
for _spec in SPECS.values():
    if CAP >= _spec.cluster_margin:
        raise ValueError(f"pain location cap {CAP} must stay below clusterMargin {_spec.cluster_margin} ({_spec.region})")
for _region, _zones in REGION_MUSCLE_ZONES.items():
    _unknown_muscles = set(_zones) - {m["id"] for m in spec_for(_region).muscles}
    if _unknown_muscles:
        raise ValueError(f"muscle_pain_zones.json ({_region}) lists unknown muscles {sorted(_unknown_muscles)}")
assert MUSCLE_ZONES is REGION_MUSCLE_ZONES[SHOULDER]


def _validate(results: Any, region: str = SHOULDER) -> None:
    movements = spec_for(region).movements
    if not isinstance(results, list):
        raise TypeError("movement results must be a list")
    seen = set()
    for r in results:
        if not isinstance(r, dict):
            raise TypeError("movement result must be an object")
        movement_id = r.get("movementId")
        if not isinstance(movement_id, str) or movement_id not in movements:
            raise ValueError(f"unknown movementId: {movement_id!r}")
        if movement_id in seen:
            raise ValueError(f"duplicate movementId: {movement_id}")
        seen.add(movement_id)
        if r.get("state") not in ("answered", "unknown"):
            raise ValueError(f"{movement_id}: state must be 'answered' or 'unknown'")
        if r["state"] == "answered" and not all(isinstance(r.get(k), bool) for k in _FLAGS):
            raise ValueError(f"{movement_id}: painful, weak and unableToDo must be true or false")
        angle = r.get("measuredAngle")
        if angle is not None and (isinstance(angle, bool) or not isinstance(angle, (int, float))):
            raise ValueError(f"{movement_id}: measuredAngle must be a number or null")


def _observed(results: list[dict[str, Any]], region: str = SHOULDER) -> dict[str, bool]:
    """Movement id -> was it positive. Unknown movements are left out."""
    movements = spec_for(region).movements
    return {
        r["movementId"]: any(r[flag] for flag in movements[r["movementId"]]["positiveWhen"])
        for r in results
        if r["state"] == "answered"
    }


def observed_movements(results: list[dict[str, Any]], region: str = SHOULDER) -> dict[str, bool]:
    """Checked movement results as movement id -> positive. Unknown movements are left out."""
    _validate(results, region)
    return _observed(results, region)


def score_muscles(results: list[dict[str, Any]], region: str = SHOULDER) -> list[dict[str, Any]]:
    """Score every muscle, best first. Ties are alphabetical so results are reproducible."""
    _validate(results, region)
    observed = _observed(results, region)
    scored = []
    for muscle in spec_for(region).muscles:
        matched, unmatched, unknown = [], [], []
        matched_weight = total_weight = 0
        positive_match = False
        for movement_id, expected in muscle["profile"].items():
            total_weight += expected["w"]
            if movement_id not in observed:
                unknown.append(movement_id)
            elif observed[movement_id] == expected["expect"]:
                matched.append(movement_id)
                matched_weight += expected["w"]
                positive_match = positive_match or expected["expect"]
            else:
                unmatched.append(movement_id)
        scored.append(
            {
                "muscleId": muscle["id"],
                "score": matched_weight / total_weight,
                "positiveMatch": positive_match,
                "matched": matched,
                "unmatched": unmatched,
                "unknown": unknown,
            }
        )
    return sorted(scored, key=lambda s: (-s["score"], s["muscleId"]))


def _same_on_tested(a: str, b: str, tested: set[str], region: str = SHOULDER) -> bool:
    profiles = {m["id"]: m["profile"] for m in spec_for(region).muscles}

    def expected(muscle_id):
        return {mv: profiles[muscle_id].get(mv, {}).get("expect") for mv in tested}

    return expected(a) == expected(b)


def _cluster_label(members: list[str], region: str = SHOULDER) -> str | None:
    """Smallest declared cluster that contains every member."""
    fitting = [c for c in spec_for(region).clusters if set(members) <= set(c["members"])]
    return min(fitting, key=lambda c: len(c["members"]))["id"] if fitting else None


def _reason(item: dict[str, Any], cluster_note: str = "") -> str:
    def part(name):
        return f"{name}: {', '.join(item[name]) or 'none'}"

    return f"{cluster_note}{part('matched')}; {part('unmatched')}; {part('unknown')}."


def narrow(results: list[dict[str, Any]], region: str = SHOULDER) -> dict[str, Any]:
    """Return the agreed narrowing output: {candidates: [{muscleId, confidence, reason}], cluster}.

    `region` picks the narrowing content (default: the shoulder). An unknown region raises ValueError.

    A muscle is a candidate only if at least one movement it is expected to
    provoke was positive, and its confidence reaches the minimum. With nothing
    positive (or everything unknown) the candidate list is empty.
    """
    spec = spec_for(region)
    scored = score_muscles(results, region)
    tested = set(_observed(results, region))
    eligible = [s for s in scored if s["positiveMatch"] and s["score"] >= spec.min_confidence]
    if not eligible:
        return {"candidates": [], "cluster": False}

    top = eligible[0]
    group = [top] + [
        s
        for s in eligible[1:]
        if top["score"] - s["score"] < spec.cluster_margin
        or _same_on_tested(top["muscleId"], s["muscleId"], tested, region)
    ]
    cluster = len(group) > 1
    chosen = (group if cluster else eligible)[: spec.max_candidates]

    note = ""
    if cluster:
        label = _cluster_label([s["muscleId"] for s in chosen], region)
        note = f"Cannot be separated by the movements tested ({label or 'unlabelled group'}). "

    # Pain location: a small capped bonus AFTER the ratio, only for muscles already chosen above.
    # Candidates and clusters were decided on movement scores alone, so location only re-orders
    # them. Absent or unknown location adds exactly zero, so it never counts as a "no".
    zones = reported_zones(results)
    bonuses = {s["muscleId"]: location_bonus(s["muscleId"], zones, region) for s in chosen}
    if any(bonus for bonus, _ in bonuses.values()):
        chosen = sorted(chosen, key=lambda s: (-(s["score"] + bonuses[s["muscleId"]][0]), s["muscleId"]))

    candidates = []
    for s in chosen:
        bonus, matched = bonuses[s["muscleId"]]
        reason = _reason(s, note)
        if bonus:
            reason += f" Pain location fits: {', '.join(zone_label(z) for z in matched)}."
        candidates.append({"muscleId": s["muscleId"], "confidence": round(min(1.0, s["score"] + bonus), 2), "reason": reason})
    return {"candidates": candidates, "cluster": cluster}
