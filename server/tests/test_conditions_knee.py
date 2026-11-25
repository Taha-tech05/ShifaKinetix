"""The knee condition table (Z4): a provisional draft written while the doctor was unavailable (docs/provisional-until-doctor.md)."""
import json

from app import conditions
from app.conditions import DATA_DIR, conditions_for

LABEL = "draft, awaiting clinician review"


def table():
    return json.loads((DATA_DIR / "conditions_knee.json").read_text(encoding="utf-8"))


def test_the_knee_table_is_loaded_and_checked_against_the_knee_bank():
    rows = conditions_for("knee")
    assert rows is not None and 6 <= len(rows) <= 8
    assert conditions_for("shoulder") is conditions.CONDITIONS


def test_every_row_is_a_labelled_provisional_draft_with_a_source_from_the_source_list():
    sources = {s if isinstance(s, str) else s.get("url") for s in
               json.loads((DATA_DIR.parent.parent / "shared" / "clinical_sources.json").read_text(encoding="utf-8"))["sources"]}
    for c in table()["conditions"]:
        assert c["label"] == LABEL and "doctor to confirm" in c["provisional"]
        assert c["source"] in sources, c["id"]


def test_the_table_does_not_call_itself_reviewed():
    text = json.dumps(table()).lower()
    assert "approved" not in text and "validated" not in text


def test_the_three_danger_conditions_are_there_and_each_has_a_defining_red_flag_question():
    rows = {c["id"]: c for c in table()["conditions"]}
    danger = {i for i, c in rows.items() if c["danger"]}
    assert danger == {"fracture_or_dislocation", "septic_arthritis", "deep_vein_thrombosis"}
    for i in danger:
        assert any(f.get("defining") for f in rows[i]["features"]), i


def test_the_declared_sub_regions_are_the_knee_map_ids():
    ids = [s["id"] for s in json.loads((DATA_DIR.parent.parent / "mobile/src/regions/data/regions_knee.json").read_text(encoding="utf-8"))["subRegions"]]
    assert table()["subRegions"] == ids
