"""Split long text into overlapping chunks, keeping source info for citations."""

from dataclasses import dataclass, field


@dataclass
class Chunk:
    chunk_id: str
    text: str
    source: str  # key in sources.SOURCES
    title: str = ""
    region: str | None = None  # e.g. "shoulder"; set by the keyword filter
    meta: dict = field(default_factory=dict)


def chunk_text(text: str, max_words: int = 180, overlap: int = 30) -> list[str]:
    """Word-based chunks of ~max_words with `overlap` words shared between neighbours."""
    if overlap >= max_words:
        raise ValueError("overlap must be smaller than max_words")
    words = text.split()
    if not words:
        return []
    step = max_words - overlap
    out = []
    for start in range(0, len(words), step):
        out.append(" ".join(words[start : start + max_words]))
        if start + max_words >= len(words):
            break
    return out
