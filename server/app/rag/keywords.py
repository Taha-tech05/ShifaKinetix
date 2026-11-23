"""Three-layer keyword filter that decides if a text chunk is about a body region.

Layers (from shared/rag/keywords_<region>.json): official, clinical, colloquial.
Ambiguous terms such as "ganglion" never qualify a chunk on their own.
Demo only, not for real patients. Content is draft, awaiting clinician review.
"""

import json
import re
from dataclasses import dataclass, field
from pathlib import Path

SHARED_RAG = Path(__file__).resolve().parents[3] / "shared" / "rag"
CONTEXT_WORDS = 6  # words checked on each side of an ambiguous term


@dataclass
class KeywordMatch:
    layers: dict[str, list[str]] = field(default_factory=dict)  # layer -> terms found
    ambiguous: dict[str, bool] = field(default_factory=dict)  # term -> context agrees?

    @property
    def matched(self) -> bool:
        """True only if a real (non-ambiguous) layer term was found."""
        return any(self.layers.values())


def load_keywords(region: str = "shoulder", path: Path | None = None) -> dict:
    p = path or SHARED_RAG / f"keywords_{region}.json"
    return json.loads(p.read_text(encoding="utf-8"))


def _words(text: str) -> list[str]:
    return re.findall(r"[\w']+", text.lower())


def _has_phrase(text: str, phrase: str) -> bool:
    return re.search(r"(?<!\w)" + re.escape(phrase.lower()) + r"(?!\w)", text.lower()) is not None


def _ambiguous_context_ok(text: str, term: str, rule: dict) -> bool:
    words = _words(text)
    for i, w in enumerate(words):
        if w != term:
            continue
        window = " ".join(words[max(0, i - CONTEXT_WORDS) : i + CONTEXT_WORDS + 1])
        if any(_has_phrase(window, bad) for bad in rule.get("reject_if_context", [])):
            continue
        if any(_has_phrase(window, good) for good in rule.get("require_any_context", [])):
            return True
    return False


def match_text(text: str, keywords: dict) -> KeywordMatch:
    result = KeywordMatch()
    for layer, body in keywords["layers"].items():
        hits = [t for t in body["terms"] if _has_phrase(text, t)]
        if hits:
            result.layers[layer] = hits
    for term, rule in keywords.get("ambiguous", {}).items():
        if _has_phrase(text, term):
            result.ambiguous[term] = _ambiguous_context_ok(text, term, rule)
    return result
