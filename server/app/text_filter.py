"""Patient-facing text filter. Draft, awaiting clinician review.

Runs on every string a patient can see. A string containing a drug name, a
dose, a definite diagnosis or "injured"-style wording is replaced by a fixed
fallback sentence and the event is logged. Deterministic code: no LLM decides
what a patient may read.
"""

import json
import logging
import re
import unicodedata
from pathlib import Path
from typing import Any

logger = logging.getLogger("shifakinetix.text_filter")

SHARED_DIR = Path(__file__).resolve().parents[2] / "shared"

# Text is folded before matching so hidden characters, letter variants and other digit scripts cannot hide a
# blocked word. Characters are given as code points so this file stays plain ASCII.
_LETTER_MAP = {0x064A: 0x06CC, 0x0649: 0x06CC, 0x0643: 0x06A9, 0x06C0: 0x06C1, 0x0629: 0x06C1}  # Arabic to Urdu letters
_DIGIT_MAP = {**{0x0660 + i: 0x30 + i for i in range(10)}, **{0x06F0 + i: 0x30 + i for i in range(10)}}  # to 0-9
_FOLD = str.maketrans({**_LETTER_MAP, **_DIGIT_MAP})
_HIDDEN_RANGES = ((0x00AD, 0x00AD), (0x064B, 0x065F), (0x0670, 0x0670), (0x0640, 0x0640), (0x200B, 0x200F),
                  (0x202A, 0x202E), (0x2060, 0x2060), (0x2066, 0x2069), (0xFEFF, 0xFEFF))
_HIDDEN = re.compile("[" + "".join(
    re.escape(chr(a)) + ("-" + re.escape(chr(b)) if b != a else "") for a, b in _HIDDEN_RANGES) + "]")


def fold(text: str) -> str:
    """Lower-case and normalise: Unicode form, Arabic/Urdu letter variants, Arabic-Indic digits to 0-9, and drop
    diacritics, soft hyphens, zero-width and direction marks. Punctuation and spaces are kept."""
    return _HIDDEN.sub("", unicodedata.normalize("NFKC", text).casefold().translate(_FOLD))

DRUGS = (
    "ibuprofen|diclofenac|naproxen|paracetamol|acetaminophen|aspirin|tramadol|codeine|morphine|"
    "prednisolone|prednisone|methylprednisolone|dexamethasone|cortisone|celecoxib|ketorolac|"
    "meloxicam|piroxicam|mefenamic acid|gabapentin|pregabalin|orphenadrine|tizanidine|"
    # brand names commonly sold in Pakistan (extend with the clinician reviewer)
    "panadol|brufen|voltral|voltaren|ponstan|disprin|calpol|arcoxia|synflex"
)
DIAGNOSES = (
    "fracture[sd]?|dislocat\\w+|septic|arthritis|impingement|frozen shoulder|capsulitis|bursitis|"
    "tendinitis|tendonitis|tendinopathy|radiculopathy|heart attack|angina|infection"
)

BLOCK: dict[str, re.Pattern[str]] = {
    "dose": re.compile(r"\b\d+(\.\d+)?\s?(mg|mcg|g|ml|iu|milligrams?|tablets?|capsules?|pills?)\b", re.IGNORECASE),
    "drug": re.compile(rf"\b({DRUGS})\b", re.IGNORECASE),
    "definite_diagnosis": re.compile(
        r"\b(you have|you've got|you are suffering from|your diagnosis is|you definitely|"
        r"you are diagnosed|diagnosed with|this is definitely|it is definitely)\b",
        re.IGNORECASE,
    ),
    "condition_name": re.compile(rf"\b({DIAGNOSES})\b", re.IGNORECASE),
    "injury_wording": re.compile(r"\b(injured|torn|tear|ruptured?|damaged)\b", re.IGNORECASE),
}

FALLBACK = "We could not show this message. Please talk to a doctor about your shoulder."
FALLBACK_GENERIC = "We could not show this message. Please talk to a doctor about this area."


def fallback_for(region: str) -> str:
    """The sentence shown instead of a blocked message: the shoulder's own wording, or one that names no body part."""
    return FALLBACK if region == "shoulder" else FALLBACK_GENERIC


def _words(terms: list[str]) -> str:
    """Regex alternation of whole folded words/phrases, longest first, spaces matching any run of spaces."""
    folded = sorted({fold(t).strip() for t in terms if fold(t).strip()}, key=len, reverse=True)
    return "|".join(r"\s+".join(re.escape(w) for w in t.split()) for t in folded)


def _load_urdu() -> dict[str, re.Pattern[str]]:
    """Urdu and Roman Urdu patterns from shared/blocked_wording_ur.json, one per blocking reason."""
    data = json.loads((SHARED_DIR / "blocked_wording_ur.json").read_text(encoding="utf-8"))
    word = r"(?<!\w)(?:{})(?!\w)"
    return {
        "dose": re.compile(rf"(?<!\w)\d+(?:\.\d+)?\s?(?:{_words(data['dose_units'])})(?!\w)"),
        "drug": re.compile(word.format(_words(data["drug"]))),
        "definite_diagnosis": re.compile(word.format(_words(data["definite_diagnosis"]))),
        "condition_name": re.compile(word.format(_words(data["condition_name"]))),
        "injury_wording": re.compile(word.format(_words(data["injury_wording"]))),
    }


URDU: dict[str, re.Pattern[str]] = _load_urdu()


_SENTENCE_END = re.compile(r"(?<=[.!?؟])\s+")  # ؟ is the Arabic/Urdu question mark


def _statements(folded: str) -> str:
    """The text without its questions. A question ("Do you have chest pressure?") states nothing, so it cannot be a definite diagnosis."""
    return " ".join(s for s in _SENTENCE_END.split(folded) if not s.rstrip().endswith(("?", "؟")))


def blocked_reasons(text: str) -> list[str]:
    """Names of every block pattern the text matches (English, Urdu or Roman Urdu). Empty means allowed.

    One narrow rule: the `definite_diagnosis` patterns ("you have", ...) are checked on STATEMENTS only, not on questions.
    Every other pattern (drug, dose, condition name, injury wording) is checked on the whole text, questions included.
    """
    folded = fold(text)
    statements = _statements(folded)
    return [name for name, pattern in BLOCK.items()
            if pattern.search(statements if name == "definite_diagnosis" else folded)
            or URDU[name].search(statements if name == "definite_diagnosis" else folded)]


def contains_medication(text: str) -> bool:
    folded = fold(text)
    return any(BLOCK[name].search(folded) or URDU[name].search(folded) for name in ("dose", "drug"))


def safe_patient_text(text: Any, fallback: str = FALLBACK) -> str:
    """Return the text if a patient may see it, otherwise the fallback."""
    if not isinstance(text, str):
        logger.warning("blocked patient text: not a string")
        return fallback
    reasons = blocked_reasons(text)
    if reasons:
        logger.warning("blocked patient text: %s", ", ".join(reasons))
        return fallback
    return text


def safe_patient_payload(payload: Any, fallback: str = FALLBACK) -> Any:
    """Apply the filter to every string inside a patient-facing dict or list."""
    if isinstance(payload, str):
        return safe_patient_text(payload, fallback)
    if isinstance(payload, list):
        return [safe_patient_payload(item, fallback) for item in payload]
    if isinstance(payload, dict):
        return {key: safe_patient_payload(value, fallback) for key, value in payload.items()}
    return payload
