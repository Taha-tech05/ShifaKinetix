"""Does retrieval find the right reference text? Keyword index (BM25) against the pgvector store. Draft, awaiting clinician review. Demo only.

For each question in an evaluation set the module asks the index for the top k passages of one region and checks whether a passage is
about the expected topic. It reports hit rates and the mean reciprocal rank, per backend, and lists the misses so a person can look.

What counts as a hit (set by the evaluation file, never guessed here):
  * strict:  a passage whose TITLE contains one of the expected words (StatPearls titles are "Condition -- Section ...");
  * lenient: the title OR the passage text contains one. A textbook chunk has only the book name as title, so it can only ever be a
             lenient hit; the lenient rate is therefore the fair one when textbooks are in the index.
A question is "answerable" when at least one chunk in the corpus has an expected word in its title. The strict rate is computed over
answerable questions only, and the others are listed, so a gap in the corpus is not blamed on the search.

This measures SEARCH, not medicine. The expected words are topic labels for retrieval tests (chapter names), not clinical statements,
and a clinician has not reviewed them. A good score does not make a passage correct or safe to show: the doctor report still shows only
a quoted sentence that passes the citation check, and still only to the doctor.

    python -m app.rag.retrieval_eval [eval_set.json] --chunks <chunks.jsonl> [--k 5] [--backend keyword|vector|both]
"""

import argparse
import json
import os
import sys
from collections.abc import Sequence
from dataclasses import dataclass, field
from pathlib import Path
from typing import Any

from app.rag.chunking import Chunk
from app.rag.retrieval import (
    CHUNKS_ENV,
    BM25Index,
    Passage,
    Retriever,
    load_chunks_jsonl,
)

DEFAULT_SET = Path(__file__).resolve().parents[2] / "data" / "rag_eval_set.json"
KS = (1, 3, 5)


@dataclass(frozen=True)
class EvalQuery:
    id: str
    query: str
    expect_any: tuple[str, ...]
    origin: str


@dataclass
class QueryResult:
    query: EvalQuery
    answerable: bool
    passages: list[Passage] = field(default_factory=list)
    strict_rank: int | None = None   # 1-based rank of the first strict hit, or None
    lenient_rank: int | None = None


def load_eval_set(path: Path) -> tuple[str, list[EvalQuery]]:
    """Read and check an evaluation file. Refuses anything unlabelled, duplicated or empty."""
    data = json.loads(Path(path).read_text(encoding="utf-8"))
    if "draft, awaiting clinician review" not in str(data.get("label", "")):
        raise ValueError(f"{path}: the label must say 'draft, awaiting clinician review'")
    region = data.get("region")
    if not isinstance(region, str) or not region.strip():
        raise ValueError(f"{path}: a region is required")
    queries: list[EvalQuery] = []
    seen: set[str] = set()
    for item in data.get("queries", []):
        qid, text, expect = item.get("id"), item.get("query"), item.get("expectTitleAny")
        if not isinstance(qid, str) or not qid or qid in seen:
            raise ValueError(f"{path}: a query id is missing or repeated: {qid!r}")
        if not isinstance(text, str) or not text.strip():
            raise ValueError(f"{path}: {qid} has no query text")
        if not isinstance(expect, list) or not expect or not all(isinstance(w, str) and w.strip() for w in expect):
            raise ValueError(f"{path}: {qid} needs a non-empty list of expected words")
        seen.add(qid)
        queries.append(EvalQuery(qid, text.strip(), tuple(w.strip() for w in expect), str(item.get("origin", ""))))
    if not queries:
        raise ValueError(f"{path}: no queries")
    return region.strip(), queries


def _has(text: str, words: Sequence[str]) -> bool:
    low = text.casefold()
    return any(w.casefold() in low for w in words)


def title_hit(passage: Passage, expect: Sequence[str]) -> bool:
    return _has(passage.title, expect)


def lenient_hit(passage: Passage, expect: Sequence[str]) -> bool:
    return _has(passage.title, expect) or _has(passage.text, expect)


def answerable(corpus: Sequence[Chunk], region: str, expect: Sequence[str]) -> bool:
    """True when some chunk of the region has an expected word in its title (so a strict hit is possible at all)."""
    return any(c.region == region and _has(c.title, expect) for c in corpus)


def evaluate(index: Retriever, queries: Sequence[EvalQuery], region: str, corpus: Sequence[Chunk], k: int = max(KS)) -> list[QueryResult]:
    results = []
    for q in queries:
        found = index.search(q.query, region, k=k)
        result = QueryResult(q, answerable(corpus, region, q.expect_any), found)
        for rank, passage in enumerate(found, 1):
            if result.strict_rank is None and title_hit(passage, q.expect_any):
                result.strict_rank = rank
            if result.lenient_rank is None and lenient_hit(passage, q.expect_any):
                result.lenient_rank = rank
        results.append(result)
    return results


def summarise(results: Sequence[QueryResult]) -> dict[str, Any]:
    """Hit rates at 1, 3 and 5, and the mean reciprocal rank. Strict over answerable questions; lenient over all."""
    strict_set = [r for r in results if r.answerable]

    def rate(rows: Sequence[QueryResult], key: str, k: int) -> float | None:
        if not rows:
            return None
        return sum(1 for r in rows if (getattr(r, key) is not None and getattr(r, key) <= k)) / len(rows)

    def mrr(rows: Sequence[QueryResult], key: str) -> float | None:
        return sum(1 / getattr(r, key) for r in rows if getattr(r, key)) / len(rows) if rows else None

    return {
        "questions": len(results), "answerable": len(strict_set),
        "strict": {k: rate(strict_set, "strict_rank", k) for k in KS} | {"mrr": mrr(strict_set, "strict_rank")},
        "lenient": {k: rate(results, "lenient_rank", k) for k in KS} | {"mrr": mrr(results, "lenient_rank")},
        "textbook_share_in_top5": _share(results, "textbooks"),
    }


def _share(results: Sequence[QueryResult], source: str) -> float | None:
    total = sum(len(r.passages) for r in results)
    return sum(1 for r in results for p in r.passages if p.source == source) / total if total else None


def _pct(value: float | None) -> str:
    return "  n/a" if value is None else f"{value * 100:5.1f}%"


def render(name: str, results: Sequence[QueryResult], show_misses: bool = True) -> str:
    s = summarise(results)
    lines = [f"== {name}: {s['questions']} questions, {s['answerable']} answerable by title",
             "              hit@1   hit@3   hit@5     MRR"]
    for label in ("strict", "lenient"):
        row = s[label]
        lines.append(f"  {label:8} {_pct(row[1])} {_pct(row[3])} {_pct(row[5])}  {row['mrr'] if row['mrr'] is None else round(row['mrr'], 3)}")
    lines.append(f"  textbook share of the returned passages: {_pct(s['textbook_share_in_top5'])}")
    kinds = sorted({r.query.origin.split(" (")[0] for r in results})
    if len(kinds) > 1:
        lines.append("  by kind of question (hit@3, strict over answerable / lenient over all):")
        for kind in kinds:
            rows = [r for r in results if r.query.origin.split(" (")[0] == kind]
            part = summarise(rows)
            lines.append(f"    {kind:32} {len(rows):2} questions   strict {_pct(part['strict'][3])}   lenient {_pct(part['lenient'][3])}")
    unanswerable = [r.query.id for r in results if not r.answerable]
    if unanswerable:
        lines.append(f"  no chunk title has the expected words (not a search failure): {', '.join(unanswerable)}")
    if show_misses:
        for r in results:
            if r.answerable and (r.strict_rank is None or r.strict_rank > 3):
                lines.append(f"  MISS@3  {r.query.id}: {r.query.query!r}")
                for p in r.passages[:3]:
                    lines.append(f"            {p.score:.3f} [{p.source}] {p.title[:90]}")
    return "\n".join(lines)


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description=__doc__.split("\n\n")[0])
    parser.add_argument("eval_set", nargs="?", default=str(DEFAULT_SET))
    parser.add_argument("--chunks", default=os.environ.get(CHUNKS_ENV, ""), help="the local chunk file (also used by the keyword index)")
    parser.add_argument("--k", type=int, default=max(KS))
    parser.add_argument("--backend", choices=("keyword", "vector", "both"), default="both")
    args = parser.parse_args(argv)
    if not args.chunks or not Path(args.chunks).is_file():
        print("a chunk file is needed: --chunks <file> or RAG_CHUNKS_PATH (it is never in the repository)", file=sys.stderr)
        return 2
    region, queries = load_eval_set(Path(args.eval_set))
    corpus = load_chunks_jsonl(Path(args.chunks))
    print(f"region {region}, {len(queries)} questions, corpus {len([c for c in corpus if c.region == region])} chunks, k={args.k}\n")
    if args.backend in ("keyword", "both"):
        print(render("keyword index (BM25)", evaluate(BM25Index(corpus), queries, region, corpus, args.k)), "\n")
    if args.backend in ("vector", "both"):
        try:
            from app import db
            from app.rag.embedder import FastEmbedder
            from app.rag.pgvector_store import PgVectorIndex

            index = PgVectorIndex(db.make_engine(), FastEmbedder(), min_similarity=0.0)
            if len(index) == 0:
                raise RuntimeError("no chunks of this model are stored; run: python -m app.rag.pgvector_store ingest <file>")
            print(render("pgvector store", evaluate(index, queries, region, corpus, args.k)), "\n")
        except Exception as problem:  # noqa: BLE001 - the keyword report above is still useful
            print(f"== pgvector store: not run ({type(problem).__name__}: {problem})", file=sys.stderr)
            return 1 if args.backend == "vector" else 0
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
