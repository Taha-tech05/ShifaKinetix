"""The condition tables of every region except the shoulder (Z4): provisional drafts written while the doctor was unavailable
(docs/provisional-until-doctor.md). The doctor has not seen them."""
import json

import pytest

from app.conditions import DATA_DIR, conditions_for
from app.gate import BANKS

LABEL = "draft, awaiting clinician review"
REGIONS = sorted(r for r in BANKS if r != "shoulder")
ROOT = DATA_DIR.parent.parent


def table(region):
    return json.loads((DATA_DIR / f"conditions_{region}.json").read_text(encoding="utf-8"))


@pytest.fixture(params=REGIONS)
def region(request):
    return request.param


def test_every_region_has_a_table_checked_against_its_own_bank(region):
    rows = conditions_for(region)
    assert rows is not None and 6 <= len(rows) <= 8
    assert table(region)["region"] == region


def test_every_row_is_a_labelled_provisional_draft_with_a_listed_source(region):
    listed = {s if isinstance(s, str) else s.get("url") for s in
              json.loads((ROOT / "shared" / "clinical_sources.json").read_text(encoding="utf-8"))["sources"]}
    for c in table(region)["conditions"]:
        assert c["label"] == LABEL and "doctor to confirm" in c["provisional"], c["id"]
        assert c["source"] in listed, c["id"]


def test_no_table_calls_itself_reviewed(region):
    text = json.dumps(table(region)).lower()
    assert "approved" not in text and "validated" not in text and "clinician reviewed" not in text


def test_every_table_has_danger_conditions_and_each_has_a_defining_red_flag_question(region):
    rows = table(region)["conditions"]
    danger = [c for c in rows if c["danger"]]
    assert 3 <= len(danger) <= 7 and len(danger) < len(rows), "some danger and some ordinary conditions"
    for c in danger:
        assert any(f.get("defining") and "q" in f for f in c["features"]), c["id"]


def test_the_declared_sub_regions_are_the_region_map_ids(region):
    ids = [s["id"] for s in json.loads((ROOT / f"mobile/src/regions/data/regions_{region}.json").read_text(encoding="utf-8"))["subRegions"]]
    assert table(region)["subRegions"] == ids


def test_the_chest_abdomen_and_head_tables_name_the_non_musculoskeletal_causes():
    ids = {r: {c["id"] for c in table(r)["conditions"]} for r in ("chest", "abdomen", "head")}
    assert {"acute_coronary_syndrome", "pulmonary_embolism", "aortic_dissection", "pneumothorax"} <= ids["chest"]
    assert {"appendicitis", "bowel_obstruction", "gut_bleeding", "aortic_aneurysm", "trapped_hernia"} <= ids["abdomen"]
    assert {"stroke", "meningitis", "head_injury_complication", "giant_cell_arteritis", "jaw_pain_from_the_heart"} <= ids["head"]


def test_the_lower_back_table_has_the_cauda_equina_infection_and_cancer_conditions():
    ids = {c["id"] for c in table("lumbar")["conditions"] if c["danger"]}
    assert {"cauda_equina_syndrome", "spinal_infection", "spinal_tumour_or_cancer"} <= ids


def test_the_neck_table_has_the_blood_vessel_tear_condition():
    assert "neck_artery_tear_or_stroke" in {c["id"] for c in table("neck")["conditions"] if c["danger"]}
