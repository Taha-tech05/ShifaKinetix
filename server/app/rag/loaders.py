"""Loaders for the clinical data sources. They read LOCAL files only (no scraping).

Demo only, not for real patients. Content is draft, awaiting clinician review.
"""

import csv
import json
from collections.abc import Iterable, Iterator
from pathlib import Path

from app.rag.chunking import Chunk, chunk_text
from app.rag.msk_filter import MskClassifier
from app.rag.sources import require


def filtered_chunks(
    source: str, doc_id: str, title: str, text: str, classifier: MskClassifier
) -> Iterator[Chunk]:
    """Chunk one document and keep only what passes the MSK filter (and the region, if set).

    Every corpus goes through this, so non-MSK text (malaria, diabetes, ...) never gets in.
    """
    for i, piece in enumerate(chunk_text(text)):
        c = classifier.classify(f"{title} {piece}")
        if classifier.keep(c):
            yield Chunk(f"{source}:{doc_id}:{i}", piece, source, title, c.region, c.meta)


def load_medrag_jsonl(path: Path, source: str, region: str | None = "shoulder") -> Iterator[Chunk]:
    """Read a MedRAG-style JSONL file (fields: id, title, content) for statpearls/textbooks.

    Raises SourceNotAllowed if the corpus licence is not confirmed. Keeps only MSK chunks,
    and only those for `region` if one is given (region=None keeps all MSK chunks).
    """
    require(source, "retrieval")
    classifier = MskClassifier(region)
    with Path(path).open(encoding="utf-8") as f:
        for line in f:
            if not line.strip():
                continue
            rec = json.loads(line)
            text = rec.get("content") or rec.get("contents") or ""
            title = rec.get("title", "")
            yield from filtered_chunks(source, str(rec.get("id", title)), title, text, classifier)


def load_statpearls_text(path: Path, title: str, region: str | None = "shoulder") -> Iterator[Chunk]:
    """Chunk a plain-text StatPearls chapter downloaded via the NCBI FTP/OAI service."""
    require("statpearls", "retrieval")
    text = Path(path).read_text(encoding="utf-8")
    yield from filtered_chunks("statpearls", title, title, text, MskClassifier(region))


def load_ddxplus_cases(csv_path: Path) -> list[dict]:
    """Load DDXPlus patients as TEST CASES. Columns: AGE, SEX, PATHOLOGY, EVIDENCES, ...

    Evaluation only: these cases can never be turned into retrieval chunks
    (see build_index_input).
    """
    require("ddxplus", "eval_only")
    cases = []
    with Path(csv_path).open(encoding="utf-8", newline="") as f:
        for row in csv.DictReader(f):
            evidences = row.get("EVIDENCES", "")
            try:
                parsed = json.loads(evidences.replace("'", '"'))
            except json.JSONDecodeError:
                parsed = []
            cases.append({"age": row.get("AGE"), "sex": row.get("SEX"),
                          "truth": row.get("PATHOLOGY"), "evidences": parsed})
    return cases


def build_index_input(chunks: Iterable[Chunk]) -> list[Chunk]:
    """The only gate into the vector store. Refuses anything not allowed for retrieval."""
    out = list(chunks)
    for c in out:
        require(c.source, "retrieval")
    return out
