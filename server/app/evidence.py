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
FACTS_IN_QUERY = 5
MAX_EXCERPT_CHARS = 400
_SENTENCE = re.compile(r"(?<=[.!?])\s+")


def region_of(region_id: Any) -> str | None:
    """'shoulder_right_top' -> 'shoulder'. None when no region was confirmed."""
    if not isinstance(region_id, str) or not region_id.strip():
        return None
    return region_id.strip().split("_")[0].lower()


def _query(item: dict[str, Any]) -> str:
    facts = [str(f) for f in (item.get("matchedFacts") or [])[:FACTS_IN_QUERY]]
    return " ".join([str(item.get("name", "")), *facts])


def best_excerpt(passage: Passage, query: str) -> str | None:
    """The sentence of the passage that shares the most words with the query, copied unchanged. None if none fits."""
    wanted = set(retrieval.tokenize(query))
    best, best_score = None, 0
    for sentence in _SENTENCE.split(passage.text.strip()):
        sentence = sentence.strip()
        words = retrieval.tokenize(sentence)
        if len(retrieval.words(sentence)) < retrieval.MIN_QUOTE_WORDS or len(sentence) > MAX_EXCERPT_CHARS:
            continue
        score = len(wanted.intersection(words))
        if score > best_score:
            best, best_score = sentence, score
    return best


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
        passages = []
        for passage in index.search(query, region, k=PER_CONDITION * 3):
            quote = best_excerpt(passage, query)
            if quote is None or retrieval.check_citations([Citation(passage.chunk_id, quote)], [passage]):
                continue  # no usable sentence, or the check did not hold: it is not shown
            passages.append({"chunkId": passage.chunk_id, "title": passage.title, "source": passage.source,
                             "quote": quote})
            shown.append(passage)
            if len(passages) == PER_CONDITION:
                break
        if passages:
            items.append({"conditionId": item["conditionId"], "passages": passages})
    return {"label": LABEL, "attribution": retrieval.attribution_for(shown), "items": items}
