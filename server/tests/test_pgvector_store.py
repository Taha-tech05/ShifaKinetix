# ruff: noqa: F811 - the fixtures are imported from test_api and used as test arguments
"""The pgvector store for reference text. Draft, awaiting clinician review. Demo only.

Two kinds of test:
  * unit tests that run anywhere (no database, no model download): the embedder rules, the schema text, the start-up choice of
    index, the refusals that happen before anything is written;
  * PostgreSQL tests that run when TEST_DATABASE_URL points at a database that has the pgvector extension (CI uses the
    pgvector/pgvector:pg16 image; locally: `docker compose up -d db`). They are skipped otherwise.

They use a deterministic stand-in embedder, so they prove the store's mechanics (scoping, ordering, refusals, citations). They do
not measure retrieval quality: that needs the real model (see docs/rag-pgvector.md).
"""

import os
import sys
import uuid

import pytest
from sqlalchemy import create_engine, text
from test_api import api, doctor, patient, safe_case  # noqa: F401 - fixtures are used by name

from app import evidence
from app.rag import embedder as embedder_module
from app.rag import pgvector_store, retrieval
from app.rag.chunking import Chunk
from app.rag.embedder import (
    EmbedderUnavailableError,
    FastEmbedder,
    HashEmbedder,
    vector_literal,
)
from app.rag.pgvector_store import (
    PgVectorError,
    PgVectorIndex,
    ingest,
    load_reference_index,
    schema_sql,
)
from app.rag.sources import SourceNotAllowed

IMPINGEMENT = ("Subacromial impingement causes shoulder pain on overhead lifting and a painful arc between seventy and one "
               "hundred twenty degrees.")
CHUNKS = [
    Chunk("sp:impingement:0", f"Background paragraph about anatomy that is long enough to be a sentence. {IMPINGEMENT} Imaging is often normal.",
          "statpearls", "Subacromial Impingement", "shoulder"),
    Chunk("sp:cuff:0", "Rotator cuff related pain is common. The rotator cuff tendons can be pinched under the acromion during repeated arm elevation.",
          "statpearls", "Rotator Cuff", "shoulder"),
    Chunk("sp:frozen:0", "Frozen shoulder stiffens the joint and limits passive external rotation of the arm.",
          "statpearls", "Frozen Shoulder", "shoulder"),
    Chunk("tb:cuff:0", "The supraspinatus tendon passes under the acromion and is the most commonly torn rotator cuff tendon.",
          "textbooks", "Anatomy", "shoulder"),
    Chunk("sp:acl:0", "Anterior cruciate ligament injury follows a pivoting knee twist with a pop and swelling.",
          "statpearls", "ACL", "knee"),
]


# ---------------------------------------------------------------- unit tests: no database, no download

def test_the_schema_text_makes_a_vector_table_with_the_given_size_and_never_drops_anything():
    statements = schema_sql(384)
    joined = "\n".join(statements)
    assert "CREATE EXTENSION IF NOT EXISTS vector" in statements[0] and "vector(384)" in joined and "hnsw" in joined
    assert "DROP" not in joined.upper() and "DELETE" not in joined.upper()
    assert all("IF NOT EXISTS" in s for s in statements)  # safe to run twice


@pytest.mark.parametrize("bad", [0, -1, 2001, 3.5, "384", None, True])
def test_a_bad_vector_size_is_refused_before_any_sql_is_built(bad):
    with pytest.raises(PgVectorError):
        schema_sql(bad)


def test_a_vector_literal_is_the_text_form_pgvector_reads():
    assert vector_literal([0.5, -1.0, 0.0]) == "[0.5,-1,0]"
    for bad in ([], [float("nan")], [1.0, float("inf")], [float("-inf")]):
        with pytest.raises(ValueError):
            vector_literal(bad)


def test_the_stand_in_embedder_is_deterministic_normalised_and_prefers_shared_words():
    e = HashEmbedder()
    a, b = e.embed_query("painful arc overhead lifting"), e.embed_query("painful arc overhead lifting")
    assert a == b and len(a) == e.dim == 384 and abs(sum(x * x for x in a) - 1) < 1e-9
    near = e.embed_passages(["overhead lifting gives a painful arc"])[0]
    far = e.embed_passages(["anterior cruciate ligament twist"])[0]
    dot = lambda x, y: sum(p * q for p, q in zip(x, y, strict=True))
    assert dot(a, near) > dot(a, far)
    assert e.embed_query("") == [0.0] * 384  # nothing to say: the zero vector, not an error


def test_the_real_embedder_without_fastembed_says_so_and_does_not_crash_the_import(monkeypatch):
    monkeypatch.setitem(sys.modules, "fastembed", None)  # makes `import fastembed` fail
    e = FastEmbedder()
    assert e.name == embedder_module.DEFAULT_MODEL and e.dim == 384  # known without loading anything
    with pytest.raises(EmbedderUnavailableError, match="requirements-rag.txt"):
        e.embed_query("anything")


def test_the_model_can_be_chosen_by_an_environment_variable(monkeypatch):
    monkeypatch.setenv(embedder_module.MODEL_ENV, "BAAI/bge-base-en-v1.5")
    e = FastEmbedder()
    assert e.name == "BAAI/bge-base-en-v1.5" and e.dim == 768


def test_the_store_needs_postgres(tmp_path):
    sqlite = create_engine(f"sqlite:///{tmp_path / 'x.db'}")
    with pytest.raises(PgVectorError, match="PostgreSQL"):
        PgVectorIndex(sqlite, HashEmbedder())
    with pytest.raises(PgVectorError, match="PostgreSQL"):
        ingest(sqlite, CHUNKS[:1], HashEmbedder())
    sqlite.dispose()


def test_a_source_that_is_not_allowed_is_refused_before_anything_is_written(tmp_path):
    sqlite = create_engine(f"sqlite:///{tmp_path / 'x.db'}")
    forbidden = [CHUNKS[0], Chunk("dd:1", "Synthetic patient record.", "ddxplus", "DDXPlus", "shoulder")]
    with pytest.raises(SourceNotAllowed):  # raised before the database is even looked at
        ingest(sqlite, forbidden, HashEmbedder())
    sqlite.dispose()


def test_start_up_without_the_backend_flag_keeps_the_keyword_index_behaviour(monkeypatch, tmp_path):
    monkeypatch.delenv(pgvector_store.BACKEND_ENV, raising=False)
    monkeypatch.delenv(retrieval.CHUNKS_ENV, raising=False)
    sqlite = create_engine(f"sqlite:///{tmp_path / 'x.db'}")
    assert load_reference_index(sqlite) is None  # nothing configured: retrieval is absent, as before
    path = tmp_path / "chunks.jsonl"
    retrieval.save_chunks_jsonl(CHUNKS, path)
    monkeypatch.setenv(retrieval.CHUNKS_ENV, str(path))
    index = load_reference_index(sqlite)
    assert isinstance(index, retrieval.BM25Index) and len(index) == len(CHUNKS)
    sqlite.dispose()


def test_asking_for_pgvector_on_sqlite_or_without_the_package_turns_retrieval_off_and_never_raises(monkeypatch, tmp_path):
    monkeypatch.setenv(pgvector_store.BACKEND_ENV, "pgvector")
    sqlite = create_engine(f"sqlite:///{tmp_path / 'x.db'}")
    assert load_reference_index(sqlite, HashEmbedder()) is None  # SQLite has no vector type
    monkeypatch.setitem(sys.modules, "fastembed", None)
    assert load_reference_index(sqlite) is None  # no fastembed either
    sqlite.dispose()


def test_the_backend_flag_is_exact_and_case_blind(monkeypatch, tmp_path):
    sqlite = create_engine(f"sqlite:///{tmp_path / 'x.db'}")
    for value in ("", "pg", "vector", "true", "1"):
        monkeypatch.setenv(pgvector_store.BACKEND_ENV, value)
        monkeypatch.delenv(retrieval.CHUNKS_ENV, raising=False)
        assert load_reference_index(sqlite) is None  # not "pgvector": the keyword path, which has no file
    sqlite.dispose()


def test_the_server_asks_the_loader_for_its_index_once_when_a_report_first_needs_it(api, patient, doctor, monkeypatch):
    """create_app no longer calls the keyword loader directly: it asks pgvector_store.load_reference_index with its own engine."""
    asked = []

    def fake(engine, embedder=None):
        asked.append(engine)
        return retrieval.BM25Index(CHUNKS)

    monkeypatch.setattr(pgvector_store, "load_reference_index", fake)
    assert api.app.state.rag_index is None and not asked  # lazy: nothing loaded at start-up
    safe_case(api, patient)
    report = api.get("/intakes/intake-1/doctor-report", headers=doctor).json()
    api.get("/intakes/intake-1/doctor-report", headers=doctor)
    assert asked == [api.app.state.engine]  # asked once, with the server's own engine
    assert report["evidence"]["items"]  # and what it returned reached the doctor's report


def test_with_pgvector_requested_on_sqlite_the_server_still_starts_and_the_report_has_no_evidence(api, patient, doctor, monkeypatch):
    monkeypatch.setenv(pgvector_store.BACKEND_ENV, "pgvector")
    monkeypatch.delenv(retrieval.CHUNKS_ENV, raising=False)
    safe_case(api, patient)
    reply = api.get("/intakes/intake-1/doctor-report", headers=doctor)
    assert reply.status_code == 200 and reply.json()["evidence"]["items"] == []


# ---------------------------------------------------------------- PostgreSQL tests (skipped without a pgvector database)

SERVER = os.environ.get("TEST_DATABASE_URL")


@pytest.fixture
def pg():
    if not SERVER:
        pytest.skip("set TEST_DATABASE_URL to a PostgreSQL database that has the pgvector extension")
    schema = f"rag_{uuid.uuid4().hex}"
    admin = create_engine(SERVER)
    try:
        with admin.begin() as c:
            c.execute(text("CREATE EXTENSION IF NOT EXISTS vector"))
            c.execute(text(f"CREATE SCHEMA {schema}"))
    except Exception as problem:  # noqa: BLE001 - the server has no pgvector installed
        admin.dispose()
        pytest.skip(f"this PostgreSQL has no pgvector extension: {problem}")
    engine = create_engine(f"{SERVER}{'&' if '?' in SERVER else '?'}options=-csearch_path%3D{schema}%2Cpublic")
    yield engine
    engine.dispose()
    with admin.begin() as c:
        c.execute(text(f"DROP SCHEMA {schema} CASCADE"))
    admin.dispose()


@pytest.fixture
def loaded(pg):
    embedder = HashEmbedder()
    assert ingest(pg, CHUNKS, embedder) == (5, 0)
    return PgVectorIndex(pg, embedder, min_similarity=0.0)


def test_ingest_stores_every_chunk_once_and_a_second_run_changes_nothing_else(pg):
    embedder = HashEmbedder()
    assert ingest(pg, CHUNKS, embedder) == (5, 0)
    assert ingest(pg, CHUNKS, embedder) == (5, 0)
    with pg.connect() as c:
        assert c.execute(text("SELECT COUNT(*) FROM rag_chunks")).scalar_one() == 5
    changed = [Chunk("sp:frozen:0", "Frozen shoulder is also called adhesive capsulitis.", "statpearls", "Frozen Shoulder", "shoulder")]
    ingest(pg, changed, embedder)
    with pg.connect() as c:
        assert c.execute(text("SELECT text FROM rag_chunks WHERE chunk_id = 'sp:frozen:0'")).scalar_one() == changed[0].text
        assert c.execute(text("SELECT COUNT(*) FROM rag_chunks")).scalar_one() == 5


def test_a_search_returns_the_closest_passage_first_with_a_score_and_the_required_credit(loaded):
    found = loaded.search("subacromial impingement painful arc overhead lifting", "shoulder", k=3)
    assert found[0].chunk_id == "sp:impingement:0" and found[0].source == "statpearls" and found[0].region == "shoulder"
    assert all(0.0 <= p.score <= 1.0 for p in found) and [p.score for p in found] == sorted((p.score for p in found), reverse=True)
    assert "StatPearls" in found[0].attribution and len(found) <= 3


def test_a_search_never_leaves_its_region(loaded):
    assert {p.region for p in loaded.search("anterior cruciate ligament knee twist pop", "shoulder", k=10)} == {"shoulder"}
    knee = loaded.search("anterior cruciate ligament knee twist pop", "knee", k=10)
    assert [p.chunk_id for p in knee] == ["sp:acl:0"]
    assert loaded.search("rotator cuff", "hip") == [] and loaded.search("rotator cuff", "") == []


def test_the_source_filter_and_the_limit_are_respected(loaded):
    only_books = loaded.search("rotator cuff acromion tendon", "shoulder", k=10, source="textbooks")
    assert [p.chunk_id for p in only_books] == ["tb:cuff:0"]
    assert len(loaded.search("shoulder", "shoulder", k=2)) == 2
    assert loaded.search("shoulder", "shoulder", k=0) == [] and loaded.search("   ", "shoulder") == []


def test_the_sources_and_regions_the_evidence_code_asks_for(loaded):
    assert loaded.sources() == ["statpearls", "textbooks"] and loaded.regions() == {"shoulder", "knee"} and len(loaded) == 5


def test_a_minimum_similarity_drops_weak_matches(pg):
    embedder = HashEmbedder()
    ingest(pg, CHUNKS, embedder)
    strict = PgVectorIndex(pg, embedder, min_similarity=0.9)
    assert strict.search("completely unrelated words about cooking pasta", "shoulder") == []
    stored_form = f"{CHUNKS[2].title}. {CHUNKS[2].text}"  # a chunk is stored as "title. text"
    assert strict.search(stored_form, "shoulder")[0].chunk_id == "sp:frozen:0"  # the same words are (nearly) identical
    weak = PgVectorIndex(pg, embedder, min_similarity=0.0).search("completely unrelated words about cooking pasta", "shoulder", k=3)
    assert weak and all(p.score < 0.9 for p in weak)  # without the limit the k nearest still come back: that is what the limit is for


def test_chunks_made_by_another_model_are_invisible_not_mixed_in(pg):
    ingest(pg, CHUNKS, HashEmbedder(name="model-a"))
    other = PgVectorIndex(pg, HashEmbedder(name="model-b"), min_similarity=0.0)
    assert len(other) == 0 and other.search("rotator cuff", "shoulder") == [] and other.sources() == []

def test_the_server_choice_ignores_chunks_made_by_another_model(pg, monkeypatch):
    ingest(pg, CHUNKS, HashEmbedder(name="model-a"))
    monkeypatch.setenv(pgvector_store.BACKEND_ENV, "pgvector")
    assert load_reference_index(pg, HashEmbedder(name="model-b")) is None
    assert isinstance(load_reference_index(pg, HashEmbedder(name="model-a")), PgVectorIndex)


def test_a_table_made_with_another_vector_size_is_refused_not_overwritten(pg):
    ingest(pg, CHUNKS[:1], HashEmbedder(dim=384))
    with pytest.raises(PgVectorError, match="384"):
        ingest(pg, CHUNKS[1:2], HashEmbedder(dim=64))
    with pg.connect() as c:
        assert c.execute(text("SELECT COUNT(*) FROM rag_chunks")).scalar_one() == 1


def test_a_forbidden_source_writes_nothing_even_when_the_table_exists(pg):
    embedder = HashEmbedder()
    ingest(pg, CHUNKS[:1], embedder)
    with pytest.raises(SourceNotAllowed):
        ingest(pg, [CHUNKS[1], Chunk("dd:1", "Synthetic record.", "ddxplus", "DDXPlus", "shoulder")], embedder)
    with pg.connect() as c:
        assert c.execute(text("SELECT COUNT(*) FROM rag_chunks")).scalar_one() == 1


def test_a_chunk_with_no_region_or_no_text_is_skipped_and_counted(pg):
    odd = [Chunk("x:1", "Text with no region.", "statpearls", "T", None), Chunk("x:2", "   ", "statpearls", "T", "shoulder"), CHUNKS[0]]
    assert ingest(pg, odd, HashEmbedder()) == (1, 2)


def test_duplicate_ids_in_one_input_are_refused(pg):
    with pytest.raises(PgVectorError, match="duplicate"):
        ingest(pg, [CHUNKS[0], CHUNKS[0]], HashEmbedder())


def test_a_source_that_is_no_longer_allowed_is_never_returned_even_if_it_is_still_stored(loaded, monkeypatch):
    real = pgvector_store._allowed
    monkeypatch.setattr(pgvector_store, "_allowed", lambda source: False if source == "textbooks" else real(source))
    assert [p.chunk_id for p in loaded.search("rotator cuff acromion tendon", "shoulder", k=10) if p.source == "textbooks"] == []
    assert "textbooks" not in loaded.sources()


def test_any_failure_at_search_time_means_no_evidence_never_a_crash(pg):
    embedder = HashEmbedder()
    ingest(pg, CHUNKS, embedder)
    index = PgVectorIndex(pg, embedder)
    pg.dispose()
    dead = create_engine("postgresql+psycopg://nobody:wrong@127.0.0.1:9/none", connect_args={"connect_timeout": 2})
    broken = PgVectorIndex(dead, embedder)
    assert broken.search("rotator cuff", "shoulder") == [] and broken.last_error
    assert broken.sources() == [] and len(broken) == 0
    assert index.search("rotator cuff", "shoulder")  # the working index still works after its pool was reset


def test_a_failing_embedder_means_no_evidence_never_a_crash(loaded):
    class Broken(HashEmbedder):
        def embed_query(self, text):
            raise EmbedderUnavailableError("model files are missing")

    index = PgVectorIndex(loaded._engine, Broken(), min_similarity=0.0)
    assert index.search("rotator cuff", "shoulder") == [] and "model files are missing" in (index.last_error or "")


def test_the_server_choice_returns_the_vector_store_when_chunks_of_the_model_exist(pg, monkeypatch):
    embedder = HashEmbedder()
    monkeypatch.setenv(pgvector_store.BACKEND_ENV, "pgvector")
    assert load_reference_index(pg, embedder) is None  # nothing stored yet: absent, with a warning
    ingest(pg, CHUNKS, embedder)
    assert isinstance(load_reference_index(pg, embedder), PgVectorIndex)


def test_the_doctor_evidence_works_on_top_of_the_vector_store_and_every_quote_is_word_for_word(loaded):
    ranking = [{"conditionId": "subacromial_impingement", "name": "Subacromial impingement",
                "matchedFacts": ["painful arc", "overhead lifting"]}]
    result = evidence.evidence_for(ranking, "shoulder_right_top", loaded)
    assert result["items"] and result["attribution"]
    for item in result["items"]:
        for passage in item["passages"]:
            stored = next(c for c in CHUNKS if c.chunk_id == passage["chunkId"])
            assert passage["quote"] in stored.text  # verbatim, never reworded
    knee = evidence.evidence_for(ranking, "knee_left", loaded)  # a knee report can only ever quote a knee chunk
    assert {p["chunkId"] for item in knee["items"] for p in item["passages"]} <= {"sp:acl:0"}
