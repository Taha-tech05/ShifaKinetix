"""Two-stage filter for RAG text.

Stage 1 (MSK): is the text about bones, muscles, joints, tendons or the spine at all?
    Drops malaria, diabetes, heart disease, etc. before anything else happens.
Stage 2 (region): which body region is it about (e.g. "shoulder")? Optional.

Stage 1 uses three layers (see shared/rag/keywords_msk.json):
    official   - ICD-10-CM chapter 13 category titles, read from the TSV so it is traceable
    clinical   - terms confirmed in ICD subcode text
    colloquial - lay/textbook terms ICD does not use

Demo only, not for real patients. Content is draft, awaiting clinician review.
"""

import csv
import re
from dataclasses import dataclass
from functools import lru_cache

from app.rag.keywords import SHARED_RAG, KeywordMatch, load_keywords, match_text

CATEGORY_TSV = SHARED_RAG / "msk_icd_category_titles.tsv"

# Words ICD adds that never appear in running text. Removed from the category titles.
_BOILERPLATE = [
    r"\bnot elsewhere classified\b",
    r"\bclassified elsewhere\b",
    r"\bin diseases\b",
    r"\bother and unspecified\b",
    r"\bother specified\b",
    r"\bunspecified\b",
    r"\bother\b",
]
_MIN_TERM_LEN = 4  # keeps "gout"; safe because matching is whole-word, not substring


def clean_title(title: str) -> str:
    t = title.lower()
    for pat in _BOILERPLATE:
        t = re.sub(pat, "", t)
    t = re.sub(r"[\[\]()]", "", t)
    return re.sub(r"\s{2,}", " ", t).strip(" ,")


def official_terms() -> list[str]:
    """Layer 1: cleaned ICD category titles, deduplicated."""
    terms: set[str] = set()
    with CATEGORY_TSV.open(encoding="utf-8", newline="") as f:
        for row in csv.DictReader(f, delimiter="\t"):
            term = clean_title(row["title"])
            if len(term) >= _MIN_TERM_LEN and "oth and unsp" not in term:  # ICD abbreviation
                terms.add(term)
    return sorted(terms)


@lru_cache(maxsize=1)
def load_msk_keywords() -> dict:
    kw = load_keywords("msk")
    kw["layers"] = {"official": {"terms": official_terms()}, **kw["layers"]}
    return kw


@dataclass
class Classification:
    is_msk: bool
    region: str | None  # None when no region was requested or matched
    msk: KeywordMatch
    region_match: KeywordMatch | None = None

    @property
    def meta(self) -> dict:
        layers = sorted(set(self.msk.layers) | set(self.region_match.layers if self.region_match else ()))
        ambiguous = {**self.msk.ambiguous, **(self.region_match.ambiguous if self.region_match else {})}
        return {"layers": layers, "ambiguous": ambiguous}


class MskClassifier:
    """Stage 1 always runs. Stage 2 runs only if `region` is given.

    keep(): with a region, only that region's MSK text passes; with region=None, all MSK text.
    """

    def __init__(self, region: str | None = "shoulder", only_region: bool = True) -> None:
        """only_region=False keeps ALL MSK text but still tags chunks that match `region`."""
        self.region = region
        self.only_region = only_region
        self._msk = load_msk_keywords()
        self._region_kw = load_keywords(region) if region else None

    def classify(self, text: str) -> Classification:
        msk = match_text(text, self._msk)
        # "ganglion cyst on the wrist" is MSK even though ambiguous terms never qualify a region
        msk_hit = msk.matched or any(msk.ambiguous.values())
        region_match = match_text(text, self._region_kw) if self._region_kw else None
        region_hit = bool(region_match and region_match.matched)
        # a region hit is MSK by construction (e.g. "supraspinatus" is not in the ICD title list)
        return Classification(
            is_msk=msk_hit or region_hit,
            region=self.region if region_hit else None,
            msk=msk,
            region_match=region_match,
        )

    def keep(self, c: Classification) -> bool:
        if not c.is_msk:
            return False
        return not self.only_region or self.region is None or c.region == self.region
