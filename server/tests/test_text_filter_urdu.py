
"""The patient text filter in Urdu (script) and Roman Urdu, and against hidden-character evasion."""

import pytest

from app.text_filter import (
    FALLBACK,
    blocked_reasons,
    contains_medication,
    safe_patient_payload,
    safe_patient_text,
)

ZW = chr(0x200B)        # zero-width space
SOFT_HYPHEN = chr(0x00AD)
TATWEEL = chr(0x0640)
FATHA = chr(0x064E)     # a diacritic
ARABIC_YEH = chr(0x064A)

BLOCKED = {
    # drugs and medicine words
    "ur-drug-ibuprofen": ("آپ ایبوپروفین لے لیں", ["drug"]),
    "ur-drug-panadol": ("رات کو پیناڈول کھا لیں", ["drug"]),
    "ur-drug-painkiller-tablet": ("درد کی گولی لے لیں", ["drug"]),
    "ur-drug-injection": ("آپ کو انجکشن لگوانا چاہیے", ["drug"]),
    "roman-drug-painkiller": ("Aap painkiller le lein", ["drug"]),
    "roman-drug-dard-ki-goli": ("raat ko dard ki goli le lein", ["drug"]),
    "roman-drug-injection": ("Injection laga lein", ["drug"]),
    # doses
    "ur-dose-mg": ("دن میں 400 ملی گرام لیں", ["dose"]),
    "ur-dose-tablet": ("روزانہ 2 گولیاں لیں", ["dose"]),
    "ur-dose-spoon": ("صبح 1 چمچ لیں", ["dose"]),
    "roman-dose-goli": ("din mein 2 goli lein", ["dose"]),
    "roman-dose-mg": ("500 mg lein", ["dose"]),
    "ur-dose-arabic-indic-digits": ("دن میں " + "".join(chr(0x0660 + int(d)) for d in "400") + " ملی گرام لیں", ["dose"]),
    "ur-dose-persian-digits": ("روزانہ " + chr(0x06F2) + " گولیاں", ["dose"]),
    # definite diagnosis openers
    "ur-diagnosis": ("آپ کی تشخیص واضح ہے", ["definite_diagnosis"]),
    "ur-definitely": ("آپ کو یقینی طور پر آرام چاہیے", ["definite_diagnosis"]),
    "roman-diagnosis": ("aap ki tashkhees saaf hai", ["definite_diagnosis"]),
    "roman-yaqeenan": ("aapko yaqeenan aaram chahiye", ["definite_diagnosis"]),
    # condition names
    "ur-fracture": ("یہ فریکچر ہو سکتا ہے", ["condition_name"]),
    "ur-bone-broken": ("ہڈی ٹوٹ گئی ہو سکتی ہے", ["condition_name"]),
    "ur-arthritis": ("یہ گٹھیا لگتا ہے", ["condition_name"]),
    "ur-frozen-shoulder": ("یہ فروزن شولڈر ہے", ["condition_name"]),
    "roman-haddi-tooti": ("shayad haddi tooti hai", ["condition_name"]),
    "roman-gathiya": ("yeh gathiya lagta hai", ["condition_name"]),
    # injury wording
    "ur-injured": ("آپ کا کندھا زخمی ہے", ["injury_wording"]),
    "ur-torn": ("پٹھا پھٹ گیا ہے", ["injury_wording"]),
    "ur-damage": ("جوڑ کو نقصان ہوا ہے", ["injury_wording"]),
    "roman-injured": ("aapka kandha zakhmi hai", ["injury_wording"]),
    "roman-torn": ("patha phat gaya hai", ["injury_wording"]),
    "roman-damage": ("jor ko nuksan hua hai", ["injury_wording"]),
}


@pytest.mark.parametrize("text,reasons", BLOCKED.values(), ids=BLOCKED.keys())
def test_urdu_and_roman_urdu_blocked_wording_is_replaced(text, reasons):
    assert set(reasons) <= set(blocked_reasons(text))
    assert safe_patient_text(text) == FALLBACK


@pytest.mark.parametrize("text", [
    "براہ کرم اپنے کندھے کے بارے میں ڈاکٹر سے بات کریں",
    "صرف اتنا حرکت کریں جتنا آرام دہ ہو",
    "آپ نے 16 سوالوں کے جواب دیے",
    "درد 3 دن سے ہے",
    "kandhe ke bare mein doctor se baat karen",
    "Sirf utna hilain jitna araam dah ho",
    "dard 3 din se hai",
    "aap ne 16 sawalon ke jawab diye",
    "ہنگامی صورتحال میں 1122 پر کال کریں",
])
def test_ordinary_urdu_and_roman_urdu_passes_unchanged(text):
    assert blocked_reasons(text) == []
    assert safe_patient_text(text) == text


# ---------------------------------------------------------------- evasion: hidden characters and look-alikes

@pytest.mark.parametrize("text", [
    "Take ibu" + ZW + "profen after food",                    # zero-width space inside an English drug name
    "Take ibu" + SOFT_HYPHEN + "profen after food",           # soft hyphen
    "Take 400" + ZW + " mg tonight",                          # inside a dose
    "You have a frac" + ZW + "ture",
    "پیناڈ" + ZW + "ول لے لیں",                               # zero-width inside an Urdu drug name
    "درد کی گو" + TATWEEL + "لی لے لیں",                       # tatweel (letter stretching)
    "فری" + FATHA + "کچر ہو سکتا ہے",                          # added diacritic
    "ٹرامیڈول لے لیں".replace(chr(0x06CC), ARABIC_YEH),         # Arabic yeh in place of the Urdu letter
])
def test_hidden_characters_do_not_hide_blocked_wording(text):
    assert blocked_reasons(text), text


def test_arabic_yeh_variant_matches_the_urdu_letter():
    assert "condition_name" in blocked_reasons("یہ انفیکشن ہے".replace(chr(0x06CC), ARABIC_YEH))


# ---------------------------------------------------------------- the rest of the filter

def test_contains_medication_sees_urdu_and_roman_urdu():
    assert contains_medication("درد کی گولی لے لیں") and contains_medication("din mein 2 goli lein")
    assert not contains_medication("ڈاکٹر سے بات کریں")


def test_payloads_are_filtered_in_every_language():
    payload = {"msg": ["ٹھیک ہے", "آپ ایبوپروفین لیں"], "inner": {"text": "raat ko painkiller lein"}}
    out = safe_patient_payload(payload)
    assert out["msg"] == ["ٹھیک ہے", FALLBACK] and out["inner"]["text"] == FALLBACK


def test_english_behaviour_is_unchanged():
    assert blocked_reasons("You have a fracture, take 500 mg paracetamol.") == [
        "dose", "drug", "definite_diagnosis", "condition_name",
    ]
    assert blocked_reasons("These are muscles that may be involved.") == []
