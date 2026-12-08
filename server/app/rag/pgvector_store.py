"""The pgvector store: reference passages kept in PostgreSQL and searched by meaning. Draft, awaiting clinician review. Demo only.

It answers the same call as the keyword index (`search(query, region, k, source)` -> `Passage`), so the doctor-side evidence code
and the citation check do not change. The rules are enforced here, in code:

  * only chunks from a source that is allowed for retrieval are stored (the same gate as the keyword index), and a chunk of a
    source that is no longer allowed is never returned, even if it is still in the table;
  * a search is scoped to ONE region (and one source if given): a chunk of another region is never returned;
  * the vectors and the query are made by the SAME embedding model: the model name is stored with every chunk, and a search only
    looks at chunks made by the model it is using. Mixing models gives meaningless distances;
  * retrieved text is data, never instructions; the ranked differential still comes from code.

PostgreSQL only (the `vector` extension). On SQLite, or if anything fails at search time, retrieval is simply absent or empty:
the report is written without evidence, as when no corpus is configured. It never raises into the report.

The stored text is StatPearls (CC BY-NC-ND) and textbooks (team decision only): the database that holds it must stay private.
Never dump, share or commit it. See docs/rag-pgvector.md.

    python -m app.rag.pgvector_store init
    python -m app.rag.pgvector_store ingest <chunks.jsonl>
    python -m app.rag.pgvector_store stats
    python -m app.rag.pgvector_store search <region> <query...>
"""

import json
import logging
import os
import sys
from collections.abc import Sequence
from pathlib import Path
from typing import Any

from sqlalchemy import Engine, create_engine, text

from app.config import load_env
from app.rag.chunking import Chunk
from app.rag.embedder import Embedder, FastEmbedder, vector_literal
from app.rag.loaders import build_index_input
from app.rag.retrieval import DEFAULT_K, Passage, load_chunks_jsonl
from app.rag.sources import SOURCES, SourceNotAllowed, require

log = logging.getLogger(__name__)

BACKEND_ENV = "RAG_BACKEND"          # "pgvector" turns this store on; anything else keeps the keyword index
MIN_SIMILARITY_ENV = "RAG_MIN_SIMILARITY"
URL_ENV = "RAG_DATABASE_URL"       # a separate database for the passages; empty uses DATABASE_URL
LOCAL_HOSTS = frozenset({"127.0.0.1", "localhost", "::1"})
BATCH = 32
TABLE = "rag_chunks"


class PgVectorError(RuntimeError):
    pass


def schema_sql(dim: int) -> list[str]:
    """The statements that make the extension, the table and its indexes (safe to run twice). `dim` is the embedding size."""
    if not isinstance(dim, int) or isinstance(dim, bool) or not 1 <= dim <= 2000:
        raise PgVectorError("the embedding size must be a whole number from 1 to 2000")
    return [
        "CREATE EXTENSION IF NOT EXISTS vector",
        f"""CREATE TABLE IF NOT EXISTS {TABLE} (
            chunk_id  TEXT PRIMARY KEY,
            source    TEXT NOT NULL,
            region    TEXT NOT NULL,
            title     TEXT NOT NULL DEFAULT '',
            text      TEXT NOT NULL,
            meta_json TEXT NOT NULL DEFAULT '{{}}',
            model     TEXT NOT NULL,
            embedding vector({dim}) NOT NULL
        )""",
        f"CREATE INDEX IF NOT EXISTS {TABLE}_region_source_idx ON {TABLE} (region, source)",
        f"CREATE INDEX IF NOT EXISTS {TABLE}_embedding_idx ON {TABLE} USING hnsw (embedding vector_cosine_ops)",
    ]


def _require_postgres(engine: Engine) -> None:
    if engine.dialect.name != "postgresql":
        raise PgVectorError("the pgvector store needs PostgreSQL (set DATABASE_URL); SQLite has no vector type")


def ensure_schema(engine: Engine, dim: int) -> None:
    _require_postgres(engine)
    with engine.begin() as c:
        for statement in schema_sql(dim):
            c.execute(text(statement))


def stored_dimension(engine: Engine) -> int | None:
    """The size of the stored vectors, or None if the table does not exist yet."""
    _require_postgres(engine)
    with engine.connect() as c:
        row = c.execute(text(
            "SELECT atttypmod FROM pg_attribute WHERE attrelid = to_regclass(:t) AND attname = 'embedding' AND NOT attisdropped"),
            {"t": TABLE}).first()
    return int(row[0]) if row and row[0] and row[0] > 0 else None


def ingest(engine: Engine, chunks: Sequence[Chunk], embedder: Embedder) -> tuple[int, int]:
    """Store (or refresh) chunks with their vectors. Returns (stored, skipped). Re-running the same chunks changes nothing else.

    Refused before anything is written: a chunk whose source is not allowed for retrieval, and a table made with another
    embedding size. A chunk with no region is skipped (it could never be searched), as in the keyword index.
    """
    allowed = build_index_input(chunks)  # raises SourceNotAllowed
    usable = [c for c in allowed if c.region and c.text.strip()]
    ensure_schema(engine, embedder.dim)
    existing = stored_dimension(engine)
    if existing is not None and existing != embedder.dim:
        raise PgVectorError(f"the table holds {existing}-number vectors but this model makes {embedder.dim}: "
                            "use a new database or drop the table, then ingest again")
    ids = [c.chunk_id for c in usable]
    if len(set(ids)) != len(ids):
        raise PgVectorError("duplicate chunk ids in the input")
    stored = 0
    for start in range(0, len(usable), BATCH):
        batch = usable[start:start + BATCH]
        vectors = embedder.embed_passages([f"{c.title}. {c.text}" if c.title else c.text for c in batch])
        if len(vectors) != len(batch):
            raise PgVectorError("the embedder returned a different number of vectors than texts")
        with engine.begin() as conn:
            for chunk, vector in zip(batch, vectors, strict=True):
                conn.execute(text(f"""
                    INSERT INTO {TABLE} (chunk_id, source, region, title, text, meta_json, model, embedding)
                    VALUES (:id, :source, :region, :title, :text, :meta, :model, CAST(:vector AS vector))
                    ON CONFLICT (chunk_id) DO UPDATE SET source = EXCLUDED.source, region = EXCLUDED.region,
                        title = EXCLUDED.title, text = EXCLUDED.text, meta_json = EXCLUDED.meta_json,
                        model = EXCLUDED.model, embedding = EXCLUDED.embedding"""),
                    {"id": chunk.chunk_id, "source": chunk.source, "region": chunk.region, "title": chunk.title,
                     "text": chunk.text, "meta": json.dumps(chunk.meta, ensure_ascii=False), "model": embedder.name,
                     "vector": vector_literal(vector)})
                stored += 1
    return stored, len(allowed) - len(usable)


def _min_similarity(value: float | None) -> float:
    if value is not None:
        return value
    raw = os.environ.get(MIN_SIMILARITY_ENV, "").strip()
    try:
        return float(raw) if raw else 0.0
    except ValueError:
        return 0.0


class PgVectorIndex:
    """Searches the stored chunks of one region by cosine similarity. Same call as the keyword index."""

    def __init__(self, engine: Engine, embedder: Embedder, min_similarity: float | None = None) -> None:
        _require_postgres(engine)
        self._engine, self._embedder = engine, embedder
        #: Software policy, to tune with the real model: passages below this similarity are dropped. 0 keeps the k nearest.
        self.min_similarity = _min_similarity(min_similarity)
        self.last_error: str | None = None

    def _scalar(self, sql: str, **params: Any) -> Any:
        with self._engine.connect() as c:
            return c.execute(text(sql), params).scalar_one()

    def __len__(self) -> int:
        """How many stored chunks were made by THIS model."""
        try:
            return int(self._scalar(f"SELECT COUNT(*) FROM {TABLE} WHERE model = :m", m=self._embedder.name))
        except Exception:  # noqa: BLE001 - no table yet: nothing is stored
            return 0

    def regions(self) -> set[str]:
        with self._engine.connect() as c:
            return {r[0] for r in c.execute(text(f"SELECT DISTINCT region FROM {TABLE} WHERE model = :m"), {"m": self._embedder.name})}

    def sources(self) -> list[str]:
        """The sources present (and still allowed), in a stable order: the evidence code asks one search per source."""
        try:
            with self._engine.connect() as c:
                found = [r[0] for r in c.execute(text(f"SELECT DISTINCT source FROM {TABLE} WHERE model = :m ORDER BY source"),
                                                 {"m": self._embedder.name})]
        except Exception as problem:  # noqa: BLE001 - never raise into the report
            self.last_error = f"{type(problem).__name__}: {problem}"
            return []
        return [s for s in found if _allowed(s)]

    def search(self, query: str, region: str, k: int = DEFAULT_K, source: str | None = None) -> list[Passage]:
        """The k most similar passages inside `region` only (and `source`, if given). [] for no match, an unknown region, or any failure."""
        if not isinstance(query, str) or not query.strip() or k <= 0 or not region:
            return []
        try:
            vector = vector_literal(self._embedder.embed_query(query))
            sql = f"""SELECT chunk_id, text, source, title, region, 1 - (embedding <=> CAST(:q AS vector)) AS similarity
                      FROM {TABLE} WHERE region = :region AND model = :model {"AND source = :source" if source else ""}
                      ORDER BY embedding <=> CAST(:q AS vector), chunk_id LIMIT :limit"""
            params: dict[str, Any] = {"q": vector, "region": region, "model": self._embedder.name, "limit": k * 2}
            if source:
                params["source"] = source
            with self._engine.connect() as c:
                rows = c.execute(text(sql), params).mappings().all()
            self.last_error = None
        except Exception as problem:  # noqa: BLE001 - a database or model problem means "no evidence", never a crashed report
            self.last_error = f"{type(problem).__name__}: {problem}"
            log.warning("pgvector search failed: %s", self.last_error)
            return []
        out = []
        for r in rows:
            if r["source"] in SOURCES and _allowed(r["source"]) and float(r["similarity"]) >= self.min_similarity:
                out.append(Passage(r["chunk_id"], r["text"], r["source"], r["title"], r["region"],
                                   round(float(r["similarity"]), 6), SOURCES[r["source"]].citation))
        return out[:k]


def _allowed(source: str) -> bool:
    try:
        require(source, "retrieval")
    except (SourceNotAllowed, KeyError):
        return False
    return True


# ---------------------------------------------------------------- choosing the index at start-up


def rag_engine() -> Engine | None:
    """The database named by RAG_DATABASE_URL, so the reference text stays apart from the app data. None when it is not set.
    No app tables are made in it."""
    url = os.environ.get(URL_ENV, "").strip()
    return create_engine(url, pool_pre_ping=True) if url else None


def load_reference_index(engine: Engine, embedder: Embedder | None = None):
    """The index the server uses. RAG_BACKEND=pgvector on PostgreSQL: the vector store, if it holds chunks of the model in use.
    Otherwise the keyword index over RAG_CHUNKS_PATH, if set. Otherwise None (retrieval is simply absent). Never raises."""
    from app.rag import retrieval

    if os.environ.get(BACKEND_ENV, "").strip().lower() != "pgvector":
        return retrieval.load_index_from_env()
    try:
        index = PgVectorIndex(rag_engine() or engine, embedder or FastEmbedder())
        if len(index) == 0:
            log.warning("RAG_BACKEND=pgvector but no chunks made by %s are stored; run: python -m app.rag.pgvector_store ingest <file>",
                        index._embedder.name)
            return None
        return index
    except Exception as problem:  # noqa: BLE001 - SQLite, a missing package or a database problem: retrieval is absent, the server starts
        log.warning("RAG_BACKEND=pgvector is not usable (%s); retrieval is off", problem)
        return None


# ---------------------------------------------------------------- command line


def main(argv: list[str] | None = None) -> int:
    from app import db

    args = list(sys.argv[1:] if argv is None else argv)
    if not args or args[0] not in ("init", "ingest", "stats", "search"):
        print(__doc__)
        return 2
    load_env()
    engine = rag_engine() or db.make_engine()
    if args[0] in ("init", "ingest") and engine.url.host not in LOCAL_HOSTS:
        print(f"refused: the reference text may only be stored in a database on this computer. Set {URL_ENV}.", file=sys.stderr)
        return 1
    embedder = FastEmbedder()
    if args[0] == "init":
        ensure_schema(engine, embedder.dim)
        print(f"ready: table {TABLE}, {embedder.dim}-number vectors, model {embedder.name}")
        return 0
    if args[0] == "ingest" and len(args) == 2:
        stored, skipped = ingest(engine, load_chunks_jsonl(Path(args[1])), embedder)
        print(f"stored {stored} chunks ({skipped} skipped: no region or no text) with {embedder.name}. Keep this database private.")
        return 0
    if args[0] == "stats":
        with engine.connect() as c:
            rows = c.execute(text(f"SELECT region, source, model, COUNT(*) FROM {TABLE} GROUP BY 1, 2, 3 ORDER BY 1, 2, 3")).all()
        for region, source, model, count in rows:
            print(f"{region:10} {source:12} {model:28} {count}")
        print(f"total {sum(r[3] for r in rows)}")
        return 0
    if args[0] == "search" and len(args) >= 3:
        for p in PgVectorIndex(engine, embedder, min_similarity=0.0).search(" ".join(args[2:]), args[1]):
            print(f"{p.score:6.3f}  {p.chunk_id}  [{p.source}] {p.title}")
            print(f"        {p.text[:160]}")
        return 0
    print(__doc__)
    return 2


if __name__ == "__main__":
    raise SystemExit(main())
