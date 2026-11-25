"""Checks the region narrowing content files (shared/narrowing_<region>.json) written by Person A.

Content rules: every muscle a question names exists; every 3D structure id exists in the
model; every question separates muscles; muscles that no question or movement can tell
apart are a labelled cluster; nothing is called doctor-validated. Synthetic checks only.
"""

import csv
import json
import re
from itertools import combinations

import pytest

from app.gate import SHARED_DIR

ROOT = SHARED_DIR.parent
LABEL = "draft, awaiting clinician review"
FILES = sorted(p for p in SHARED_DIR.glob("narrowing_*.json")
               if p.name not in ("narrowing_shoulder.json", "narrowing_config.json") and not p.name.startswith("narrowing_bank_"))


def model_ids():
    """Structure ids as the app names them: mesh 'x_musclel' becomes 'x_muscle_left'."""
    ids = set()
    with open(ROOT / "docs/model-audit/part1-names.csv", encoding="utf-8") as f:
        for row in csv.reader(f):
            base = re.sub(r"(_Generated_Mesh_From_X3D.*|_grp\d+_\d+)$", "", row[0]) if row else ""
            if base.endswith(("l", "r")):
                ids.add(base[:-1].lower() + ("_left" if base.endswith("l") else "_right"))
            if base:
                ids.add(base.lower())  # midline structures such as the diaphragm have no left or right
    return ids


MODEL = model_ids()


def load(path):
    return json.loads(path.read_text(encoding="utf-8"))


@pytest.fixture(params=FILES, ids=lambda p: p.name)
def doc(request):
    return load(request.param)


def test_there_is_at_least_one_region_file():
    assert FILES


def test_every_item_has_source_and_label(doc):
    assert doc["label"] == LABEL
    for item in doc["questions"] + doc["movements"] + doc["muscles"] + doc["clusters"]:
        assert str(item.get("source", "")).strip()
        assert item["label"] == LABEL
    assert "doctor-validated" not in json.dumps(doc).lower()


def test_questions_name_real_muscles_and_each_one_separates(doc):
    muscles = {m["id"] for m in doc["muscles"]}
    for q in doc["questions"]:
        assert set(q["supports"]) <= muscles, q["questionId"]
        assert q["supports"] and set(q["supports"]) != muscles, f"{q['questionId']} does not separate any muscle"


def test_muscle_matrix_matches_the_questions(doc):
    for m in doc["muscles"]:
        for q in doc["questions"]:
            expected = "yes" if m["id"] in q["supports"] else "no"
            assert m["expectedAnswers"][q["questionId"]] == expected, (m["id"], q["questionId"])
        assert set(m["profile"]) == {mv["id"] for mv in doc["movements"]}


def test_every_structure_id_exists_in_the_3d_model(doc):
    for m in doc["muscles"]:
        for side in ("left", "right"):
            for sid in m["structureIds"][side]:
                assert sid in MODEL, f"{m['id']}: {sid} is not in the model"


def test_muscles_that_cannot_be_separated_are_a_labelled_cluster(doc):
    muscles = {m["id"]: m for m in doc["muscles"]}
    clustered = [set(c["members"]) for c in doc["clusters"]]
    for c in doc["clusters"]:
        assert set(c["members"]) <= set(muscles) and len(c["members"]) >= 2

    def signature(m):
        return json.dumps([m["expectedAnswers"], {k: v["expect"] for k, v in m["profile"].items()}], sort_keys=True)

    for a, b in combinations(muscles, 2):
        if signature(muscles[a]) == signature(muscles[b]):
            assert any({a, b} <= group for group in clustered), f"{a} and {b} cannot be told apart and need a cluster"


def test_visceral_mimics_are_flagged_explicitly(doc):
    for m in doc["muscles"]:
        assert isinstance(m["visceralMimic"], bool)
        if m["visceralMimic"]:
            assert m["routeToDoctor"] is True and m["visceralReason"].strip()


VISCERAL_REGIONS = {
    "chest": {"diaphragm", "external_intercostals", "internal_intercostals", "innermost_intercostals"},
    "abdomen": {"rectus_abdominis", "external_oblique", "internal_oblique", "transversus_abdominis"},
    "head": {"temporalis", "frontalis", "corrugator_supercilii", "orbicularis_oculi", "occipitalis"},
}


def test_regions_with_visceral_mimics_route_them_to_a_doctor(doc):
    required = VISCERAL_REGIONS.get(doc["region"])
    if required:
        flagged = {m["id"] for m in doc["muscles"] if m["visceralMimic"]}
        assert required <= flagged


def test_nerve_tests_are_sourced_and_not_muscle_movements(doc):
    for t in doc.get("nerveTests", []):
        assert t["source"].strip() and t["label"] == LABEL
        assert t["id"] not in {mv["id"] for mv in doc["movements"]}
        assert t["sources"] and t["openItems"].strip()


def test_movements_are_honest_adaptations(doc):
    for mv in doc["movements"]:
        assert mv["adaptation"].strip()
        assert set(mv["positiveWhen"]) <= {"painful", "weak", "unableToDo"}
