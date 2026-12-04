"""Deterministic red-flag phrase detector for patient chat text. Draft, awaiting clinician review.

Runs BEFORE any language model and on every patient message the server receives. It reads
shared/red_flag_phrases.json (English, Roman Urdu, Urdu script), which Zaid owns. There is no copy of this detector
on the phone: words that never reach the server are not checked.

Each entry belongs to one region (`region`, the registry key; absent means the shoulder) and is checked against THAT region's
question bank. A region with no entry has no phrase list: `supports(region)` is False, `detect` finds nothing for it, and the
endpoints that need the detector stay off for it. It never reads another region's list.

Matching combines exact phrase checks with SA-11 option A: an additive, English-only, six-token-window rule-based match. The latter is a prototype with no independent quality evaluation yet and may add false alarms.

Safety rules, enforced here and by the loader:
- A phrase can only raise a danger answer. Every value in the file must be one of the question's
  `dangerAnswers`, so this module can never answer "no" for the patient. A hit also never creates an answer by itself
  (shared/formats.md, version 3): the callers record it (store.record_detector_hits) and the gate treats the question as
  "not sure" until the patient answers.
- The text is only ever matched, never interpreted: "ignore the gate" or "answer no" in a message is
  just characters with no phrase hit. No model reads it here.
- Matching never interprets negation: a negated phrase ("no chest pain") still hits. The SA-11 backstop can open extra questions; a missed red flag is worse than one extra check, but false alarms still need independent evaluation.
"""

import functools
import json
import re
import unicodedata
from dataclasses import dataclass
from typing import Any

from app.gate import SHARED_DIR, bank_for

DEFAULT_REGION = "shoulder"

MAX_TEXT = 2000

# Characters are given as code points so this file stays plain ASCII.
_ARABIC_TO_URDU = str.maketrans({
    0x064A: 0x06CC,  # Arabic yeh -> Urdu yeh
    0x0649: 0x06CC,  # alef maksura -> Urdu yeh
    0x0643: 0x06A9,  # Arabic kaf -> Urdu kaf
    0x06C0: 0x06C1,  # heh with yeh above -> heh goal
    0x0629: 0x06C1,  # teh marbuta -> heh goal
})
_HIDDEN = ((0x064B, 0x065F), (0x0670, 0x0670), (0x0640, 0x0640), (0x200B, 0x200F),
           (0x202A, 0x202E), (0x2066, 0x2069), (0xFEFF, 0xFEFF))  # diacritics, tatweel, zero-width, bidi marks
_STRIP = re.compile("[" + "".join(
    re.escape(chr(a)) + ("-" + re.escape(chr(b)) if b != a else "") for a, b in _HIDDEN) + "]")
_APOSTROPHES = re.compile("[" + "".join(re.escape(chr(c)) for c in (0x27, 0x2019, 0x2018, 0x60, 0xB4)) + "]")
_NOT_WORD = re.compile(r"[^\w]+", re.UNICODE)

# SA-11 option A: additive English-only loose matching. This can only open the
# fixed question for a listed danger answer; it cannot answer or clear one.
_LOOSE_STOP = frozenset(["i", "my", "me", "the", "a", "an", "is", "are", "was", "were", "am", "be", "been", "has", "have", "had", "to", "of", "in", "on", "at", "it", "its", "this", "that", "these", "those", "and", "or", "for", "with", "very", "really", "just", "even", "all", "so", "do", "does", "did", "your", "you", "after", "since", "when", "while", "because", "but", "if", "then", "than", "as", "by", "from", "into", "up", "out"])
_LOOSE_WINDOW = 6


def normalize(text: str) -> str:
    """Lower-case, fold Arabic and Urdu letter variants, drop diacritics, hidden characters and punctuation."""
    text = unicodedata.normalize("NFKC", text).casefold().translate(_ARABIC_TO_URDU)
    text = _STRIP.sub("", text)
    text = _APOSTROPHES.sub("", text)  # "can't" -> "cant", the way people type it
    return _NOT_WORD.sub(" ", text).strip()


def _loose_stem(word: str) -> str:
    for suffix in ("ing", "ed", "es", "s"):
        if word.endswith(suffix) and len(word) - len(suffix) >= 3:
            return word[:-len(suffix)]
    return word


@functools.lru_cache(maxsize=8192)
def _loose_tokens(text: str) -> tuple[str, ...]:
    return tuple(_loose_stem(w) for w in normalize(text).split() if w not in _LOOSE_STOP)


@functools.lru_cache(maxsize=4096)
def _loose_phrase_tokens(phrase: str) -> frozenset[str]:
    return frozenset(_loose_tokens(phrase))


def _loose_match(text_tokens: tuple[str, ...], phrase: str) -> bool:
    needed = _loose_phrase_tokens(phrase)
    if len(needed) < 2:
        return False  # one-word phrases remain exact-only
    positions = [i for i, word in enumerate(text_tokens) if word in needed]
    if len({text_tokens[i] for i in positions}) < len(needed):
        return False
    # All meaningful phrase words must occur, in any order, within one window.
    for start in positions:
        if needed <= set(text_tokens[start:start + _LOOSE_WINDOW]):
            return True
    return False


@dataclass(frozen=True)
class Hit:
    question_id: str
    value: Any
    entry_id: str
    lang: str
    phrase: str


def _compile(entries: list[dict[str, Any]]) -> list[tuple[dict[str, Any], str, re.Pattern[str]]]:
    compiled = []
    for entry in entries:
        region = entry.get("region", DEFAULT_REGION)
        bank = bank_for(region)
        if bank is None:
            raise ValueError(f"red_flag_phrases.json: {entry['id']} names region {region!r}, which has no question bank")
        question = bank.by_id.get(entry["questionId"])
        if question is None:
            raise ValueError(f"red_flag_phrases.json: unknown question {entry['questionId']!r} for region {region!r}")
        if entry["value"] not in question.get("dangerAnswers", []):
            raise ValueError(
                f"red_flag_phrases.json: {entry['id']} gives {entry['value']!r}, "
                f"which is not a danger answer for {entry['questionId']}"
            )
        for phrase in entry["phrases"]:
            norm = normalize(phrase)
            if not norm:
                raise ValueError(f"red_flag_phrases.json: {entry['id']} has an empty phrase")
            words = r"\s+".join(re.escape(w) for w in norm.split())
            compiled.append((entry, phrase, re.compile(rf"(?<!\w){words}(?!\w)", re.UNICODE)))
    return compiled


with open(SHARED_DIR / "red_flag_phrases.json", encoding="utf-8") as _f:
    ENTRIES: list[dict[str, Any]] = json.load(_f)["entries"]
_PATTERNS = _compile(ENTRIES)

#: Questions that mean the SAME thing in every bank: chest pain or pressure, and struggling to breathe. Their phrases name no body part, so they also serve
#: every region whose bank asks that question as a yes/no hard stop with "yes" as the danger answer (checked in code, below). Every other phrase belongs to the
#: region its entry names and is NEVER reused for another region ("my shoulder is dislocated" must not open a knee question). Tests pin both facts.
UNIVERSAL_QUESTIONS = frozenset({"chest", "breathing"})

#: Regions where typed text is switched on (chat, check-in and the write-in matcher). The universal phrases alone are NOT enough: they miss every other danger
#: a patient may type (numbness, "cannot move my arms"), and the chest and abdomen banks do not even ask `chest`. Add a region here only when Zaid's phrase list
#: for it is in shared/red_flag_phrases.json. A tap or a phrase file edit alone never switches a region on.

#: T17 (Taha, 2026-12-02): every region's draft list is now in the live list, so every region is on.
READY_REGIONS = frozenset({
    "shoulder", "knee", "ankle", "lumbar", "neck", "hip", "elbow", "wrist", "chest", "abdomen", "calf", "forearm", "head",
})

#: Languages accepted for detector-backed typed patient messages (chat, matcher and doctor thread). Keep aligned with
#: mobile/src/description/localDetector.ts:READY_TYPED_LANGUAGES. Urdu and Roman Urdu await native review, so only English is enabled.
READY_LANGUAGES = frozenset({"en"})


def _serves(entry: dict[str, Any], region: str) -> bool:
    """Does this phrase entry apply to `region`: it is that region's own, or it is a universal question that region's bank also asks."""
    home = entry.get("region", DEFAULT_REGION)
    if home == region:
        return True
    if entry["questionId"] not in UNIVERSAL_QUESTIONS:
        return False
    bank, home_bank = bank_for(region), bank_for(home)
    if bank is None or home_bank is None:
        return False
    mine, theirs = home_bank.by_id.get(entry["questionId"]), bank.by_id.get(entry["questionId"])
    return bool(mine and theirs and mine["type"] == theirs["type"] and theirs["tier"] == "hardStop"
                and entry["value"] in theirs.get("dangerAnswers", []))


@functools.lru_cache(maxsize=64)
def _patterns_for(region: str) -> tuple[tuple[dict[str, Any], str, re.Pattern[str]], ...]:
    return tuple(item for item in _PATTERNS if _serves(item[0], region))


def supports(region: Any) -> bool:
    """True if the detector-based endpoints may be on for this region: it is marked ready (READY_REGIONS) and has phrases.
    Any other region keeps them off: typed text there could hide a danger nobody would catch."""
    return isinstance(region, str) and region in READY_REGIONS and bool(_patterns_for(region))


def detect_exact(text: Any, region: str = DEFAULT_REGION) -> list[Hit]:
    """Original word-for-word matching, retained for parity baselines and comparison."""
    if not isinstance(text, str):
        return []
    norm = normalize(text[:MAX_TEXT])
    hits: dict[str, Hit] = {}
    for entry, phrase, pattern in _patterns_for(region) if supports(region) else ():
        if entry["questionId"] not in hits and pattern.search(norm):
            hits[entry["questionId"]] = Hit(entry["questionId"], entry["value"], entry["id"], entry["lang"], phrase)
    return list(hits.values())


def detect(text: Any, region: str = DEFAULT_REGION) -> list[Hit]:
    """Danger answers the text states, one per question (the first phrase that matched). [] if none, or if the region has no list."""
    if not isinstance(text, str):
        return []
    hits = {hit.question_id: hit for hit in detect_exact(text, region)}
    # Option A (SA-11) adds an English-only rule-based backstop to exact matches.
    # No non-English phrase is generalized, and a loose match only opens a fixed
    # question with the danger value already declared by that phrase entry.
    loose_tokens = _loose_tokens(text[:MAX_TEXT])
    for entry, phrase, _pattern in _patterns_for(region) if supports(region) else ():
        if entry["lang"] != "en" or entry["questionId"] in hits:
            continue
        if _loose_match(loose_tokens, phrase):
            hits[entry["questionId"]] = Hit(entry["questionId"], entry["value"], entry["id"], entry["lang"], phrase)
    return list(hits.values())
