# ruff: noqa: F811 - the fixtures are imported from test_api and used as test arguments
"""Reference text in the doctor report: verbatim, region-scoped, checked by code, doctor-only, never reordering."""

import json

import pytest
from test_api import (  # noqa: F401 - fixtures are used by name
    api,
    complete_screen,
    doctor,
    movement,
    patient,
    safe_case,
    send_context,
)

from app import evidence
from app.rag import retrieval
from app.rag.chunking import Chunk
from app.rag.retrieval import BM25Index, Passage

SENTENCE_1 = "Subacromial impingement causes shoulder pain on overhead lifting and a painful arc between seventy and one hundred twenty degrees."
SENTENCE_2 = "The rotator cuff tendons can be pinched under the acromion during repeated arm elevation."
TEXT_1 = f"Background paragraph about anatomy that is long enough to be a sentence on its own. {SENTENCE_1} Imaging is often normal."
CHUNKS = [
    Chunk("sp:impingement:0", TEXT_1, "statpearls", "Subacromial Impingement", "shoulder"),
    Chunk("sp:cuff:0", f"Rotator cuff related pain is common. {SENTENCE_2}", "statpearls", "Rotator Cuff", "shoulder"),
    Chunk("sp:frozen:0", "Frozen shoulder stiffens the joint and limits passive external rotation of the arm.",
          "statpearls", "Frozen Shoulder", "shoulder"),
    Chunk("sp:acl:0", "Anterior cruciate ligament injury follows a pivoting knee twist with a pop and swelling.",
          "statpearls", "ACL", "knee"),
]
RANKING = [
    {"conditionId": "subacromial_impingement", "name": "Subacromial impingement", "matchedFacts": ["painful arc", "overhead lifting"]},
    {"conditionId": "rotator_cuff_related_pain", "name": "Rotator cuff related pain", "matchedFacts": ["pain on elevation"]},
    {"conditionId": "frozen_shoulder", "name": "Frozen shoulder", "matchedFacts": ["limited passive rotation"]},
    {"conditionId": "ac_joint", "name": "AC joint", "matchedFacts": []},
]


@pytest.fixture
def index():
    return BM25Index(CHUNKS)


# ---------------------------------------------------------------- the module

@pytest.mark.parametrize("region_id,expected", [("shoulder_right_top", "shoulder"), ("Shoulder", "shoulder"), ("knee_left", "knee"),
                                                (None, None), ("", None), ("   ", None), (5, None)])
def test_the_region_comes_from_the_start_of_the_region_id(region_id, expected):
    assert evidence.region_of(region_id) == expected


def test_an_excerpt_is_a_sentence_copied_word_for_word(index):
    passage = index.search("subacromial impingement painful arc overhead lifting", "shoulder")[0]
    quote = evidence.best_excerpt(passage, "subacromial impingement painful arc overhead lifting")
    assert quote == SENTENCE_1 and quote in passage.text


def test_every_excerpt_in_a_report_passes_the_citation_check(index):
    result = evidence.evidence_for(RANKING, "shoulder_right_top", index)
    assert result["items"], "the test corpus should give evidence"
    by_id = {c.chunk_id: Passage(c.chunk_id, c.text, c.source, c.title, c.region, 1.0) for c in CHUNKS}
    for item in result["items"]:
        for passage in item["passages"]:
            assert retrieval.check_citations([retrieval.Citation(passage["chunkId"], passage["quote"])],
                                             [by_id[passage["chunkId"]]]) == []


def test_evidence_follows_the_ranking_order_and_never_reorders_it(index):
    ids = [i["conditionId"] for i in evidence.evidence_for(RANKING, "shoulder_x", index)["items"]]
    assert ids == [c for c in (r["conditionId"] for r in RANKING) if c in ids]
    reversed_ranking = list(reversed(RANKING[:3]))
    ids = [i["conditionId"] for i in evidence.evidence_for(reversed_ranking, "shoulder_x", index)["items"]]
    assert ids == [c for c in (r["conditionId"] for r in reversed_ranking) if c in ids]


def test_only_the_top_conditions_get_evidence(index):
    assert all(i["conditionId"] in {r["conditionId"] for r in RANKING[:evidence.TOP_CONDITIONS]}
               for i in evidence.evidence_for(RANKING, "shoulder_x", index)["items"])


def test_the_credit_line_comes_with_the_text(index):
    result = evidence.evidence_for(RANKING, "shoulder_x", index)
    assert result["attribution"] and "CC BY-NC-ND" in result["attribution"][0] and "Not a diagnosis" in result["label"]


def test_a_knee_chunk_never_appears_for_a_shoulder_intake(index):
    result = evidence.evidence_for([{"conditionId": "x", "name": "Anterior cruciate ligament injury knee twist",
                                     "matchedFacts": ["pivoting knee twist"]}], "shoulder_right_top", index)
    assert result["items"] == []
    knee = evidence.evidence_for([{"conditionId": "x", "name": "Anterior cruciate ligament injury",
                                   "matchedFacts": []}], "knee_left", index)
    assert [p["chunkId"] for i in knee["items"] for p in i["passages"]] == ["sp:acl:0"]


@pytest.mark.parametrize("region_id", [None, "", "hip_left", "unknown"])
def test_no_region_or_an_unknown_region_gives_nothing(index, region_id):
    assert evidence.evidence_for(RANKING, region_id, index)["items"] == []


def test_without_a_corpus_the_result_is_empty_not_an_error():
    assert evidence.evidence_for(RANKING, "shoulder_x", None) == {"label": evidence.LABEL, "attribution": [], "items": []}


def test_an_excerpt_that_fails_the_citation_check_is_dropped(index, monkeypatch):
    monkeypatch.setattr(evidence, "best_excerpt", lambda passage, query: "The cuff never tears and nothing ever hurts at all.")
    assert evidence.evidence_for(RANKING, "shoulder_x", index)["items"] == []


def test_a_long_or_tiny_sentence_is_never_chosen(index):
    long_chunk = Chunk("l", "Short. " + "word " * 200 + "end.", "statpearls", "T", "shoulder")
    passage = BM25Index([long_chunk]).search("word", "shoulder")[0]
    assert evidence.best_excerpt(passage, "word end short") is None


# ---------------------------------------------------------------- in the report

def report_for(api, patient, doctor, index=None, **kw):
    api.app.state.rag_index = index
    safe_case(api, patient)
    return api.get("/intakes/intake-1/doctor-report", headers=doctor).json()


def test_the_doctor_report_carries_verbatim_evidence_when_a_corpus_is_loaded(api, patient, doctor, index):
    report = report_for(api, patient, doctor, index)
    items = report["evidence"]["items"]
    assert items and report["evidence"]["attribution"]
    chunk_text = {c.chunk_id: c.text for c in CHUNKS}
    for item in items:
        assert item["conditionId"] in {d["conditionId"] for d in report["differential"]}
        for passage in item["passages"]:
            assert passage["quote"] in chunk_text[passage["chunkId"]]  # word for word


def test_without_a_corpus_the_report_is_the_same_with_an_empty_evidence_section(api, patient, doctor, monkeypatch):
    monkeypatch.delenv(retrieval.CHUNKS_ENV, raising=False)
    report = report_for(api, patient, doctor, None)
    assert report["evidence"]["items"] == [] and report["downstream"] == "ranked"


def test_evidence_changes_nothing_about_the_ranking_or_the_write_up(tmp_path, monkeypatch):
    from fastapi.testclient import TestClient
    from test_api import fresh_database, login

    from app.api import create_app

    def run(index):
        app = create_app(fresh_database(tmp_path, "x" if index is None else "y"), dev_login=True)
        app.state.rag_index = index
        with TestClient(app) as client:
            who, dr = login(client, "patient-1", "patient"), login(client, "doctor-1", "doctor")
            safe_case(client, who)
            report = client.get("/intakes/intake-1/doctor-report", headers=dr).json()
        app.state.engine.dispose()
        report.pop("evidence")
        return report

    assert run(None) == run(BM25Index(CHUNKS))


def test_a_red_flag_intake_gets_no_evidence(api, patient, doctor, index):
    api.app.state.rag_index = index
    complete_screen(api, patient, "intake-1", chest=True)
    send_context(api, patient, "intake-1", regionId="shoulder_right_front", movements=[movement("sideways_raise", True)])
    report = api.get("/intakes/intake-1/doctor-report", headers=doctor).json()
    assert report["gate"]["verdict"] == "RED_FLAG" and report["evidence"] is None and report["differential"] == []


def test_the_patient_never_sees_evidence(api, patient, doctor, index):
    api.app.state.rag_index = index
    safe_case(api, patient)
    body = api.get("/intakes/intake-1/report", headers=patient).json()
    text = json.dumps(body)
    assert "evidence" not in body and "StatPearls" not in text and SENTENCE_1 not in text
    assert api.get("/intakes/intake-1/doctor-report", headers=patient).status_code == 403


def test_the_model_cannot_change_or_inject_evidence(tmp_path, index):
    from fastapi.testclient import TestClient
    from test_api import fresh_database, login

    from app.api import create_app

    hostile = lambda system, user: json.dumps({ 
        "explanations": {"subacromial_impingement": "See [[sp:acl:0]]. Cited: 'The cuff never tears.'"},
        "muscleNote": "[[ghost]]"})
    app = create_app(fresh_database(tmp_path, "m"), dev_login=True, writer=hostile)
    app.state.rag_index = index
    with TestClient(app) as client:
        who, dr = login(client, "patient-1", "patient"), login(client, "doctor-1", "doctor")
        safe_case(client, who)
        report = client.get("/intakes/intake-1/doctor-report", headers=dr).json()
    app.state.engine.dispose()
    chunk_text = {c.chunk_id: c.text for c in CHUNKS}
    for item in report["evidence"]["items"]:
        for passage in item["passages"]:
            assert passage["quote"] in chunk_text[passage["chunkId"]] and passage["chunkId"] != "sp:acl:0"


def test_the_corpus_is_loaded_from_the_environment_once(api, patient, doctor, tmp_path, monkeypatch):
    path = tmp_path / "chunks.jsonl"
    retrieval.save_chunks_jsonl(CHUNKS, path)
    monkeypatch.setenv(retrieval.CHUNKS_ENV, str(path))
    safe_case(api, patient)
    report = api.get("/intakes/intake-1/doctor-report", headers=doctor).json()
    assert report["evidence"]["items"]


def test_a_condition_shows_one_passage_per_source_when_both_have_something_relevant():
    corpus = [
        Chunk("sp:1", "Subacromial impingement causes shoulder pain on overhead lifting and a painful arc.", "statpearls", "SP one", "shoulder"),
        Chunk("sp:2", "Subacromial impingement pain is worse at night and on overhead lifting of the arm.", "statpearls", "SP two", "shoulder"),
        Chunk("tb:1", "The subacromial space lies under the acromion and contains the supraspinatus tendon and bursa.", "textbooks", "Anatomy_Gray", "shoulder"),
    ]
    ranking = [{"conditionId": "subacromial_impingement", "name": "Subacromial impingement",
                "matchedFacts": ["overhead lifting", "painful arc"]}]
    result = evidence.evidence_for(ranking, "shoulder_x", BM25Index(corpus))
    sources = [p["source"] for p in result["items"][0]["passages"]]
    assert sorted(sources) == ["statpearls", "textbooks"]
    assert len(result["attribution"]) == 2 and any("MedRAG/textbooks" in a for a in result["attribution"])


def test_when_only_one_source_has_text_both_slots_come_from_it(index):
    result = evidence.evidence_for(RANKING[:1], "shoulder_x", index)
    passages = result["items"][0]["passages"]
    assert len({p["source"] for p in passages}) == 1 and 1 <= len(passages) <= evidence.PER_CONDITION


def test_a_big_source_cannot_crowd_a_smaller_one_out_of_the_report():
    crowd = [Chunk(f"sp:{n}", f"Subacromial impingement causes shoulder pain on overhead lifting and painful arc number {n}.",
                   "statpearls", f"SP {n}", "shoulder") for n in range(12)]
    book = Chunk("tb:1", "The subacromial space lies under the acromion and holds the supraspinatus tendon and bursa.",
                 "textbooks", "Anatomy_Gray", "shoulder")
    ranking = [{"conditionId": "subacromial_impingement", "name": "Subacromial impingement",
                "matchedFacts": ["overhead lifting", "painful arc", "shoulder pain"]}]
    result = evidence.evidence_for(ranking, "shoulder_x", BM25Index([*crowd, book]))
    assert "textbooks" in {p["source"] for p in result["items"][0]["passages"]}


def test_a_sentence_that_barely_matches_the_query_is_not_shown_even_to_fill_a_source_slot():
    corpus = [
        Chunk("sp:1", "Subacromial impingement causes shoulder pain on overhead lifting and a painful arc.", "statpearls", "SP", "shoulder"),
        Chunk("tb:1", "Diabetic patients can have a painless syndrome of proximal leg weakness in the shoulder girdle.", "textbooks", "Neurology_Adams", "shoulder"),
    ]
    ranking = [{"conditionId": "subacromial_impingement", "name": "Subacromial impingement", "matchedFacts": ["overhead lifting", "painful arc"]}]
    result = evidence.evidence_for(ranking, "shoulder_x", BM25Index(corpus))
    assert [p["source"] for p in result["items"][0]["passages"]] == ["statpearls"]


def test_a_generic_word_alone_never_makes_a_sentence_relevant():
    corpus = [Chunk("tb:1", "Shoulder pain is common after a fall onto an outstretched hand in older adults.", "textbooks", "Book", "shoulder"),
              Chunk("tb:2", "The rotator cuff holds the humeral head in the socket during elevation of the arm.", "textbooks", "Book", "shoulder")]
    ranking = [{"conditionId": "rotator_cuff_related_pain", "name": "Rotator cuff related pain", "matchedFacts": []}]
    result = evidence.evidence_for(ranking, "shoulder_x", BM25Index(corpus))
    assert [p["chunkId"] for p in result["items"][0]["passages"]] == ["tb:2"]  # "shoulder pain" alone does not qualify
