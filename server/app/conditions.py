"""Condition tables, one per region. Draft, awaiting clinician review.

Loads and checks server/data/conditions_<region>.json. A table is doctor-only content: it lives on the server and is never
sent to a patient. A broken table stops the server at start-up instead of producing a wrong ranking later.

A region without a table has NO table: `conditions_for(region)` is None and the ranking returns an empty differential. It never
falls back to another region's conditions (a knee intake must never be ranked against shoulder conditions).

Each table is checked against ITS region: question ids against that region's bank, movement ids against that region's narrowing
content, and sub-region ids against the sub-regions that region declares.
"""

import json
from pathlib import Path
from typing import Any

from app.gate import bank_for
from app.narrowing import SPECS

DATA_DIR = Path(__file__).resolve().parents[1] / "data"
LABEL = "draft, awaiting clinician review"
SHOULDER_SUBREGIONS = ("front", "back", "top")
REGIONS = SHOULDER_SUBREGIONS  # the shoulder's sub-regions, under the name older code and tests use
FEATURE_KINDS = ("q", "movement", "region")
SHOULDER_NAME = "shoulder"


class ConditionTableError(ValueError):
    pass


def feature_kind(feature: dict[str, Any]) -> str:
    """Which of q / movement / region this feature refers to."""
    kinds = [k for k in FEATURE_KINDS if k in feature]
    if len(kinds) != 1:
        raise ConditionTableError(f"feature needs exactly one of {FEATURE_KINDS}: {feature}")
    return kinds[0]


def sub_regions_of(region: str, table: dict[str, Any] | None = None) -> tuple[str, ...]:
    """The sub-region ids a region's `region` features may name. The shoulder's are fixed; another region declares them in
    its table (`subRegions`) and has none until its region map exists."""
    if region == SHOULDER_NAME:
        return SHOULDER_SUBREGIONS
    declared = (table if table is not None else TABLES.get(region, {})).get("subRegions", ())
    return tuple(declared) if isinstance(declared, list) and all(isinstance(s, str) for s in declared) else ()


def _check_feature(condition_id: str, feature: Any, region: str, table: dict[str, Any]) -> None:
    if not isinstance(feature, dict):
        raise ConditionTableError(f"{condition_id}: feature must be an object")
    bank = bank_for(region)
    kind = feature_kind(feature)
    target, expect, weight = feature[kind], feature.get("expect"), feature.get("w")
    where = f"{condition_id}/{target}"
    if isinstance(weight, bool) or not isinstance(weight, int) or weight < 1:
        raise ConditionTableError(f"{where}: w must be a whole number of 1 or more")
    if not isinstance(feature.get("defining", False), bool):
        raise ConditionTableError(f"{where}: defining must be true or false")
    if kind == "q":
        question = bank.by_id.get(target) if bank is not None else None
        if question is None:
            raise ConditionTableError(f"{where}: unknown question id")
        if question["type"] == "yesno" and not isinstance(expect, bool):
            raise ConditionTableError(f"{where}: expect must be true or false")
        if question["type"] == "choice" and expect not in [o["value"] for o in question["options"]]:
            raise ConditionTableError(f"{where}: expect must be one of the question's options")
        if question["type"] not in ("yesno", "choice"):
            raise ConditionTableError(f"{where}: only yes/no and choice questions can be features")
        if feature.get("defining") and question.get("tier") == "context":
            raise ConditionTableError(f"{where}: a defining feature must be a safety question the check can ask")
    else:
        spec = SPECS.get(region)
        known = (spec.movements if spec is not None else {}) if kind == "movement" else sub_regions_of(region, table)
        if target not in known:
            raise ConditionTableError(f"{where}: unknown {kind}")
        if not isinstance(expect, bool):
            raise ConditionTableError(f"{where}: expect must be true or false")
        if feature.get("defining"):
            raise ConditionTableError(f"{where}: only question features can be defining")


def validate(table: Any, region: str = SHOULDER_NAME) -> list[dict[str, Any]]:
    """Return the condition list, or raise ConditionTableError naming the first problem."""
    if bank_for(region) is None:
        raise ConditionTableError(f"no safety bank for region {region!r}")
    if isinstance(table, dict) and "region" in table and table["region"] != region:
        raise ConditionTableError(f"the table says it is for {table['region']!r}, not {region!r}")
    conditions = table.get("conditions") if isinstance(table, dict) else None
    if not isinstance(conditions, list) or not 6 <= len(conditions) <= 8:
        raise ConditionTableError("table must list 6 to 8 conditions")
    seen = set()
    for condition in conditions:
        condition_id = condition.get("id") if isinstance(condition, dict) else None
        if not isinstance(condition_id, str) or not condition_id:
            raise ConditionTableError("every condition needs an id")
        if condition_id in seen:
            raise ConditionTableError(f"{condition_id}: duplicate id")
        seen.add(condition_id)
        if not str(condition.get("name", "")).strip():
            raise ConditionTableError(f"{condition_id}: missing name")
        if not str(condition.get("source", "")).strip():
            raise ConditionTableError(f"{condition_id}: missing source")
        if condition.get("label") != LABEL:
            raise ConditionTableError(f"{condition_id}: label must be '{LABEL}'")
        if not isinstance(condition.get("danger"), bool):
            raise ConditionTableError(f"{condition_id}: danger must be true or false")
        features = condition.get("features")
        if not isinstance(features, list) or not features:
            raise ConditionTableError(f"{condition_id}: needs at least one feature")
        for feature in features:
            _check_feature(condition_id, feature, region, table)
        targets = [(feature_kind(f), f[feature_kind(f)]) for f in features]
        if len(set(targets)) != len(targets):
            raise ConditionTableError(f"{condition_id}: the same feature is listed twice")
        if condition["danger"] and not any(f.get("defining") for f in features):
            raise ConditionTableError(f"{condition_id}: a danger condition needs a defining feature")
    return conditions


def load_conditions(path: Path | None = None, region: str = SHOULDER_NAME) -> list[dict[str, Any]]:
    with open(path or DATA_DIR / f"conditions_{region}.json", encoding="utf-8") as f:
        return validate(json.load(f), region)


# Every conditions_<region>.json in server/data, each checked against its own region at start-up.
TABLES: dict[str, dict[str, Any]] = {}
_VALID: dict[str, list[dict[str, Any]]] = {}
for _path in sorted(DATA_DIR.glob("conditions_*.json")):
    _region = _path.stem.removeprefix("conditions_")
    with open(_path, encoding="utf-8") as _f:
        TABLES[_region] = json.load(_f)
    _VALID[_region] = validate(TABLES[_region], _region)


def conditions_for(region: Any) -> list[dict[str, Any]] | None:
    """The checked condition list of a region, or None when that region has no table (never another region's)."""
    return _VALID.get(region) if isinstance(region, str) else None


TABLE: dict[str, Any] = TABLES[SHOULDER_NAME]
CONDITIONS: list[dict[str, Any]] = _VALID[SHOULDER_NAME]
CONTENT_VERSION: str = TABLE["contentVersion"]
