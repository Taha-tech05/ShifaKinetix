"""Red-flag phrase lists for the 12 regions other than the shoulder (S10). DRAFT, machine-written, awaiting clinician review.

Writes shared/red_flag_phrases_draft_s10.json and the review sheet docs/review/s10-region-phrases.md. The server does NOT
read the draft file: unchecked lists stay out of shared/red_flag_phrases.json until Zaid and Saud have checked them. Run from the repo root with the server's Python:  python scripts/build_region_phrases.py
Edit the phrases HERE, not in the JSON, then run it again.

Nothing here switches a region on: that is phrase_detector.READY_REGIONS, changed only after Zaid and Saud have checked a list.
A phrase can only open a fixed safety question; it never answers it. `chest` and `breathing` are not repeated here: their
existing phrases already serve these regions (phrase_detector.UNIVERSAL_QUESTIONS).
"""

import json
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "server"))
sys.path.insert(0, str(ROOT / "scripts"))
from region_phrases_more import MORE

from app.gate import bank_for

PATH = ROOT / "shared" / "red_flag_phrases_draft_s10.json"
SHEET = ROOT / "docs" / "review" / "s10-region-phrases.md"
REVIEW = {
    "en": "machine-written, awaiting clinician review",
    "roman": "machine-written, not reviewed by a native speaker",
    "ur": "machine-written, not reviewed by a native speaker",
}
LANGS = ("en", "roman", "ur")


def p(value, en, roman, ur):
    return {"value": value, "en": en, "roman": roman, "ur": ur}


PHRASES = {
    "knee": {
        "weight_bearing": p(True,
            ["cant walk", "cannot walk", "unable to walk", "cant put weight on my knee", "cant put weight on my leg",
             "cant put any weight on it", "cant bear weight", "cannot bear weight", "cant stand on my leg", "cant take 4 steps",
             "cant take four steps", "unable to stand on it"],
            ["chal nahi sakta", "chal nahi sakti", "chal nahi pa raha", "chal nahi pa rahi", "taang par wazan nahi",
             "ghutne par wazan nahi", "taang par khara nahi ho sakta", "chaar qadam nahi chal sakta"],
            ["چل نہیں سکتا", "چل نہیں سکتی", "چل نہیں پا رہا", "چل نہیں پا رہی", "ٹانگ پر وزن نہیں",
             "گھٹنے پر وزن نہیں", "ٹانگ پر کھڑا نہیں ہو سکتا", "چار قدم نہیں چل سکتا"]),
        "bend": p(True,
            ["cant bend my knee", "cannot bend my knee", "unable to bend my knee", "knee wont bend", "knee will not bend",
             "knee does not bend", "cant bend it past halfway"],
            ["ghutna nahi mur raha", "ghutna mur nahi sakta", "ghutna nahi mor sakta", "ghutna nahi mor sakti",
             "ghutna band nahi hota", "ghutna morh nahi sakta"],
            ["گھٹنا نہیں مڑ رہا", "گھٹنا نہیں مڑتا", "گھٹنا نہیں موڑ سکتا", "گھٹنا نہیں موڑ سکتی", "گھٹنا موڑا نہیں جاتا"]),
        "mechanical": p("locks",
            ["knee locks", "knee is locked", "knee gets locked", "knee got locked", "knee is stuck", "knee gets stuck",
             "cant straighten my knee", "cannot straighten my knee", "knee wont straighten"],
            ["ghutna lock ho gaya", "ghutna lock ho jata", "ghutna atak gaya", "ghutna atak jata", "ghutna jam ho gaya",
             "ghutna seedha nahi hota", "ghutna seedha nahi ho raha"],
            ["گھٹنا لاک ہو گیا", "گھٹنا لاک ہو جاتا", "گھٹنا اٹک گیا", "گھٹنا اٹک جاتا", "گھٹنا جام ہو گیا",
             "گھٹنا سیدھا نہیں ہوتا", "گھٹنا سیدھا نہیں ہو رہا"]),
        "shape": p(True,
            ["knee changed shape", "knee has changed shape", "knee looks deformed", "deformed knee", "knee is out of place",
             "knee looks out of place", "kneecap out of place", "kneecap has moved", "dislocated knee", "knee is dislocated",
             "dislocated kneecap", "bone sticking out"],
            ["ghutne ki shakal badal gayi", "ghutna tedha ho gaya", "ghutna apni jagah se hil gaya", "ghutna utar gaya",
             "ghutna nikal gaya", "chapni apni jagah se hil gayi", "haddi bahar nikli"],
            ["گھٹنے کی شکل بدل گئی", "گھٹنا ٹیڑھا", "گھٹنا اپنی جگہ سے ہٹ گیا", "گھٹنا اتر گیا", "گھٹنا نکل گیا",
             "چپنی اپنی جگہ سے ہٹ گئی", "ہڈی باہر نکلی"]),
        "ottawa_age": p(True,
            ["i am over 55", "im over 55", "i am older than 55", "im older than 55", "i am above 55"],
            ["meri umar 55 se zyada", "meri umar 55 saal se zyada", "main 55 se bara hoon"],
            ["میری عمر 55 سے زیادہ", "میری عمر 55 سال سے زیادہ"]),
        "fibula_tender": p(True,
            ["bone below my knee is very sore", "bump below my knee is sore", "bony bump below the knee hurts",
             "hurts to press below my knee on the outside"],
            ["ghutne ke neeche haddi dabane se dard", "ghutne ke neeche bahar wali haddi mein dard"],
            ["گھٹنے کے نیچے ہڈی دبانے سے درد", "گھٹنے کے نیچے باہر والی ہڈی میں درد"]),
        "patella_tender": p(True,
            ["kneecap is very sore", "kneecap hurts when i press", "pain when i press my kneecap", "kneecap is tender",
             "sore kneecap"],
            ["chapni dabane se dard", "chapni mein bohat dard", "ghutne ki chapni mein dard"],
            ["چپنی دبانے سے درد", "چپنی میں بہت درد", "گھٹنے کی چپنی میں درد"]),
        "numb_injury": p(True,
            ["leg is numb", "leg feels numb", "foot is numb", "foot feels numb", "toes are numb", "numb leg", "numb foot",
             "cant feel my leg", "cant feel my foot", "cant feel my toes", "pins and needles in my leg",
             "pins and needles in my foot", "tingling in my leg", "tingling in my foot", "leg went numb", "foot went numb"],
            ["taang sunn", "taang sun ho gayi", "paon sunn", "pair sunn", "paon sun ho gaya", "taang mein jhunjhuni",
             "paon mein jhunjhuni", "taang mehsoos nahi", "paon mehsoos nahi"],
            ["ٹانگ سن", "پاؤں سن", "ٹانگ میں جھنجھناہٹ", "پاؤں میں جھنجھناہٹ", "ٹانگ محسوس نہیں", "پاؤں محسوس نہیں"]),
        "colour_injury": p(True,
            ["leg is blue", "foot is blue", "leg turned blue", "foot turned blue", "toes are blue", "leg is grey", "foot is grey",
             "leg is cold", "foot is cold", "cold foot", "cold leg", "leg feels cold", "foot feels cold"],
            ["taang neeli", "paon neela", "pair neela", "taang thandi", "paon thanda", "pair thanda"],
            ["ٹانگ نیلی", "پاؤں نیلا", "ٹانگ ٹھنڈی", "پاؤں ٹھنڈا"]),
        "swelling": p("severe",
            ["knee is badly swollen", "badly swollen", "very swollen", "severely swollen", "huge swelling", "swollen a lot",
             "big swelling", "knee swelled up a lot"],
            ["bohat soojan", "bahut sujan", "bahut soojan", "bohat zyada soojan", "ghutna bohat sooj gaya"],
            ["بہت سوجن", "شدید سوجن", "بہت زیادہ سوجن", "گھٹنا بہت سوج گیا"]),
        "calf": p(True,
            ["calf is swollen", "swollen calf", "calf is red", "red calf", "calf is throbbing", "throbbing calf",
             "lower leg is swollen", "lower leg is red", "calf is hot and swollen", "calf has gone dark"],
            ["pindli sooj gayi", "pindli mein soojan", "pindli laal", "pindli mein dhadakta dard", "pindli neeli"],
            ["پنڈلی سوج گئی", "پنڈلی میں سوجن", "پنڈلی لال", "پنڈلی میں دھڑکتا درد", "پنڈلی نیلی"]),
    },
    "ankle": {
        "weight_bearing": p(True,
            ["cant walk", "cannot walk", "unable to walk", "cant put weight on my ankle", "cant put weight on my foot",
             "cant put any weight on it", "cant bear weight", "cannot bear weight", "cant stand on my foot", "cant take 4 steps",
             "cant take four steps", "unable to stand on it"],
            ["chal nahi sakta", "chal nahi sakti", "chal nahi pa raha", "chal nahi pa rahi", "paon par wazan nahi",
             "pair par wazan nahi", "paon par khara nahi ho sakta", "chaar qadam nahi chal sakta"],
            ["چل نہیں سکتا", "چل نہیں سکتی", "چل نہیں پا رہا", "چل نہیں پا رہی", "پاؤں پر وزن نہیں",
             "پاؤں پر کھڑا نہیں ہو سکتا", "چار قدم نہیں چل سکتا"]),
        "shape": p(True,
            ["ankle changed shape", "ankle has changed shape", "foot has changed shape", "ankle looks deformed", "deformed ankle",
             "deformed foot", "ankle is out of place", "ankle looks out of place", "ankle is at an odd angle",
             "foot is at an odd angle", "foot is pointing the wrong way", "dislocated ankle", "ankle is dislocated",
             "bone sticking out"],
            ["takhne ki shakal badal gayi", "takhna tedha ho gaya", "paon tedha ho gaya", "takhna apni jagah se hil gaya",
             "takhna utar gaya", "takhna nikal gaya", "haddi bahar nikli"],
            ["ٹخنے کی شکل بدل گئی", "ٹخنا ٹیڑھا", "پاؤں ٹیڑھا", "ٹخنا اپنی جگہ سے ہٹ گیا", "ٹخنا اتر گیا",
             "ٹخنا نکل گیا", "ہڈی باہر نکلی"]),
        "crack": p(True,
            ["heard a crack", "heard a snap", "heard a pop", "heard a popping", "heard a cracking", "heard it crack",
             "heard it snap", "felt a snap", "felt a pop", "something snapped", "something popped", "grinding noise"],
            ["karak ki awaz", "tarak ki awaz", "tootne ki awaz", "chatakne ki awaz", "karak sunai di"],
            ["کڑک کی آواز", "تڑخ کی آواز", "ٹوٹنے کی آواز", "چٹخنے کی آواز"]),
        "malleolus_tender": p(True,
            ["ankle bone is very sore", "ankle bone is tender", "pain when i press my ankle bone", "ankle bone hurts to touch",
             "bump on my ankle is very sore"],
            ["takhne ki haddi dabane se dard", "takhne ki haddi mein bohat dard"],
            ["ٹخنے کی ہڈی دبانے سے درد", "ٹخنے کی ہڈی میں بہت درد"]),
        "midfoot_tender": p(True,
            ["bone on the side of my foot is very sore", "side of my foot is very sore", "pain when i press the side of my foot",
             "bone in the middle of my foot is sore"],
            ["paon ke kinare ki haddi mein dard", "paon ki haddi dabane se dard"],
            ["پاؤں کے کنارے کی ہڈی میں درد", "پاؤں کی ہڈی دبانے سے درد"]),
        # A bare "numb" is deliberately absent: tests/test_all_regions.py requires that "my hand went numb" finds nothing
        # outside the shoulder. See the review sheet.
        "numb": p(True,
            ["foot is numb", "foot feels numb", "numb foot", "foot went numb", "ankle is numb", "toes are numb",
             "toes feel numb", "cant feel my foot", "cant feel my toes", "pins and needles in my foot",
             "pins and needles in my toes", "tingling in my foot", "tingling in my toes", "no feeling in my foot"],
            ["paon sunn", "pair sunn", "paon sun ho gaya", "ungliyan sunn", "paon mein jhunjhuni", "paon mehsoos nahi"],
            ["پاؤں سن", "پاؤں کی انگلیاں سن", "پاؤں میں جھنجھناہٹ", "پاؤں محسوس نہیں"]),
        "colour": p(True,
            ["foot is blue", "foot turned blue", "foot has gone blue", "toes are blue", "toes turned blue", "foot is grey",
             "foot turned grey", "foot is cold", "cold foot", "foot feels cold", "toes are cold"],
            ["paon neela", "pair neela", "ungliyan neeli", "paon thanda", "pair thanda"],
            ["پاؤں نیلا", "انگلیاں نیلی", "پاؤں ٹھنڈا"]),
        "calf": p(True,
            ["calf is swollen", "swollen calf", "calf is red", "red calf", "calf is throbbing", "throbbing calf",
             "lower leg is swollen", "lower leg is red", "calf is hot and swollen", "calf has gone dark"],
            ["pindli sooj gayi", "pindli mein soojan", "pindli laal", "pindli mein dhadakta dard", "pindli neeli"],
            ["پنڈلی سوج گئی", "پنڈلی میں سوجن", "پنڈلی لال", "پنڈلی میں دھڑکتا درد", "پنڈلی نیلی"]),
    },
    "lumbar": {
        "onset": p("serious_accident",
            ["car accident", "car crash", "road accident", "traffic accident", "bike accident", "motorbike accident",
             "fell from a height", "fell from the roof", "fell off a ladder", "fell from a ladder", "serious accident",
             "bad fall"],
            ["gari ka hadsa", "car ka accident", "road accident", "bike ka accident", "chhat se gir", "seerhi se gir",
             "unchai se gir"],
            ["گاڑی کا حادثہ", "ٹریفک حادثہ", "موٹر سائیکل کا حادثہ", "چھت سے گر", "سیڑھی سے گر", "اونچائی سے گر"]),
        "bladder_bowel": p(True,
            ["cant pee", "cannot pee", "difficulty peeing", "trouble peeing", "cant urinate", "difficulty urinating",
             "wet myself", "wetting myself", "peed myself", "lost control of my bladder", "lost control of my bowels",
             "soiled myself", "pooed myself", "cant control my bladder", "cant control my bowel", "bladder problem",
             "cant hold my urine", "incontinence"],
            ["peshab nahi aa raha", "peshab karne mein mushkil", "peshab ruk gaya", "peshab nikal jata", "peshab par control nahi",
             "pakhana nikal jata", "pakhana par control nahi", "peshab rok nahi"],
            ["پیشاب نہیں آ رہا", "پیشاب کرنے میں مشکل", "پیشاب رک گیا", "پیشاب نکل جاتا", "پیشاب پر قابو نہیں",
             "پاخانہ نکل جاتا", "پاخانے پر قابو نہیں", "پیشاب روک نہیں"]),
        "both_legs": p(True,
            ["both legs are numb", "both my legs are numb", "numbness in both legs", "pain in both legs", "pain down both legs",
             "tingling in both legs", "weakness in both legs", "both legs are weak", "both my legs are weak",
             "both legs hurt", "pins and needles in both legs"],
            ["dono taangein sunn", "dono taangon mein dard", "dono taangon mein jhunjhuni", "dono taangon mein kamzori",
             "dono taangein kamzor", "dono taangon mein sunn"],
            ["دونوں ٹانگیں سن", "دونوں ٹانگوں میں درد", "دونوں ٹانگوں میں جھنجھناہٹ", "دونوں ٹانگوں میں کمزوری",
             "دونوں ٹانگیں کمزور"]),
        "saddle": p(True,
            ["numb between my legs", "numbness between my legs", "numb around my genitals", "numb genitals", "numb groin",
             "numb buttocks", "numb bottom", "numb around my bottom", "numb around my anus", "cant feel my genitals",
             "cant feel when i wipe", "saddle numbness"],
            ["taangon ke darmiyan sunn", "sharamgah sunn", "sharamgah ke aas paas sunn", "koolhe sunn",
             "peeche ki jagah sunn"],
            ["ٹانگوں کے درمیان سن", "شرمگاہ سن", "شرمگاہ کے آس پاس سن", "کولہے سن"]),
        "sexual": p(True,
            ["cant get an erection", "trouble getting an erection", "erection problem", "erectile problem",
             "no feeling during sex", "numb during sex", "cant feel anything during sex", "cant orgasm", "trouble reaching orgasm"],
            ["erection nahi", "ehsas nahi hota humbistari", "humbistari mein ehsas nahi", "jinsi masla"],
            ["عضو میں تناؤ نہیں", "ہمبستری میں احساس نہیں", "جنسی مسئلہ"]),
        "leg_weakness": p(True,
            ["legs are very weak", "severe weakness in my legs", "severe weakness in my leg", "leg gives way", "legs give way",
             "leg keeps giving way", "foot drop", "foot is dragging", "foot drags", "dragging my foot", "foot slaps",
             "cant lift my foot", "cannot lift my foot", "cant move my legs", "cannot move my legs", "cant move my leg",
             "cant move my ankle"],
            ["taangon mein bohat kamzori", "taang mein bohat kamzori", "taang jawab de jati", "paon ghisat raha",
             "paon nahi utha sakta", "taang nahi hil rahi", "taangein nahi hil rahi", "paon nahi hil raha"],
            ["ٹانگوں میں بہت کمزوری", "ٹانگ میں بہت کمزوری", "ٹانگ جواب دے جاتی", "پاؤں گھسٹ رہا",
             "پاؤں نہیں اٹھا سکتا", "ٹانگ نہیں ہل رہی", "ٹانگیں نہیں ہل رہی", "پاؤں نہیں ہل رہا"]),
    },
}

PHRASES.update({region: {question_id: p(True, *(text.split("|") for text in texts)) for question_id, texts in questions.items()}
                for region, questions in MORE.items()})

#: Notes shown to the reviewers next to a question.
FLAGS = {
    ("knee", "ottawa_age"): "Unlikely to be typed, and only these fixed wordings are caught (\"I am 60\" is not). Keep or drop?",
    ("knee", "fibula_tender"): "A press-and-check question: unlikely to be typed unprompted.",
    ("knee", "patella_tender"): "A press-and-check question: unlikely to be typed unprompted.",
    ("ankle", "malleolus_tender"): "A press-and-check question: unlikely to be typed unprompted.",
    ("ankle", "midfoot_tender"): "A press-and-check question: unlikely to be typed unprompted.",
    ("knee", "numb_injury"): "A bare \"numb\" / \"numbness\" is NOT caught: the phrase must name the leg, foot or toes.",
    ("ankle", "numb"): "A bare \"numb\" / \"numbness\" is NOT caught: the phrase must name the foot, ankle or toes. "
                       "An existing test requires that \"my hand went numb\" finds nothing here. Is that right for a patient?",
    ("lumbar", "sexual"): "The Urdu and Roman Urdu wording is sensitive: a native speaker must check it.",
    ("neck", "age65"): "Unlikely to be typed, and only these fixed wordings are caught.",
    ("chest", "sudden_pressure"): "This bank has no `chest` question, so plain \"chest pain\" opens this one, which asks about sudden pain that "
                                  "has not gone away. A patient may then answer No. Is another route needed?",
    ("wrist", "lost_feeling"): "\"Hand is numb\" opens this. An older test expects \"my hand went numb\" to find nothing outside the shoulder: "
                               "decide this before the wrist is switched on.",
    ("elbow", "swelling_fever"): "The question needs both; either word opens it. \"Arm is swollen\" is in this list (see the wrist note).",
    ("forearm", "swelling_fever"): "The question needs both; either word opens it. \"Arm is swollen\" is in this list (see the wrist note).",
    ("hip", "testicle_severe"): "Sensitive Urdu and Roman Urdu wording: a native speaker must check it.",
    ("abdomen", "vaginal_bleeding"): "Sensitive Urdu and Roman Urdu wording: a native speaker must check it.",
    ("calf", "saddle_bladder"): "Sensitive Urdu and Roman Urdu wording: a native speaker must check it.",
}


#: Predictable English variations, applied to every English phrase above, so the lists above stay short enough to check.
PARTS = ("knee", "kneecap", "ankle", "foot", "toes", "leg", "calf", "lower leg", "groin", "buttocks", "bottom", "genitals",
         "neck", "hip", "elbow", "wrist", "hand", "finger", "fingers", "arm", "forearm", "face", "testicle", "thigh", "skin")
DETERMINERS = ("my", "the", "this")


def variations(phrase):
    """"my knee" also as "the/this knee"; "knee is numb" also as "knee has gone numb" and so on. Same meaning, more spellings."""
    found = [phrase]
    for part in PARTS:
        for verb, others in (("is", ("has gone", "has become", "has turned", "went", "feels", "is really", "is very")),
                             ("are", ("have gone", "have become", "have turned", "went", "feel", "are really", "are very"))):
            start = f"{part} {verb} "
            if phrase.startswith(start):
                found += [f"{part} {other} {phrase[len(start):]}" for other in others]
    for text in list(found):
        for det in DETERMINERS:
            if text.startswith(f"{det} "):
                found += [f"{other} {text[len(det) + 1:]}" for other in DETERMINERS]
            for other in DETERMINERS:
                if f" {det} " in text:
                    found.append(text.replace(f" {det} ", f" {other} "))
    return list(dict.fromkeys(found))


def english(phrases):
    return list(dict.fromkeys(v for phrase in phrases for v in variations(phrase)))


def region_entries(region):
    bank = bank_for(region)
    out = []
    for question_id, spec in PHRASES[region].items():
        question = bank.by_id[question_id]
        if spec["value"] not in question["dangerAnswers"]:
            raise SystemExit(f"{region}.{question_id}: {spec['value']!r} is not a danger answer")
        for lang in LANGS:
            out.append({"id": f"{region}_{question_id}_{lang}", "region": region, "questionId": question_id,
                        "value": spec["value"], "lang": lang, "review": REVIEW[lang],
                        "phrases": english(spec[lang]) if lang == "en" else spec[lang]})
    return out


def render(doc):
    """The same one-entry-per-block layout as the live file."""
    lines = ["{"]
    for key in ("schemaVersion", "label", "note"):
        lines.append(f"  {json.dumps(key)}: {json.dumps(doc[key], ensure_ascii=False)},")
    lines.append('  "entries": [')
    for i, entry in enumerate(doc["entries"]):
        keys = [k for k in ("id", "region", "questionId", "value", "lang", "review") if k in entry]
        head = ", ".join(f"{json.dumps(k)}: {json.dumps(entry[k], ensure_ascii=False)}" for k in keys)
        lines += ["    {", "      " + head + ",", f"      \"phrases\": {json.dumps(entry['phrases'], ensure_ascii=False)}",
                  "    }" + ("," if i < len(doc["entries"]) - 1 else "")]
    lines += ["  ]", "}", ""]
    return "\n".join(lines)


def sheet():
    lines = [
        "# S10: phrase lists for the 12 regions other than the shoulder (to be checked)", "",
        "Draft, awaiting clinician review. Demo only, not for real patients. **Machine-written. Nobody has checked these lists.**",
        ("**All 12 regions are still switched off.** Generated by `scripts/build_region_phrases.py` (nine regions' phrases are in "
        "`scripts/region_phrases_more.py`): change phrases there."), "",
        "## How to check", "",
        "A phrase found in a patient's typed words only opens the fixed question. It never answers it. A negated sentence (\"no numbness\") also opens it, on purpose.",
        "Matching is on the exact words in order. A different wording, spelling or word order is **missed**, so please add the ways people really say it.", "",
        "For each question: are any phrases wrong, and what is missing? Urdu and Roman Urdu need a native speaker.",
        "Roman Urdu has many spellings, and verb endings change with gender and number: check both.", "",
        "The English lists below are the base phrases. The script also adds predictable variations (\"my / the / this\", and",
        "\"is / has gone / has become / has turned / went / feels / is really / is very\" after a body part). The JSON holds them all.", "",
        "`chest` and `breathing` use the existing phrases in the regions whose banks ask them.", "",
        "## A gap that phrases cannot fix", "",
        ("**The abdomen bank does not ask `chest`.** Typed chest pain in an abdomen chat opens nothing. A phrase can only open a question the bank "
        "already asks, so Zaid, Saud and the doctor need to decide what should happen before the abdomen is switched on."), "",
    ]
    for region, questions in PHRASES.items():
        bank = bank_for(region)
        lines += [f"## {region.capitalize()} ({len(questions)} questions)", ""]
        for question_id, spec in questions.items():
            lines += [f"### `{region}.{question_id}`: {bank.by_id[question_id]['wording']}", "",
                      f"A hit opens this question (danger answer: `{json.dumps(spec['value'])}`)."]
            if (region, question_id) in FLAGS:
                lines.append(f"**Note:** {FLAGS[region, question_id]}")
            lines.append("")
            lines += [f"- **{lang}:** " + "; ".join(spec[lang]) for lang in LANGS]
            lines += ["", "- [ ] Zaid checked", "- [ ] Saud checked", "- [ ] Native speaker checked (Urdu, Roman Urdu)", ""]
    lines += ["## Known weakness", "",
              ("In a test with 24 everyday sentences written before the English variations were added, the draft caught 3 before and 9 after. "
              "The sentences were written by Claude, not collected from patients, so this is a rough sign only. Missed examples: "
              "\"I am not able to walk\", \"my knee is really swollen\", \"I have lost bladder control\", \"my groin has gone numb\", "
              "\"my legs have become very weak\". **Real wordings from reviewers and native speakers are needed before any region is switched on.**"),
              "",
              ("That test covered knee, ankle and lumbar. For the other nine regions, 49 sentences were written before their lists, and 33 were "
              "caught. **That score is too high to trust:** the same author wrote the lists straight after the sentences. Misses included "
              "\"my chest feels like it is being squeezed\", \"the pain goes down my left arm\", \"I coughed up some blood\" and "
              "\"my calf suddenly became red and hot\". Urdu and Roman Urdu were not tested at all."),
              "",
              ("The same kind of test on the **live shoulder list** caught 2 of 10 (missed, for example, \"my arm has gone cold\" and "
              "\"my arm will not move\"). The shoulder list was not changed. The fixed safety questions are still asked."), "",
              "## Switching a region on (only after the boxes above)", "",
              "1. Move that region's entries from `shared/red_flag_phrases_draft_s10.json` into `shared/red_flag_phrases.json`.",
              "2. Add the region to `READY_REGIONS` in `server/app/phrase_detector.py`.",
              ("3. Update the tests that pin today's state (`test_entries_without_a_region_are_shoulder_entries`, "
              "`test_only_the_shoulder_has_a_phrase_list_today`, the default in `test_all_regions.py`), and run `pytest -q`."), ""]
    return "\n".join(lines)


def document():
    return {"schemaVersion": 1, "label": "draft, awaiting clinician review",
            "note": "S10 draft for the 12 regions other than the shoulder. Machine-written, nobody has checked it. NOT read by the server. "
                    "Generated by scripts/build_region_phrases.py. Demo only, not for real patients.",
            "entries": [e for region in PHRASES for e in region_entries(region)]}


def main():
    doc = document()
    PATH.write_text(render(doc), encoding="utf-8", newline="\n")
    SHEET.write_text(sheet(), encoding="utf-8", newline="\n")
    print(len(doc["entries"]), "draft entries;", sum(len(e["phrases"]) for e in doc["entries"]), "phrases")


if __name__ == "__main__":
    main()
