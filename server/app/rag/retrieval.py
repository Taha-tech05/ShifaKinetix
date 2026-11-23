"""Region-scoped retrieval and citation checking for the doctor-side write-up.

Draft, awaiting clinician review. Demo only, not for real patients.

Rules this module enforces in code, not in a prompt:
  * only chunks from a source whose role is "retrieval" and whose licence is confirmed can be indexed;
  * a search is scoped to ONE region: a chunk from another region (or with no region) is never returned;
  * every passage carries its source attribution (StatPearls is CC BY-NC-ND: credit, quote verbatim, never reword);
  * a citation is accepted only if its chunk id was among the passages retrieved for THAT question and its quote
    appears word for word in that chunk. Anything else is reported, never silently kept.

Retrieved text is untrusted data (it is a book, but it is still text that a model will read): it is returned as
data and never executed or followed. The ranked differential still comes from code; retrieval only supplies
the evidence the write-up may quote.

The index here is lexical (BM25), pure Python, no new dependency. A vector store (pgvector) can replace
`BM25Index` later behind the same `Retriever` interface (`search(query, region, k)`).
"""

import json
import math
import os
import re
import unicodedata
from collections import Counter
from collections.abc import Iterable
from dataclasses import dataclass, field
from pathlib import Path
from typing import Protocol

from app.rag.chunking import Chunk
from app.rag.loaders import build_index_input
from app.rag.sources import SOURCES

#: Environment variable holding the path to the local chunk file (never committed: see docs/rag-corpora.md).
CHUNKS_ENV = "RAG_CHUNKS_PATH"
DEFAULT_K = 5
MIN_QUOTE_WORDS = 4  # a shorter "quote" proves nothing

_TOKEN = re.compile(r"\w+", re.UNICODE)
_STOPWORDS = frozenset(
    ["a", "an", "and", "are", "as", "at", "be", "but", "by", "for", "from", "has", "have", "in", "is", "it", "its", "of", "on", "or", "that", "the", "this", "to", "was", "were", "with"]
)
_K1, _B = 1.5, 0.75  # the usual BM25 constants


def _fold(text: str) -> str:
    return unicodedata.normalize("NFKC", text).casefold()


def tokenize(text: str) -> list[str]:
    return [t for t in _TOKEN.findall(_fold(text)) if t not in _STOPWORDS]


def words(text: str) -> list[str]:
    """Words for quote matching: folded, punctuation ignored, so line breaks and spacing do not matter."""
    return _TOKEN.findall(_fold(text))


@dataclass(frozen=True)
class Passage:
    chunk_id: str
    text: str
    source: str
    title: str
    region: str
    score: float
    attribution: str = field(default="")  # the source's required credit, shown wherever the text is shown


class Retriever(Protocol):
    def search(self, query: str, region: str, k: int = DEFAULT_K, source: str | None = None) -> list[Passage]: ...


class BM25Index:
    """Lexical index over allowed chunks, searched one region at a time."""

    def __init__(self, chunks: Iterable[Chunk]):
        self._chunks = [c for c in build_index_input(chunks) if c.region]  # raises for a forbidden source
        self._tf = [Counter(tokenize(f"{c.title} {c.text}")) for c in self._chunks]
        self._length = [sum(tf.values()) for tf in self._tf]
        df: Counter[str] = Counter()
        for tf in self._tf:
            df.update(tf.keys())
        self._df = df
        self._by_id = {c.chunk_id: i for i, c in enumerate(self._chunks)}
        if len(self._by_id) != len(self._chunks):
            raise ValueError("duplicate chunk ids in the index")

    def __len__(self) -> int:
        return len(self._chunks)

    def regions(self) -> set[str]:
        return {c.region for c in self._chunks if c.region}

    def sources(self) -> list[str]:
        """The sources present in the index, in a stable order."""
        return sorted({c.source for c in self._chunks})

    def search(self, query: str, region: str, k: int = DEFAULT_K, source: str | None = None) -> list[Passage]:
        """The k best passages for `query` inside `region` only (and inside `source`, if given).

        Empty for an unknown region or no match.
        """
        terms = tokenize(query)
        if not terms or k <= 0 or not region:
            return []
        candidates = [i for i, c in enumerate(self._chunks) if c.region == region and source in (None, c.source)]
        if not candidates:
            return []
        n = len(self._chunks)
        avg = (sum(self._length[i] for i in candidates) / len(candidates)) or 1.0
        scored: list[tuple[float, int]] = []
        for i in candidates:
            score = 0.0
            for term in set(terms):
                f = self._tf[i].get(term, 0)
                if not f:
                    continue
                idf = math.log(1 + (n - self._df[term] + 0.5) / (self._df[term] + 0.5))
                score += idf * f * (_K1 + 1) / (f + _K1 * (1 - _B + _B * self._length[i] / avg))
            if score > 0:
                scored.append((score, i))
        scored.sort(key=lambda s: (-s[0], self._chunks[s[1]].chunk_id))  # ties broken by id: stable output
        return [self._passage(i, s) for s, i in scored[:k]]

    def _passage(self, index: int, score: float) -> Passage:
        c = self._chunks[index]
        return Passage(c.chunk_id, c.text, c.source, c.title, c.region or "", round(score, 6),
                       SOURCES[c.source].citation)


# ---------------------------------------------------------------- loading the local corpus


def load_chunks_jsonl(path: Path) -> list[Chunk]:
    """Read chunks written locally (one JSON object per line: chunk_id, text, source, title, region)."""
    chunks: list[Chunk] = []
    with Path(path).open(encoding="utf-8") as f:
        for number, line in enumerate(f, 1):
            if not line.strip():
                continue
            rec = json.loads(line)
            missing = {"chunk_id", "text", "source", "region"} - set(rec)
            if missing:
                raise ValueError(f"{path}:{number}: missing {sorted(missing)}")
            chunks.append(Chunk(rec["chunk_id"], rec["text"], rec["source"], rec.get("title", ""), rec["region"],
                                rec.get("meta", {})))
    return chunks


def save_chunks_jsonl(chunks: Iterable[Chunk], path: Path) -> int:
    """Write allowed chunks to a LOCAL file. The caller keeps it out of the repo (CC BY-NC-ND: no redistribution)."""
    count = 0
    with Path(path).open("w", encoding="utf-8") as f:
        for c in build_index_input(chunks):
            f.write(json.dumps({"chunk_id": c.chunk_id, "text": c.text, "source": c.source, "title": c.title,
                                "region": c.region, "meta": c.meta}, ensure_ascii=False) + "\n")
            count += 1
    return count


def load_index_from_env() -> BM25Index | None:
    """The index over the local chunk file, or None when none is configured (retrieval is then simply absent)."""
    path = os.environ.get(CHUNKS_ENV, "").strip()
    if not path or not Path(path).is_file():
        return None
    return BM25Index(load_chunks_jsonl(Path(path)))


# ---------------------------------------------------------------- citation checking


@dataclass(frozen=True)
class Citation:
    chunk_id: str
    quote: str


@dataclass(frozen=True)
class CitationProblem:
    chunk_id: str
    reason: str  # not_retrieved | quote_not_verbatim | quote_too_short | empty_quote


def _contains_words(haystack: list[str], needle: list[str]) -> bool:
    n = len(needle)
    return n > 0 and any(haystack[i : i + n] == needle for i in range(len(haystack) - n + 1))


def check_citations(citations: Iterable[Citation], retrieved: Iterable[Passage]) -> list[CitationProblem]:
    """Problems with the citations of one write-up, checked against the passages retrieved for that question.

    A citation passes only if its chunk id was retrieved for this question and its quote appears in that chunk
    word for word (case, punctuation and spacing ignored). An invented id, a paraphrase, or a quote lifted from a
    chunk that was not retrieved are all reported. An empty list means every citation holds.
    """
    by_id = {p.chunk_id: p for p in retrieved}
    problems: list[CitationProblem] = []
    for citation in citations:
        passage = by_id.get(citation.chunk_id)
        quote = words(citation.quote)
        if passage is None:
            problems.append(CitationProblem(citation.chunk_id, "not_retrieved"))
        elif not quote:
            problems.append(CitationProblem(citation.chunk_id, "empty_quote"))
        elif len(quote) < MIN_QUOTE_WORDS:
            problems.append(CitationProblem(citation.chunk_id, "quote_too_short"))
        elif not _contains_words(words(passage.text), quote):
            problems.append(CitationProblem(citation.chunk_id, "quote_not_verbatim"))
    return problems


_MARKER = re.compile(r"\[\[([^\[\]\s]+)\]\]")


def cited_ids(text: str) -> list[str]:
    """Chunk ids a write-up refers to with [[chunk-id]] markers, in order, without repeats."""
    seen: dict[str, None] = {}
    for match in _MARKER.finditer(text):
        seen.setdefault(match.group(1))
    return list(seen)


def check_markers(text: str, retrieved: Iterable[Passage]) -> list[CitationProblem]:
    """Every [[chunk-id]] marker in a write-up must name a passage retrieved for this question."""
    known = {p.chunk_id for p in retrieved}
    return [CitationProblem(i, "not_retrieved") for i in cited_ids(text) if i not in known]


def attribution_for(passages: Iterable[Passage]) -> list[str]:
    """The credit lines to show beside any retrieved text, one per source, in a stable order."""
    return sorted({p.attribution for p in passages if p.attribution})


# ---------------------------------------------------------------- building the local chunk file


def build_region_file(source_jsonl: Path, out_path: Path, region: str, source: str = "statpearls") -> tuple[int, int]:
    """(records read, chunks kept): tag each record of a local MedRAG-style JSONL with `region` and keep those that match.

    Uses the same MSK and region keyword filter as the rest of the pipeline. The output stays on this machine.
    """
    # imported here: loading the keyword lists is slow
    from app.rag.msk_filter import MskClassifier

    classifier = MskClassifier(region, only_region=False)
    kept: list[Chunk] = []
    read = 0
    with Path(source_jsonl).open(encoding="utf-8") as f:
        for line in f:
            if not line.strip():
                continue
            read += 1
            rec = json.loads(line)
            title = rec.get("title", "")
            text = rec.get("content") or rec.get("contents") or ""
            if classifier.classify(f"{title} {text}").region == region:
                kept.append(Chunk(str(rec.get("id", title)), text, source, title, region))
    return read, save_chunks_jsonl(kept, out_path)


def merge_chunk_files(paths: list[Path], out_path: Path) -> int:
    """Combine local chunk files (for example StatPearls and textbooks) into one. Every chunk is re-checked on the way."""
    chunks: list[Chunk] = []
    for path in paths:
        chunks.extend(load_chunks_jsonl(path))
    BM25Index(chunks)  # refuses a duplicate id or a source that is not allowed, before anything is written
    return save_chunks_jsonl(chunks, out_path)


def main(argv: list[str] | None = None) -> int:
    """python -m app.rag.retrieval build <source.jsonl> <out.jsonl> <region> [source-key]
    python -m app.rag.retrieval merge <out.jsonl> <chunks.jsonl> [<chunks.jsonl> ...]
    python -m app.rag.retrieval search <chunks.jsonl> <region> <query...>"""
    import sys

    args = list(sys.argv[1:] if argv is None else argv)
    if args[:1] == ["build"] and len(args) in (4, 5):
        read, kept = build_region_file(Path(args[1]), Path(args[2]), args[3], *args[4:])
        print(f"read {read} records, kept {kept} {args[3]} chunks -> {args[2]} (keep this file out of git)")
        return 0
    if args[:1] == ["merge"] and len(args) >= 3:
        total = merge_chunk_files([Path(a) for a in args[2:]], Path(args[1]))
        print(f"merged {len(args) - 2} files, {total} chunks -> {args[1]} (keep this file out of git)")
        return 0
    if args[:1] == ["search"] and len(args) >= 4:
        index = BM25Index(load_chunks_jsonl(Path(args[1])))
        for p in index.search(" ".join(args[3:]), args[2]):
            print(f"{p.score:7.2f}  {p.chunk_id}  [{p.source}] {p.title}")
            print(f"         {p.text[:160]}")
        return 0
    print(main.__doc__)
    return 2


if __name__ == "__main__":
    raise SystemExit(main())
