"""The phone's question banks for knee, ankle and lumbar (Z5): same shape as the shoulder banks, content kept in step with the region files."""
import json

import pytest

from app.gate import SHARED_DIR

LABEL = "draft, awaiting clinician review"
REGIONS = ["knee", "ankle", "lumbar", "neck", "hip", "elbow", "wrist", "chest", "abdomen", "calf", "forearm", "head"]
NO_SELF_TESTS = ["neck", "chest", "abdomen", "head"]
LANGS = ("en", "ur", "roman")
CATEGORIES = {"MUSCLE_TENDON", "JOINT_CAPSULE", "BONE", "NERVE_NECK"}


def load(name):
    return json.loads((SHARED_DIR / name).read_text(encoding="utf-8"))


@pytest.fixture(params=REGIONS)
def region(request):
    return request.param


def test_narrowing_bank_has_the_region_questions_in_three_languages(region):
    bank, spec = load(f"narrowing_bank_{region}.json"), load(f"narrowing_{region}.json")
    assert bank["label"] == LABEL and bank["region"] == region
    assert [q["questionId"] for q in bank["questions"]] == [q["questionId"] for q in spec["questions"]]
    for q, src in zip(bank["questions"], spec["questions"]):
        assert q["label"] == LABEL and q["source"] == src["source"] and q["supports"] == src["supports"]
        assert q.get("sourceWording", q["text"]["en"]) == src["text"]["en"]
        for lang in LANGS:
            assert q["text"][lang].strip() and q["why"][lang].strip()


def test_supports_name_muscles_of_the_region(region):
    bank, spec = load(f"narrowing_bank_{region}.json"), load(f"narrowing_{region}.json")
    known = {m["id"] for m in spec["muscles"]}
    for q in bank["questions"]:
        assert q["supports"] and set(q["supports"]) <= known, q["questionId"]


def test_structure_bank_is_one_idea_per_question_with_known_categories(region):
    bank = load(f"structure_type_bank_{region}.json")
    assert bank["label"] == LABEL and bank["region"] == region
    assert set(bank["categories"]) == CATEGORIES | {"UNCLEAR"}
    ids = [q["questionId"] for q in bank["questions"]]
    assert len(ids) == len(set(ids)) and [q["order"] for q in bank["questions"]] == list(range(1, len(ids) + 1))
    for q in bank["questions"]:
        assert q["label"] == LABEL and "doctor to confirm" in q["source"]
        assert set(q["yes"]) <= CATEGORIES and set(q["no"]) <= CATEGORIES
        for lang in LANGS:
            assert q["text"][lang].strip()


def test_structure_questions_have_no_shoulder_wording(region):
    for q in load(f"structure_type_bank_{region}.json")["questions"]:
        assert not {"shoulder"} & set(q["text"]["en"].lower().replace("?", "").split()), q["questionId"]


def test_banks_say_the_urdu_is_not_reviewed(region):
    for name in (f"narrowing_bank_{region}.json", f"structure_type_bank_{region}.json"):
        assert "native speaker" in load(name)["note"]


@pytest.mark.parametrize("region", NO_SELF_TESTS)
def test_no_self_test_regions_never_ask_the_patient_to_perform_a_movement(region):
    """Hard rule: no self-performed movements for the neck, chest, abdomen and head or jaw. A question that told the patient to do something
    is asked as what they noticed, and the original wording is kept."""
    bank = load(f"narrowing_bank_{region}.json")
    changed = [q for q in bank["questions"] if "sourceWording" in q]
    assert "never asks the patient to perform a movement" in bank["note"]
    for q in bank["questions"]:
        en = q["text"]["en"].lower()
        assert "against" not in en and "clench" not in en and "try " not in en, q["questionId"]
    for q in changed:
        assert q["text"]["en"].startswith("Have you noticed"), q["questionId"]
        assert q["sourceWording"] != q["text"]["en"]
    assert changed, "at least one question needed rewording in this region"


@pytest.mark.parametrize("region", [r for r in REGIONS if r not in NO_SELF_TESTS])
def test_other_regions_keep_the_region_file_wording(region):
    assert not [q for q in load(f"narrowing_bank_{region}.json")["questions"] if "sourceWording" in q]
