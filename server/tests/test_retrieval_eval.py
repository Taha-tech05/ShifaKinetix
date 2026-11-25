"""The retrieval evaluation: the question set is sound and the numbers are computed correctly. Draft, awaiting clinician review.

These tests check the MEASURING, not the search quality (that needs the real data, which is never in the repository).
"""

import json
from pathlib import Path

import pytest

from app.rag import retrieval_eval as ev
from app.rag.chunking import Chunk
from app.rag.retrieval import BM25Index

CORPUS = [
    Chunk("s1", "Subacromial impingement causes pain on overhead lifting and a painful arc.", "statpearls", "Shoulder Impingement Syndrome -- History", "shoulder"),
    Chunk("s2", "Frozen shoulder stiffens the joint and limits external rotation of the arm.", "statpearls", "Frozen Shoulder -- History", "shoulder"),
    Chunk("s3", "The rotator cuff tendons can be pinched under the acromion during arm elevation.", "statpearls", "Rotator Cuff Injury -- Etiology", "shoulder"),
    Chunk("t1", "Impingement of the supraspinatus tendon under the acromion is common with overhead work.", "textbooks", "Anatomy_Gray", "shoulder"),
    Chunk("k1", "Anterior cruciate ligament injury follows a pivoting knee twist with a pop.", "statpearls", "ACL Injury -- History", "knee"),
]
ROOT = Path(ev.__file__).resolve().parents[2]


def q(qid, query, *expect):
    return ev.EvalQuery(qid, query, tuple(expect), "test")


# ---------------------------------------------------------------- the real question set

def test_the_shipped_question_set_loads_and_is_labelled_as_a_draft():
    region, queries = ev.load_eval_set(ev.DEFAULT_SET)
    assert region == "shoulder" and len(queries) >= 20
    assert len({x.id for x in queries}) == len(queries)
    assert all(x.query and x.expect_any and x.origin for x in queries)


def test_every_condition_the_server_searches_for_has_its_exact_name_as_a_question():
    """The server searches the condition's NAME (app/evidence.py). If a condition is renamed or added, the set must follow."""
    conditions = json.loads((ROOT / "data" / "conditions_shoulder.json").read_text(encoding="utf-8"))["conditions"]
    _, queries = ev.load_eval_set(ev.DEFAULT_SET)
    asked = {x.query for x in queries if x.origin.startswith("condition name")}
    assert asked == {c["name"] for c in conditions}


def test_the_question_set_says_it_is_not_clinical_content():
    note = json.loads(ev.DEFAULT_SET.read_text(encoding="utf-8"))["note"].lower()
    assert "not clinical" in note and "no clinician has reviewed" in note


# ---------------------------------------------------------------- loading refuses bad files

def write(tmp_path, **changes):
    data = {"label": "draft, awaiting clinician review", "region": "shoulder",
            "queries": [{"id": "a", "query": "frozen shoulder", "expectTitleAny": ["frozen"], "origin": "x"}]} | changes
    path = tmp_path / "set.json"
    path.write_text(json.dumps(data), encoding="utf-8")
    return path


@pytest.mark.parametrize("changes", [
    {"label": "validated by a clinician"}, {"label": ""}, {"region": ""}, {"region": None}, {"queries": []},
    {"queries": [{"id": "a", "query": "x", "expectTitleAny": []}]},
    {"queries": [{"id": "a", "query": "x", "expectTitleAny": [" "]}]},
    {"queries": [{"id": "a", "query": "  ", "expectTitleAny": ["x"]}]},
    {"queries": [{"id": "", "query": "x", "expectTitleAny": ["x"]}]},
    {"queries": [{"id": "a", "query": "x", "expectTitleAny": ["x"]}, {"id": "a", "query": "y", "expectTitleAny": ["y"]}]},
])
def test_a_bad_question_set_is_refused(tmp_path, changes):
    with pytest.raises(ValueError):
        ev.load_eval_set(write(tmp_path, **changes))


# ---------------------------------------------------------------- the measuring

def test_a_title_hit_is_found_with_its_rank():
    results = ev.evaluate(BM25Index(CORPUS), [q("imp", "subacromial impingement painful arc overhead", "impingement")], "shoulder", CORPUS)
    r = results[0]
    assert r.answerable and r.strict_rank == 1 and r.lenient_rank == 1 and r.passages[0].chunk_id == "s1"


def test_a_textbook_chunk_can_only_be_a_lenient_hit_never_a_strict_one():
    only_books = [c for c in CORPUS if c.source == "textbooks" or c.region != "shoulder"]
    result = ev.evaluate(BM25Index(only_books), [q("imp", "impingement supraspinatus acromion overhead", "impingement")], "shoulder", only_books)[0]
    assert result.passages and result.passages[0].source == "textbooks"
    assert result.strict_rank is None and result.lenient_rank == 1  # the book's title is only its name
    assert not result.answerable  # no chunk title has the word: the strict rate must not blame the search


def test_a_question_nothing_in_the_corpus_can_answer_is_set_aside_not_counted_as_a_miss():
    results = ev.evaluate(BM25Index(CORPUS), [q("none", "shoulder pain", "myocardial")], "shoulder", CORPUS)
    assert not results[0].answerable
    summary = ev.summarise(results)
    assert summary["answerable"] == 0 and summary["strict"][3] is None  # no answerable question: no rate, not 0%


def test_the_search_stays_inside_the_region():
    knee_only = ev.evaluate(BM25Index(CORPUS), [q("acl", "anterior cruciate ligament knee twist", "cruciate")], "shoulder", CORPUS)[0]
    assert knee_only.strict_rank is None and not knee_only.answerable  # the knee chunk exists but is not a shoulder chunk
    assert all(p.region == "shoulder" for p in knee_only.passages)


def test_the_rates_and_the_reciprocal_rank_are_computed_exactly():
    def result(strict, lenient, answerable=True):
        return ev.QueryResult(q("x", "y", "z"), answerable, [], strict, lenient)

    rows = [result(1, 1), result(2, 2), result(4, 4), result(None, 5), result(None, None), result(3, 3, answerable=False)]
    s = ev.summarise(rows)
    assert s["questions"] == 6 and s["answerable"] == 5
    assert s["strict"][1] == 1 / 5 and s["strict"][3] == 2 / 5 and s["strict"][5] == 3 / 5
    assert s["strict"]["mrr"] == pytest.approx((1 + 1 / 2 + 1 / 4) / 5)
    # lenient is over ALL six questions, and counts the unanswerable one
    assert s["lenient"][1] == 1 / 6 and s["lenient"][3] == 3 / 6 and s["lenient"][5] == 5 / 6


def test_the_textbook_share_counts_returned_passages():
    index = BM25Index(CORPUS)
    s = ev.summarise(ev.evaluate(index, [q("imp", "impingement overhead acromion", "impingement")], "shoulder", CORPUS))
    assert 0 < s["textbook_share_in_top5"] < 1


def test_the_report_names_the_misses_and_the_set_aside_questions():
    results = ev.evaluate(BM25Index(CORPUS), [q("hit", "frozen shoulder stiffens joint", "frozen"), q("none", "shoulder pain", "myocardial"),
                                              q("miss", "rotator cuff tendons pinched", "dislocation")], "shoulder", CORPUS + [
        Chunk("d1", "A dislocation is a shoulder joint that has come out.", "statpearls", "Shoulder Dislocation -- Overview", "shoulder")])
    text = ev.render("keyword", results)
    assert "keyword: 3 questions, 2 answerable" in text and "none" in text.split("not a search failure")[1].split("\n")[0]
    assert "MISS@3  miss" in text and "MISS@3  hit" not in text


# ---------------------------------------------------------------- the command

def chunk_file(tmp_path):
    path = tmp_path / "chunks.jsonl"
    path.write_text("\n".join(json.dumps({"chunk_id": c.chunk_id, "text": c.text, "source": c.source, "title": c.title, "region": c.region,
                                          "meta": {}}) for c in CORPUS), encoding="utf-8")
    return path


def test_the_command_runs_the_keyword_index_and_prints_a_report(tmp_path, capsys):
    code = ev.main([str(write(tmp_path)), "--chunks", str(chunk_file(tmp_path)), "--backend", "keyword"])
    out = capsys.readouterr().out
    assert code == 0 and "keyword index (BM25)" in out and "hit@1" in out and "region shoulder" in out


def test_the_command_needs_a_chunk_file_and_says_so(tmp_path, capsys, monkeypatch):
    monkeypatch.delenv("RAG_CHUNKS_PATH", raising=False)
    assert ev.main([str(write(tmp_path)), "--backend", "keyword"]) == 2
    assert "chunk file is needed" in capsys.readouterr().err
    assert ev.main([str(write(tmp_path)), "--chunks", str(tmp_path / "missing.jsonl")]) == 2


def test_asking_only_for_the_vector_store_without_postgres_fails_loudly_but_both_still_gives_the_keyword_report(tmp_path, capsys, monkeypatch):
    monkeypatch.setenv("DATABASE_URL", f"sqlite:///{tmp_path / 'x.db'}")
    args = [str(write(tmp_path)), "--chunks", str(chunk_file(tmp_path))]
    assert ev.main([*args, "--backend", "vector"]) == 1
    assert ev.main([*args, "--backend", "both"]) == 0
    captured = capsys.readouterr()
    assert "keyword index (BM25)" in captured.out and "pgvector store: not run" in captured.err


def test_the_report_splits_the_rates_by_kind_of_question_when_there_are_two_kinds():
    first = ev.EvalQuery("a", "frozen shoulder stiffens joint", ("frozen",), "condition name (server query)")
    second = ev.EvalQuery("b", "rotator cuff tendons pinched", ("dislocation",), "symptom wording (starter, for Zaid to review)")
    corpus = CORPUS + [Chunk("d1", "A dislocation is a shoulder joint that has come out.", "statpearls", "Shoulder Dislocation -- Overview", "shoulder")]
    text = ev.render("keyword", ev.evaluate(BM25Index(corpus), [first, second], "shoulder", corpus))
    assert "by kind of question" in text
    name_line = next(line for line in text.splitlines() if line.strip().startswith("condition name"))
    symptom_line = next(line for line in text.splitlines() if line.strip().startswith("symptom wording"))
    assert "strict 100.0%" in name_line and "strict   0.0%" in symptom_line
    single = ev.render("keyword", ev.evaluate(BM25Index(corpus), [first], "shoulder", corpus))
    assert "by kind of question" not in single  # one kind: nothing to split
