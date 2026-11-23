"""Region-scoped retrieval and citation checking."""

import pytest

from app.rag import retrieval
from app.rag.chunking import Chunk
from app.rag.retrieval import (
    BM25Index,
    Citation,
    Passage,
    check_citations,
    check_markers,
)
from app.rag.sources import SOURCES, Source, SourceNotAllowed


def chunk(chunk_id, text, region="shoulder", source="statpearls", title="T"):
    return Chunk(chunk_id, text, source, title, region)


CORPUS = [
    chunk("sp:rc:0", "Rotator cuff tears cause shoulder pain on overhead lifting and night pain.", title="Rotator cuff"),
    chunk("sp:adhesive:0", "Adhesive capsulitis stiffens the shoulder joint with loss of passive external rotation.",
          title="Frozen shoulder"),
    chunk("sp:acl:0", "Anterior cruciate ligament injury follows a pivoting knee twist with a pop and swelling.",
          region="knee", title="ACL"),
    chunk("sp:meniscus:0", "Meniscal tears cause knee locking and pain on deep squatting.", region="knee",
          title="Meniscus"),
]


@pytest.fixture
def index():
    return BM25Index(CORPUS)


# ---------------------------------------------------------------- what may be indexed

def test_a_source_with_no_licence_and_no_team_decision_cannot_be_indexed(monkeypatch):
    monkeypatch.setitem(SOURCES, "unreviewed", Source("unreviewed", "retrieval", "unknown", False, "x"))
    with pytest.raises(SourceNotAllowed):
        BM25Index([chunk("u:1", "shoulder pain text", source="unreviewed")])


def test_textbook_chunks_can_be_indexed_and_carry_their_own_citation():
    index = BM25Index([chunk("tb:1", "The supraspinatus tendon passes under the acromion.", source="textbooks")])
    passage = index.search("supraspinatus acromion", "shoulder")[0]
    assert passage.source == "textbooks" and "MedRAG/textbooks" in passage.attribution


@pytest.mark.parametrize("source", ["ddxplus", "gbd_pakistan"])
def test_evaluation_and_prior_sources_can_never_be_indexed(source):
    with pytest.raises(SourceNotAllowed):
        BM25Index([chunk("x:1", "shoulder pain text", source=source)])


def test_a_chunk_without_a_region_is_left_out_so_it_can_never_be_returned():
    index = BM25Index([chunk("a", "shoulder pain lifting", region=None), *CORPUS])
    assert len(index) == len(CORPUS)
    assert all(p.chunk_id != "a" for p in index.search("shoulder pain lifting", "shoulder"))


def test_duplicate_chunk_ids_are_refused():
    with pytest.raises(ValueError, match="duplicate"):
        BM25Index([chunk("same", "one text"), chunk("same", "another text")])


# ---------------------------------------------------------------- search is scoped to one region

def test_a_search_only_returns_the_requested_region(index):
    shoulder = index.search("pain", "shoulder", k=10)
    knee = index.search("pain", "knee", k=10)
    assert {p.chunk_id for p in shoulder} == {"sp:rc:0"}
    assert {p.chunk_id for p in knee} == {"sp:meniscus:0"}
    assert all(p.region == "shoulder" for p in shoulder) and all(p.region == "knee" for p in knee)


def test_the_best_match_for_a_shoulder_question_is_never_a_knee_chunk(index):
    # the query is all about the knee's text, but the region asked for is the shoulder
    assert index.search("anterior cruciate ligament pivoting knee twist", "shoulder") == []


@pytest.mark.parametrize("region", ["", "hip", "Shoulder", "../knee", None])
def test_an_unknown_or_malformed_region_returns_nothing(index, region):
    assert index.search("pain", region) == []


def test_the_right_chunk_ranks_first(index):
    assert index.search("loss of passive external rotation", "shoulder")[0].chunk_id == "sp:adhesive:0"
    assert index.search("night pain overhead lifting", "shoulder")[0].chunk_id == "sp:rc:0"
    assert index.search("knee locking squatting", "knee")[0].chunk_id == "sp:meniscus:0"


def test_nothing_comes_back_for_empty_stopword_or_unmatched_queries(index):
    assert index.search("", "shoulder") == [] and index.search("the of and", "shoulder") == []
    assert index.search("zzzxqv", "shoulder") == [] and index.search("pain", "shoulder", k=0) == []


def test_k_limits_the_results_and_order_is_stable(index):
    first = index.search("shoulder", "shoulder", k=1)
    assert len(first) == 1
    assert index.search("shoulder", "shoulder", k=5) == index.search("shoulder", "shoulder", k=5)


def test_passages_carry_their_attribution(index):
    passage = index.search("rotator cuff", "shoulder")[0]
    assert passage.attribution == SOURCES["statpearls"].citation and "CC BY-NC-ND" in passage.attribution
    assert retrieval.attribution_for([passage, passage]) == [SOURCES["statpearls"].citation]


# ---------------------------------------------------------------- the local corpus file

def test_chunks_round_trip_through_the_local_file(tmp_path):
    path = tmp_path / "chunks.jsonl"
    assert retrieval.save_chunks_jsonl(CORPUS, path) == len(CORPUS)
    loaded = retrieval.load_chunks_jsonl(path)
    assert [(c.chunk_id, c.text, c.region) for c in loaded] == [(c.chunk_id, c.text, c.region) for c in CORPUS]


def test_saving_refuses_a_forbidden_source(tmp_path):
    with pytest.raises(SourceNotAllowed):
        retrieval.save_chunks_jsonl([chunk("x", "text", source="ddxplus")], tmp_path / "c.jsonl")


def test_a_chunk_line_missing_a_field_is_rejected(tmp_path):
    path = tmp_path / "c.jsonl"
    path.write_text('{"chunk_id": "a", "text": "x", "source": "statpearls"}\n', encoding="utf-8")
    with pytest.raises(ValueError, match="region"):
        retrieval.load_chunks_jsonl(path)


def test_no_corpus_configured_means_no_index_not_an_error(monkeypatch, tmp_path):
    monkeypatch.delenv(retrieval.CHUNKS_ENV, raising=False)
    assert retrieval.load_index_from_env() is None
    monkeypatch.setenv(retrieval.CHUNKS_ENV, str(tmp_path / "missing.jsonl"))
    assert retrieval.load_index_from_env() is None


def test_the_index_loads_from_the_configured_file(monkeypatch, tmp_path):
    path = tmp_path / "chunks.jsonl"
    retrieval.save_chunks_jsonl(CORPUS, path)
    monkeypatch.setenv(retrieval.CHUNKS_ENV, str(path))
    index = retrieval.load_index_from_env()
    assert index is not None and index.regions() == {"shoulder", "knee"}


# ---------------------------------------------------------------- citation checking

@pytest.fixture
def retrieved(index):
    return index.search("rotator cuff tears shoulder pain lifting", "shoulder")


def test_a_verbatim_quote_from_a_retrieved_chunk_passes(retrieved):
    ok = Citation("sp:rc:0", "Rotator cuff tears cause shoulder pain on overhead lifting")
    assert check_citations([ok], retrieved) == []


def test_case_punctuation_and_spacing_do_not_matter_for_a_verbatim_quote(retrieved):
    ok = Citation("sp:rc:0", "rotator   CUFF tears, cause shoulder pain\non overhead lifting.")
    assert check_citations([ok], retrieved) == []


def test_an_invented_chunk_id_is_reported(retrieved):
    problems = check_citations([Citation("sp:made-up:9", "Rotator cuff tears cause shoulder pain")], retrieved)
    assert [(p.chunk_id, p.reason) for p in problems] == [("sp:made-up:9", "not_retrieved")]


def test_a_real_chunk_that_was_not_retrieved_for_this_question_is_reported(index):
    shoulder_only = index.search("rotator cuff", "shoulder")
    knee_quote = Citation("sp:acl:0", "Anterior cruciate ligament injury follows a pivoting knee twist")
    assert check_citations([knee_quote], shoulder_only)[0].reason == "not_retrieved"


def test_a_paraphrase_is_not_a_verbatim_quote(retrieved):
    problems = check_citations([Citation("sp:rc:0", "A torn rotator cuff hurts when lifting the arm overhead")],
                               retrieved)
    assert problems[0].reason == "quote_not_verbatim"


def test_a_quote_stitched_from_two_places_is_not_verbatim(retrieved):
    assert check_citations([Citation("sp:rc:0", "Rotator cuff tears cause night pain")], retrieved)[0].reason \
        == "quote_not_verbatim"


def test_an_empty_or_tiny_quote_proves_nothing(retrieved):
    assert check_citations([Citation("sp:rc:0", "")], retrieved)[0].reason == "empty_quote"
    assert check_citations([Citation("sp:rc:0", "  ... ")], retrieved)[0].reason == "empty_quote"
    assert check_citations([Citation("sp:rc:0", "shoulder pain")], retrieved)[0].reason == "quote_too_short"


def test_every_bad_citation_is_reported_and_good_ones_are_not(retrieved):
    citations = [Citation("sp:rc:0", "Rotator cuff tears cause shoulder pain"), Citation("nope", "x y z w v"),
                 Citation("sp:rc:0", "something the book never says here")]
    assert [p.reason for p in check_citations(citations, retrieved)] == ["not_retrieved", "quote_not_verbatim"]


def test_no_retrieved_passages_means_every_citation_fails():
    assert check_citations([Citation("sp:rc:0", "Rotator cuff tears cause shoulder pain")], [])[0].reason \
        == "not_retrieved"


def test_a_passage_edited_after_retrieval_cannot_vouch_for_itself():
    forged = Passage("sp:rc:0", "The cuff never tears and nothing hurts", "statpearls", "T", "shoulder", 1.0)
    # the check is against the passage that was actually retrieved, so a quote from the real text fails here
    assert check_citations([Citation("sp:rc:0", "Rotator cuff tears cause shoulder pain")], [forged])[0].reason \
        == "quote_not_verbatim"


# ---------------------------------------------------------------- [[chunk-id]] markers

def test_markers_are_found_in_order_without_repeats():
    text = "A tear is common [[sp:rc:0]] and stiffness too [[sp:adhesive:0]] [[sp:rc:0]]."
    assert retrieval.cited_ids(text) == ["sp:rc:0", "sp:adhesive:0"]


def test_a_marker_for_an_unretrieved_chunk_is_reported(retrieved):
    problems = check_markers("See [[sp:rc:0]] and [[sp:acl:0]] and [[ghost]].", retrieved)
    assert [p.chunk_id for p in problems] == ["sp:acl:0", "ghost"]
    assert check_markers("See [[sp:rc:0]].", retrieved) == []
    assert check_markers("No markers at all.", retrieved) == []


# ---------------------------------------------------------------- building the local file from a MedRAG-style JSONL

def test_the_build_step_keeps_only_chunks_of_the_region_and_the_command_works(tmp_path, capsys):
    import json as _json
    source = tmp_path / "in.jsonl"
    records = [
        {"id": "a:1", "title": "Rotator cuff tear", "content": "Supraspinatus tear causes shoulder pain with overhead lifting."},
        {"id": "a:2", "title": "Malaria", "content": "Plasmodium causes fever and chills in tropical regions."},
        {"id": "a:3", "title": "ACL injury", "content": "The anterior cruciate ligament tears with a pivoting knee twist."},
    ]
    source.write_text(chr(10).join(_json.dumps(r) for r in records) + chr(10), encoding="utf-8")
    out = tmp_path / "out.jsonl"
    assert retrieval.build_region_file(source, out, "shoulder") == (3, 1)
    assert [c.chunk_id for c in retrieval.load_chunks_jsonl(out)] == ["a:1"]
    assert retrieval.main(["build", str(source), str(out), "shoulder"]) == 0
    assert retrieval.main(["search", str(out), "shoulder", "overhead", "lifting"]) == 0
    assert "a:1" in capsys.readouterr().out
    assert retrieval.main([]) == 2


def test_chunk_files_from_two_sources_can_be_merged_and_searched(tmp_path, capsys):
    a, b, out = tmp_path / "a.jsonl", tmp_path / "b.jsonl", tmp_path / "all.jsonl"
    retrieval.save_chunks_jsonl([chunk("sp:1", "Rotator cuff tears cause shoulder pain with overhead lifting.")], a)
    retrieval.save_chunks_jsonl([chunk("tb:1", "The supraspinatus tendon passes under the acromion.", source="textbooks")], b)
    assert retrieval.main(["merge", str(out), str(a), str(b)]) == 0
    assert {c.source for c in retrieval.load_chunks_jsonl(out)} == {"statpearls", "textbooks"}
    capsys.readouterr()
    assert retrieval.main(["search", str(out), "shoulder", "supraspinatus", "acromion"]) == 0
    assert "[textbooks]" in capsys.readouterr().out


def test_merging_refuses_duplicate_ids_and_writes_nothing(tmp_path):
    a, out = tmp_path / "a.jsonl", tmp_path / "all.jsonl"
    retrieval.save_chunks_jsonl([chunk("same", "shoulder text one")], a)
    with pytest.raises(ValueError, match="duplicate"):
        retrieval.merge_chunk_files([a, a], out)
    assert not out.exists()


def test_building_with_a_source_key_tags_the_chunks_with_it(tmp_path):
    import json as _json
    src, out = tmp_path / "tb.jsonl", tmp_path / "out.jsonl"
    src.write_text(_json.dumps({"id": "Anatomy_Gray_1", "title": "Anatomy_Gray",
                                "content": "The supraspinatus tendon passes under the acromion of the shoulder."}), encoding="utf-8")
    assert retrieval.main(["build", str(src), str(out), "shoulder", "textbooks"]) == 0
    assert [(c.source, c.region) for c in retrieval.load_chunks_jsonl(out)] == [("textbooks", "shoulder")]


def test_a_search_can_be_limited_to_one_source():
    index = BM25Index([chunk("sp:1", "Shoulder pain with overhead lifting."),
                       chunk("tb:1", "The shoulder joint is a ball and socket joint.", source="textbooks")])
    assert index.sources() == ["statpearls", "textbooks"]
    assert [p.chunk_id for p in index.search("shoulder", "shoulder", source="textbooks")] == ["tb:1"]
    assert {p.chunk_id for p in index.search("shoulder", "shoulder")} == {"sp:1", "tb:1"}
    assert index.search("shoulder", "shoulder", source="ddxplus") == []
