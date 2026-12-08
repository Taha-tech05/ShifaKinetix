# Reference text in PostgreSQL with pgvector

Draft, awaiting clinician review. Demo only, not for real patients. Owner: Saud (server).

The doctor report can quote reference text (StatPearls, textbooks). There are two ways to find the right passages. Both answer the same
call, `search(query, region, k, source)`, so the evidence code, the citation check and the doctor report do not change.

| | Keyword index (the default) | pgvector store (this document) |
|---|---|---|
| How it finds passages | the words match (BM25) | the meaning is close (embeddings) |
| Where the text lives | a local file, read into memory at start-up | a table in PostgreSQL |
| Switch it on with | `RAG_CHUNKS_PATH=<file>` | `RAG_BACKEND=pgvector` (and `DATABASE_URL` on PostgreSQL) |
| Needs | nothing extra | PostgreSQL with the `vector` extension, and `fastembed` |

If neither is configured, or the vector store cannot be used, retrieval is simply **absent**: the report is written without evidence.
The server never fails to start because of it, and a failure at search time returns no passages, never an error.

## Rules kept in code (tests check each one)

- Only chunks of a source allowed for retrieval are stored (the same gate as the keyword index; DDXPlus and the priors are refused), and a
  chunk whose source is no longer allowed is never returned, even if it is still in the table.
- A search is scoped to **one region** (and one source if given). A knee question never gets a shoulder passage.
- The vectors and the query come from the **same model**. The model name is stored with every chunk and a search only looks at chunks made
  by the model it uses, so switching models never mixes meaningless distances. A table made with a different vector size is refused.
- Every passage still carries its source credit, a quote is still checked word for word, and the ranked differential still comes from code.
- The embedding model runs **on this computer** (fastembed, ONNX). No chunk and no query leaves the machine.

## Set it up on a laptop

1. **Start PostgreSQL with pgvector** (needs Docker Desktop running):
   ```
   docker compose up -d db
   ```
   It listens on `127.0.0.1:5433` (not 5432, so it cannot clash with another PostgreSQL, for example one inside WSL). To stop it:
   `docker compose down` (the data stays); `docker compose down -v` also deletes the data.
2. **Install the embedding package** (optional, not part of the main requirements; about 130 MB of model files download on first use):
   ```
   cd server
   pip install -r requirements-rag.txt
   ```
3. **Point the server at the database.** In `server/.env`:
   ```
   DATABASE_URL=postgresql+psycopg://postgres:postgres@127.0.0.1:5433/shifakinetix
   RAG_BACKEND=pgvector
   ```
   Use `127.0.0.1`, not `localhost`: on Windows `localhost` may try IPv6 first and stall.
4. **Create the app tables once**: `alembic upgrade head` (from `server`). The vector table is **not** part of the migrations on
   purpose: a plain PostgreSQL without the extension must still be able to run `alembic upgrade head`.
5. **Load the chunks** (the local file you already built; this embeds every chunk and can take a few minutes):
   ```
   python -m app.rag.pgvector_store ingest C:\path\to\rag_shoulder_all.jsonl
   python -m app.rag.pgvector_store stats
   ```
   Running `ingest` again with the same file changes nothing else (a chunk id is stored once; its text and vector are refreshed).
6. **Look at what it finds** (prints the similarity of each passage):
   ```
   python -m app.rag.pgvector_store search shoulder painful arc overhead lifting
   ```
7. Start the server as usual. The first doctor report loads the index.

## Settings (`server/.env`)

| Variable | Meaning | Default |
|---|---|---|
| `RAG_BACKEND` | `pgvector` turns the vector store on; anything else keeps the keyword index | empty |
| `RAG_DATABASE_URL` | a separate database for the passages, so `DATABASE_URL` can stay on the hosted database. `init` and `ingest` refuse any database that is not on this computer | empty (uses `DATABASE_URL`) |
| `RAG_CHUNKS_PATH` | the local chunk file of the keyword index | empty |
| `RAG_EMBED_MODEL` | the embedding model | `BAAI/bge-small-en-v1.5` (384 numbers per text) |
| `RAG_MIN_SIMILARITY` | passages less similar than this (0 to 1) are dropped. **Software policy, not a medical number: tune it with the real model.** | `0` (the k nearest) |

With a similarity of `0` a query always gets its nearest passages, even weak ones. The doctor evidence code only shows a sentence that
shares distinctive words with the condition and passes the citation check, so a weak passage is dropped there, but you should still look
at real scores with the `search` command and set `RAG_MIN_SIMILARITY` from them.

## Keep it private

The table holds StatPearls text (CC BY-NC-ND) and textbook text (allowed by a team decision, not a licence). **Never dump, share, back up to
a public place or commit this database.** The chunk files stay out of git for the same reason (`docs/rag-corpora.md`). The docker password
in `docker-compose.yml` is a throw-away local default on a port bound to this computer only: never reuse it.

## What is not verified yet

- The tests use a deterministic stand-in embedder, so they prove the store's mechanics (scoping, refusals, ordering, citations) against a
  real pgvector database, in CI too. They say **nothing about retrieval quality**: that needs the real model on the real chunks.
- A first comparison of the keyword index and the vector store on 20 questions is in `docs/rag-eval.md` (run it with
  `python -m app.rag.retrieval_eval`). The sample is small and the question set is a starter set. Hybrid search (both together) is a possible next
  step; it is not built.
- No clinician has reviewed which passages are returned.

## Commands

```
python -m app.rag.pgvector_store init                       create the extension and the table (ingest does this too)
python -m app.rag.pgvector_store ingest <chunks.jsonl>      embed and store
python -m app.rag.pgvector_store stats                      chunks per region, source and model
python -m app.rag.pgvector_store search <region> <query...> the nearest passages, with scores
```
