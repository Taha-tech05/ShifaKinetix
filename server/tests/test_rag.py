import dataclasses
import json

import pytest

from app.rag import sources
from app.rag.chunking import Chunk, chunk_text
from app.rag.keywords import load_keywords, match_text
from app.rag.loaders import build_index_input, load_ddxplus_cases, load_medrag_jsonl
from app.rag.priors import break_tie, load_priors
from app.rag.sources import SourceNotAllowed, require


@pytest.fixture
def kw():
    return load_keywords("shoulder")


def _enable(monkeypatch, key):
    monkeypatch.setitem(sources.SOURCES, key, dataclasses.replace(sources.SOURCES[key], licence_confirmed=True))

# --- licence and role rules ---

def test_unconfirmed_corpora_are_disabled_by_default():
    with pytest.raises(SourceNotAllowed):
        require("textbooks", "retrieval")  # licence still unknown


def test_statpearls_is_enabled_but_its_nc_nd_terms_are_recorded():
    src = require("statpearls", "retrieval")
    assert "CC BY-NC-ND 4.0" in src.licence
    assert "StatPearls" in src.citation  # attribution travels with the source


def test_ddxplus_is_never_retrievable():
    with pytest.raises(SourceNotAllowed):
        require("ddxplus", "retrieval")
    with pytest.raises(SourceNotAllowed):
        build_index_input([Chunk("x", "text", "ddxplus")])


def test_gbd_is_prior_only():
    with pytest.raises(SourceNotAllowed):
        require("gbd_pakistan", "retrieval")


# --- keyword filter ---

def test_three_layers_match(kw):
    m = match_text("Frozen shoulder with kandhe mein dard and adhesive capsulitis", kw)
    assert set(m.layers) == {"official", "clinical", "colloquial"}


def test_ganglion_alone_does_not_match(kw):
    m = match_text("The basal ganglion controls movement.", kw)
    assert not m.matched
    assert m.ambiguous == {"ganglion": False}


def test_ganglion_cyst_context_agrees_but_still_not_shoulder(kw):
    m = match_text("A ganglion cyst on the wrist is a lump near the tendon.", kw)
    assert m.ambiguous == {"ganglion": True}
    assert not m.matched


def test_no_partial_word_match(kw):
    assert not match_text("deltoids", kw).layers.get("clinical")


# --- chunking ---

def test_chunk_overlap_and_coverage():
    words = [f"w{i}" for i in range(500)]
    chunks = chunk_text(" ".join(words), max_words=100, overlap=20)
    assert chunks[0].split()[-20:] == chunks[1].split()[:20]
    assert chunks[-1].split()[-1] == "w499"


def test_chunk_rejects_bad_overlap():
    with pytest.raises(ValueError):
        chunk_text("a b c", max_words=5, overlap=5)


# --- loaders ---

def test_medrag_loader_blocked_until_licence_confirmed(tmp_path):
    f = tmp_path / "t.jsonl"
    f.write_text(json.dumps({"id": "1", "title": "t", "content": "frozen shoulder"}))
    with pytest.raises(SourceNotAllowed):
        list(load_medrag_jsonl(f, "textbooks"))


def test_medrag_loader_keeps_only_shoulder_chunks(tmp_path, monkeypatch):
    _enable(monkeypatch, "statpearls")
    f = tmp_path / "s.jsonl"
    f.write_text(
        json.dumps({"id": "a", "title": "Rotator cuff", "content": "Supraspinatus tear causes painful arc."}) + "\n"
        + json.dumps({"id": "b", "title": "Malaria", "content": "Fever and chills after mosquito bite."}) + "\n"
    )
    out = list(load_medrag_jsonl(f, "statpearls"))
    assert [c.chunk_id for c in out] == ["statpearls:a:0"]
    assert out[0].region == "shoulder"
    assert len(build_index_input(out)) == 1


def test_ddxplus_loader_returns_cases_not_chunks(tmp_path):
    f = tmp_path / "d.csv"
    f.write_text('AGE,SEX,PATHOLOGY,EVIDENCES\n40,M,GERD,"[\'E_1\', \'E_2\']"\n')
    cases = load_ddxplus_cases(f)
    assert cases == [{"age": "40", "sex": "M", "truth": "GERD", "evidences": ["E_1", "E_2"]}]


# --- priors ---

def test_priors_skip_missing_numbers_and_break_ties():
    priors = load_priors()
    assert priors == {"low_back_pain": 7462}
    assert break_tie(["unknown_x", "low_back_pain"], priors) == ["low_back_pain", "unknown_x"]


def test_every_icd_row_has_code_and_term():
    from app.rag.keywords import SHARED_RAG
    data = json.loads((SHARED_RAG / "region_icd10.json").read_text(encoding="utf-8"))
    assert data["label"] == "draft, awaiting clinician review"
    for row in data["regions"]["shoulder"]["codes"]:
        assert row["code"] and row["term"]
