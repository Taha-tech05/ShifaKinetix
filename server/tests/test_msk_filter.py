import dataclasses
import json

import pytest

from app.rag import sources
from app.rag.loaders import load_medrag_jsonl
from app.rag.msk_filter import (
    MskClassifier,
    clean_title,
    load_msk_keywords,
    official_terms,
)


@pytest.fixture
def all_msk():
    return MskClassifier(region=None)


@pytest.fixture
def shoulder():
    return MskClassifier(region="shoulder")


# --- layer 1 is built from the ICD titles ---

def test_clean_title_strips_icd_boilerplate():
    assert clean_title("Other and unspecified arthropathy") == "arthropathy"
    assert clean_title("Systemic lupus erythematosus (SLE)") == "systemic lupus erythematosus sle"
    assert clean_title("Other joint disorder, not elsewhere classified") == "joint disorder"


def test_official_terms_cover_icd_titles_and_skip_abbreviations():
    terms = official_terms()
    assert {"gout", "scoliosis", "osteoarthritis of knee", "shoulder lesions"} <= set(terms)
    assert not any("oth and unsp" in t for t in terms)  # ICD abbreviation never seen in text


def test_all_three_layers_are_loaded():
    assert set(load_msk_keywords()["layers"]) == {"official", "clinical", "colloquial"}


# --- stage 1: drop everything that is not MSK ---

@pytest.mark.parametrize("text", [
    "Malaria causes fever and chills after a mosquito bite.",
    "Type 2 diabetes mellitus raises HbA1c and risk of retinopathy.",
    "The basal ganglion controls voluntary movement.",
    "Myocardial infarction presents with crushing chest pain.",
])
def test_non_msk_text_is_dropped(all_msk, text):
    assert not all_msk.keep(all_msk.classify(text))


@pytest.mark.parametrize("text", [
    "Osteoarthritis of knee causes pain on stairs.",           # official layer
    "Sciatica radiates down the leg.",                          # clinical layer
    "Tennis elbow follows repetitive wrist extension.",         # colloquial layer
    "A ganglion cyst on the wrist is a lump near the tendon sheath.",  # resolved ambiguous term
])
def test_msk_text_is_kept(all_msk, text):
    c = all_msk.classify(text)
    assert all_msk.keep(c) and c.region is None


def test_gout_is_not_matched_inside_other_words(all_msk):
    assert not all_msk.keep(all_msk.classify("The chef served a ragout with rice."))


# --- stage 2: region on top of MSK ---

def test_region_filter_keeps_shoulder_drops_other_msk(shoulder):
    assert shoulder.keep(shoulder.classify("Adhesive capsulitis limits shoulder rotation."))
    assert not shoulder.keep(shoulder.classify("Osteoarthritis of knee causes pain on stairs."))


def test_shoulder_only_term_counts_as_msk(shoulder):
    # "supraspinatus" is not in the ICD title list but is shoulder by construction
    c = shoulder.classify("The supraspinatus initiates abduction.")
    assert c.is_msk and c.region == "shoulder"


def test_msk_filter_runs_before_region_filter(shoulder):
    c = shoulder.classify("Malaria in the shoulder season.")  # 'shoulder' alone is not a keyword
    assert not shoulder.keep(c)


# --- loaders apply it to a whole corpus ---

def _enable(monkeypatch, key):
    monkeypatch.setitem(sources.SOURCES, key, dataclasses.replace(sources.SOURCES[key], licence_confirmed=True))


def test_loader_drops_non_msk_and_can_keep_all_msk(tmp_path, monkeypatch):
    _enable(monkeypatch, "statpearls")
    f = tmp_path / "s.jsonl"
    rows = [
        {"id": "a", "title": "Rotator cuff", "content": "Supraspinatus tear causes a painful arc."},
        {"id": "b", "title": "Knee", "content": "Osteoarthritis of knee causes stiffness."},
        {"id": "c", "title": "Malaria", "content": "Fever and chills after a mosquito bite."},
    ]
    f.write_text("\n".join(json.dumps(r) for r in rows))

    shoulder_only = [c.chunk_id for c in load_medrag_jsonl(f, "statpearls", region="shoulder")]
    all_msk = {c.chunk_id: c.region for c in load_medrag_jsonl(f, "statpearls", region=None)}

    assert shoulder_only == ["statpearls:a:0"]
    assert all_msk == {"statpearls:a:0": None, "statpearls:b:0": None}  # malaria gone either way


def test_only_region_false_keeps_all_msk_but_tags_region():
    c = MskClassifier(region="shoulder", only_region=False)
    shoulder_c = c.classify("Adhesive capsulitis limits shoulder rotation.")
    knee_c = c.classify("Osteoarthritis of knee causes pain on stairs.")
    malaria_c = c.classify("Malaria causes fever and chills.")
    assert c.keep(shoulder_c) and shoulder_c.region == "shoulder"
    assert c.keep(knee_c) and knee_c.region is None
    assert not c.keep(malaria_c)
