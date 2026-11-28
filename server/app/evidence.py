"""Reference text for the doctor report: verbatim StatPearls excerpts for each ranked condition.

Draft, awaiting clinician review. Demo only, not for real patients. DOCTOR-ONLY: this never reaches a patient route.

Everything here is code, no model:
  * the ranking is not read for anything except the condition's name and matched facts, and is never changed;
  * a search is limited to the intake's own region (the first part of the region id: "shoulder_right_top" -> "shoulder");
  * an excerpt is a sentence copied word for word out of a retrieved chunk, so nothing is reworded (StatPearls is
    CC BY-NC-ND: credit it, quote it, never alter it);
  * every excerpt is then checked by `retrieval.check_citations`; one that does not hold is dropped, never shown;
  * with no corpus configured, or no chunks for the region, the result is simply empty.
"""

import re
from typing import Any

from app.rag import retrieval
from app.rag.retrieval import Citation, Passage, Retriever

LABEL = "Reference text from StatPearls, shown as quoted. Not a diagnosis; draft, awaiting clinician review."
PER_CONDITION = 2  # excerpts shown per condition
TOP_CONDITIONS = 3  # only the first few ranked conditions get evidence
MAX_EXCERPT_CHARS = 400
# words too common to show that a sentence is about THIS condition (they name the region or the symptom, not the cause)
GENERIC = frozenset({"shoulder", "knee", "ankle", "lumbar", "neck", "hip", "elbow", "wrist", "chest", "abdomen", "calf", "forearm", "head",
                     "pain", "related", "syndrome", "injury", "disorder", "disease"})
_SENTENCE = re.compile(r"(?<=[.!?])\s+")


def region_of(region_id: Any) -> str | None:
    """'shoulder_right_top' -> 'shoulder'. None when no region was confirmed."""
    if not isinstance(region_id, str) or not region_id.strip():
        return None
    return region_id.strip().split("_")[0].lower()


def _query(item: dict[str, Any]) -> str:
    """The condition's name. The matched facts are the app's own labels ("Movement sideways_raise painful"), not words
    a textbook uses, so they would only add noise to a text search."""
    return str(item.get("name", ""))


def best_excerpt(passage: Passage, query: str) -> str | None:
    """The sentence of the passage that shares the most words with the query, copied unchanged. None if none fits.

    A sentence qualifies only if it contains a DISTINCTIVE word of the query (for "Subacromial impingement" that is
    "subacromial" or "impingement", not "shoulder"), so a loosely related sentence is never shown just to fill a slot.
    """
    wanted = set(retrieval.tokenize(query))
    distinctive = wanted - GENERIC or wanted
    best, best_score = None, 0
    for sentence in _SENTENCE.split(passage.text.strip()):
        sentence = sentence.strip()
        words = retrieval.tokenize(sentence)
        if len(retrieval.words(sentence)) < retrieval.MIN_QUOTE_WORDS or len(sentence) > MAX_EXCERPT_CHARS:
            continue
        score = len(wanted.intersection(words))
        if distinctive.intersection(words) and score > best_score:
            best, best_score = sentence, score
    return best


def _candidates(index: Retriever, query: str, region: str) -> list[Passage]:
    """The best passages overall, plus the best of each source, so one big source cannot crowd the others out."""
    found = {p.chunk_id: p for p in index.search(query, region, k=PER_CONDITION * 3)}
    for source in getattr(index, "sources", list)():
        for p in index.search(query, region, k=PER_CONDITION, source=source):
            found.setdefault(p.chunk_id, p)
    return sorted(found.values(), key=lambda p: (-p.score, p.chunk_id))


def evidence_for(ranking: list[dict[str, Any]], region_id: Any, index: Retriever | None) -> dict[str, Any]:
    """{"label", "attribution", "items": [{"conditionId", "passages": [...]}]} for the top ranked conditions.

    `items` is empty when there is nothing to show. The order follows the ranking; this function never reorders it.
    """
    region = region_of(region_id)
    empty = {"label": LABEL, "attribution": [], "items": []}
    if index is None or region is None:
        return empty
    items: list[dict[str, Any]] = []
    shown: list[Passage] = []
    for item in ranking[:TOP_CONDITIONS]:
        query = _query(item)
        usable: list[tuple[Passage, str]] = []
        for passage in _candidates(index, query, region):
            quote = best_excerpt(passage, query)
            if quote is None or retrieval.check_citations([Citation(passage.chunk_id, quote)], [passage]):
                continue  # no usable sentence, or the check did not hold: it is not shown
            usable.append((passage, quote))
        # one passage per source first (so a second book is not crowded out by the best-ranked one), then fill up
        chosen: list[tuple[Passage, str]] = []
        for pass_number in (1, 2):
            for passage, quote in usable:
                if len(chosen) == PER_CONDITION or (passage, quote) in chosen:
                    continue
                if pass_number == 1 and any(passage.source == c[0].source for c in chosen):
                    continue
                chosen.append((passage, quote))
        chosen.sort(key=lambda pq: usable.index(pq))  # keep the search ranking order inside the condition
        passages = [{"chunkId": p.chunk_id, "title": p.title, "source": p.source, "quote": q} for p, q in chosen]
        shown.extend(p for p, _ in chosen)
        if passages:
            items.append({"conditionId": item["conditionId"], "passages": passages})
    return {"label": LABEL, "attribution": retrieval.attribution_for(shown), "items": items}
