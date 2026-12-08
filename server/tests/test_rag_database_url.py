"""RAG_DATABASE_URL keeps the reference text apart from the app database."""

from app.rag import pgvector_store


def test_unset_means_no_separate_database(monkeypatch):
    monkeypatch.delenv(pgvector_store.URL_ENV, raising=False)
    assert pgvector_store.rag_engine() is None


def test_set_points_at_that_database(monkeypatch):
    monkeypatch.setenv(pgvector_store.URL_ENV, "postgresql+psycopg://u:p@127.0.0.1:5433/x")
    assert pgvector_store.rag_engine().url.port == 5433


def test_loading_into_a_remote_database_is_refused(monkeypatch, capsys):
    monkeypatch.setattr(pgvector_store, "load_env", list)
    monkeypatch.setenv(pgvector_store.URL_ENV, "postgresql+psycopg://u:p@db.example.com:5432/x")
    assert pgvector_store.main(["ingest", "chunks.jsonl"]) == 1
    assert "refused" in capsys.readouterr().err
