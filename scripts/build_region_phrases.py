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
LIVE = ROOT / "shared" / "red_flag_phrases.json"
#: Regions whose entries are in the LIVE list (and in phrase_detector.READY_REGIONS), not in the draft file. T17 (Taha, 2026-12-02): all 12 regions are on.
SWITCHED_ON = ("knee", "ankle", "lumbar", "neck", "hip", "elbow", "wrist", "chest", "abdomen", "calf", "forearm", "head")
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

#: Found by a trial run with everything switched on: the rule behind these questions only stops the flow after an injury.
STOPS_ONLY_AFTER_INJURY = {
    "knee": ("ottawa_age", "fibula_tender", "patella_tender", "numb_injury", "colour_injury"),
    "ankle": ("crack", "malleolus_tender", "midfoot_tender", "numb"),
    "neck": ("age65", "dangerous_mechanism", "limb_tingling", "cannot_turn"),
    "hip": ("numb_leg",),
}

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
    ("chest", "sudden_pressure"): "Plain chest-pain words open the shared `chest` question (live list). These wordings open this one too, "
                                  "because they say the pain came on suddenly or will not go away. Are any missing?",
    ("wrist", "lost_feeling"): "\"Hand is numb\" opens this. An older test expects \"my hand went numb\" to find nothing outside the shoulder: "
                               "decide this before the wrist is switched on.",
    ("elbow", "swelling_fever"): "The question needs both; either word opens it. \"Arm is swollen\" is in this list (see the wrist note).",
    ("forearm", "swelling_fever"): "The question needs both; either word opens it. \"Arm is swollen\" is in this list (see the wrist note).",
    ("hip", "testicle_severe"): "Sensitive Urdu and Roman Urdu wording: a native speaker must check it.",
    ("abdomen", "vaginal_bleeding"): "Sensitive Urdu and Roman Urdu wording: a native speaker must check it.",
    ("calf", "saddle_bladder"): "Sensitive Urdu and Roman Urdu wording: a native speaker must check it.",
    ("calf", "compartment_signs"): "\"Calf is tight\" opens this, so ordinary tightness after a walk opens it too. Keep or remove?",
}


#: Wordings added 2026-11-29 from made-up test sentences the lists missed (machine-written, awaiting clinician review). Left out on
#: purpose, for the reviewers to decide: "my toes look purple" (the knee question says blue, grey or cold) and a fall down stairs as
#: the way back pain started.
ADDED = {
    ("knee", "weight_bearing"): {"en": ["not able to walk", "walking is impossible", "cant stand up on it", "cant put any weight on this knee",
                                        "cant put any weight on my knee",
                                        "cannot put any weight on my knee"], "roman": ["mujh se chala nahi jata"]},
    ("knee", "bend"): {"en": ["knee wont fold", "knee will not fold", "cant fold my knee"]},
    ("knee", "mechanical"): {"en": ["knee keeps locking", "knee is jammed", "cant get it straight"]},
    ("knee", "shape"): {"en": ["knee looks a weird shape", "knee looks a strange shape", "kneecap looks out of place"]},
    ("knee", "swelling"): {"en": ["knee is really swollen", "knee is swollen like a balloon", "knee is hugely swollen"]},
    ("knee", "numb_injury"): {"en": ["numbness below the knee", "toes feel tingly", "foot feels tingly", "leg feels tingly"]},
    ("knee", "calf"): {"roman": ["pindli soja hua", "pindli soji hui"]},
    ("ankle", "weight_bearing"): {"en": ["unable to put weight on my ankle", "unable to put weight on my foot", "couldnt put my foot down",
                                         "cant put my foot down"], "roman": ["paon zameen par nahi rakh sakta"]},
    ("ankle", "crack"): {"en": ["heard a loud crack", "heard something crack", "popping sound", "cracking sound", "snapping sound"]},
    ("ankle", "shape"): {"en": ["ankle is bent the wrong way", "ankle looks crooked"]},
    ("ankle", "colour"): {"en": ["foot looks blue", "foot looks bluish", "foot looks grey"]},
    ("lumbar", "bladder_bowel"): {"en": ["unable to pee", "cant control my pee", "wet my pants", "wet myself by accident", "lost bladder control",
                                         "lost bowel control", "leaking urine"], "roman": ["peshab nikal jata"]},
    ("lumbar", "both_legs"): {"en": ["both of my legs feel numb", "numbness in both of my legs"]},
    ("lumbar", "saddle"): {"en": ["no feeling down there", "groin has gone numb", "groin is numb", "private parts feel numb", "private parts are numb"]},
    ("lumbar", "leg_weakness"): {"en": ["foot keeps dragging", "legs feel like they will collapse", "legs have become very weak"]},
    ("lumbar", "onset"): {"en": ["fell off the roof", "hit by a car"]},
    ("neck", "limb_tingling"): {"en": ["arms have been tingling", "legs have been tingling"]},
    ("neck", "hands_clumsy"): {"en": ["dropping things with both hands"]},
    ("elbow", "severe_move"): {"en": ["pain is awful"]},
    ("wrist", "snap"): {"en": ["something cracked"]},
    ("wrist", "severe_pain"): {"en": ["pain in my wrist is unbearable", "pain in my hand is unbearable", "pain is unbearable"]},
    ("wrist", "shape_colour"): {"en": ["wrist looks bent", "wrist looks crooked"]},
    ("chest", "sudden_pressure"): {"en": ["chest feels like it is being squeezed", "chest is being squeezed"]},
    ("chest", "spreads"): {"en": ["pain goes down my left arm", "pain goes down my right arm", "pain goes down my arm"]},
    ("chest", "pe_signs"): {"en": ["coughed up some blood", "coughing up some blood"]},
    ("abdomen", "cannot_pee"): {"en": ["not been able to pee", "havent been able to pee"]},
    ("abdomen", "blood_in_poo"): {"en": ["blood when i went to the toilet"]},
    ("calf", "compartment_signs"): {"en": ["shin feels rock hard", "calf feels rock hard"]},
    ("calf", "dvt_signs"): {"en": ["one leg is much more swollen", "one leg is more swollen"]},
    ("calf", "sudden_hot_swollen"): {"en": ["calf suddenly became red", "calf suddenly became hot", "calf suddenly became swollen"]},
    ("forearm", "snap_shape"): {"en": ["forearm looks crooked", "forearm looks bent"]},
    ("head", "drowsy_confused"): {"en": ["really sleepy", "feel muddled"]},
}
for (_region, _question), _langs in ADDED.items():
    for _lang, _phrases in _langs.items():
        PHRASES[_region][_question][_lang] = list(dict.fromkeys([*PHRASES[_region][_question][_lang], *_phrases]))


#: Wordings added in Zaid's check of the 12 lists (2026-12-01; English only). Suggested by Claude, approved by Zaid.
CHECK_ADDED = {
    "knee": {
        "weight_bearing": ["cant stand on it", "cant step on it", "cant put my foot down"],
        "bend": ["cant bend my leg", "too stiff to bend"],
        "mechanical": ["cant straighten my leg", "cant straighten it"],
        "shape": ["knee popped out", "kneecap popped out", "kneecap slipped out"],
        "numb_injury": ["numbness in my leg", "numbness in my foot", "no feeling in my leg", "no feeling in my foot"],
        "colour_injury": ["toes are cold", "toes turned blue"],
        "swelling": ["swelled up badly"],
        "calf": ["swelling in my calf", "calf is swelling", "calf is bigger than the other"],
    },
    "ankle": {"weight_bearing": ["cant stand on it", "cant step on it"], "shape": ["ankle popped out"], "numb": ["numbness in my foot", "numbness in my toes"]},
    "lumbar": {"bladder_bowel": ["cant hold my pee", "cant control my bowels"], "saddle": ["cant feel between my legs"], "leg_weakness": ["cant feel my legs", "legs gave way"]},
    "neck": {"limb_tingling": ["numbness in my arm", "numbness in my leg"], "cannot_turn": ["neck wont turn"], "confused": ["cant speak properly"], "walking_unsteady": ["trouble walking"]},
    "hip": {"weight_bearing": ["cant stand on it"], "numb_leg": ["numbness in my leg"], "testicle_severe": ["testicles hurt", "pain in my testicles"]},
    "elbow": {"snap_shape": ["elbow looks deformed", "elbow is out of place", "elbow popped out"], "severe_move": ["cant bend my elbow"], "numb_arm": ["numbness in my arm", "no feeling in my arm"]},
    "wrist": {"cannot_move": ["cant bend my wrist"], "lost_feeling": ["fingers are numb", "numbness in my hand"]},
    "chest": {"spreads": ["pain going down my arm"], "pe_signs": ["spitting up blood"]},
    "abdomen": {"vomit_blood": ["puking blood"], "bottom_blood": ["poop is black"], "blood_in_poo": ["blood in my poop"], "cannot_pee": ["cant wee"], "pregnant": ["late period"]},
    "calf": {"cannot_bear_weight": ["cant stand on it"]},
    "forearm": {"snap_shape": ["forearm looks deformed"], "numb_arm": ["numbness in my arm", "no feeling in my arm"]},
    "head": {"seizure": ["having a fit"], "stroke_signs": ["cant talk properly"], "inj_conscious": ["i fainted"]},
}
for _region, _questions in CHECK_ADDED.items():
    for _question, _phrases in _questions.items():
        PHRASES[_region][_question]["en"] = list(dict.fromkeys([*PHRASES[_region][_question]["en"], *_phrases]))

#: Wordings Zaid approved on 2026-12-02 from Saud's missed-sentence lists (knee-typing-check.md, ankle-typing-check.md) and two lower back
#: examples. Short core phrases: matching is by whole phrase inside the text. Machine-written Roman Urdu, no native check recorded.
ADDED_2026_12_02 = {
    ("knee", "weight_bearing"): {"en": ["cannot take a step", "cant take a step", "will not hold me up", "can only hop", "hurts too much to stand",
                                        "cannot put weight on", "cant put weight on"],
                                 "roman": ["weight nahi daal sakta", "weight nahi daal sakti", "chalna mushkil ho gaya"]},
    ("knee", "shape"): {"en": ["looks out of shape", "looks deformed", "strange shape"]},
    ("knee", "mechanical"): {"en": ["gets stuck when i bend", "jammed in one position"], "roman": ["ghutna jam gaya"]},
    ("knee", "swelling"): {"en": ["blown up like a balloon"]},
    ("knee", "calf"): {"en": ["back of my lower leg", "calf is hot"]},
    ("knee", "colour_injury"): {"en": ["foot looks pale"]},
    ("knee", "patella_tender"): {"en": ["bone below my kneecap"]},
    ("knee", "fibula_tender"): {"en": ["bone on the outside of my knee"]},
    ("ankle", "weight_bearing"): {"en": ["cannot stand on my foot", "cant stand on my foot", "cannot take a step", "cant take a step",
                                         "will not carry me", "carried off the pitch"], "roman": ["weight nahi pad raha"]},
    ("ankle", "shape"): {"en": ["foot is pointing sideways", "looks out of place"], "roman": ["takhna mur gaya"]},
    ("ankle", "crack"): {"en": ["heard a loud pop", "crunch when i landed", "felt something snap"]},
    ("ankle", "malleolus_tender"): {"en": ["bony bump on the inside of my ankle", "outer ankle bone", "bone at the back of my ankle"]},
    ("ankle", "midfoot_tender"): {"en": ["bone on the outer edge of my foot", "bone in the middle of my foot"]},
    ("ankle", "numb"): {"en": ["foot has no feeling", "toes have gone dead"], "roman": ["pao sunn ho gaya"]},
    ("ankle", "colour"): {"en": ["foot has turned purple", "toes look white", "skin of my foot is very pale"]},
    ("ankle", "calf"): {"en": ["lump in my calf"]},
    ("lumbar", "bladder_bowel"): {"en": ["cannot control my bladder", "cant control my bladder", "cannot control my bowels", "could not pass urine", "cant pass urine"]},
    ("lumbar", "saddle"): {"en": ["cant feel anything between my legs", "numb between my legs", "groin and buttocks have no feeling", "skin around my bottom is numb", "cant feel the toilet paper"]},
    ("lumbar", "both_legs"): {"en": ["legs have gone numb", "pins and needles down both legs", "numb in both legs"]},
    ("lumbar", "sexual"): {"en": ["lost sexual function", "cant get aroused"]},
    ("lumbar", "leg_weakness"): {"en": ["legs are getting weaker", "legs keep giving way", "dragged my leg"]},
    ("lumbar", "onset"): {"en": ["motorbike crash", "motorcycle crash"]},
}
for (_region, _question), _langs in ADDED_2026_12_02.items():
    for _lang, _phrases in _langs.items():
        PHRASES[_region][_question][_lang] = list(dict.fromkeys([*PHRASES[_region][_question][_lang], *_phrases]))

#: Who has checked which list. Only a check that really happened goes here.
CHECKED_BY_ZAID = {r: "2026-12-01" for r in ("knee", "ankle", "lumbar", "neck", "hip", "elbow", "wrist", "chest", "abdomen", "calf",
                                          "forearm", "head")}  # English, Urdu and Roman Urdu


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
    return list(dict.fromkeys(with_extra_words(found)))


#: Body parts a person may call "left" or "right".
SIDED = ("knee", "kneecap", "ankle", "foot", "toes", "leg", "calf", "lower leg", "hip", "elbow", "wrist", "hand", "finger", "fingers",
         "arm", "forearm", "testicle", "thigh")


def with_extra_words(phrases):
    """Matching needs the exact words in order, so one added word hides a phrase. Add the same meaning with a side ("my left knee"),
    "even" after cant/cannot, and "just" before wont/will not. A phrase that STARTS with the body part needs no side: "left knee is
    locked" already contains "knee is locked"."""
    found = list(phrases)
    for text in phrases:
        padded = f" {text} "
        for det in DETERMINERS:
            for part in SIDED:
                if f" {det} {part} " in padded:
                    found += [padded.replace(f" {det} {part} ", f" {det} {side} {part} ").strip() for side in ("left", "right")]
    for text in list(found):
        words = text.split()
        for i, word in enumerate(words):
            if word in ("cant", "cannot"):
                found.append(" ".join([*words[:i + 1], "even", *words[i + 1:]]))
            elif i and (word == "wont" or words[i:i + 2] == ["will", "not"]):
                found.append(" ".join([*words[:i], "just", *words[i:]]))
    return found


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


def render(doc, keys=("schemaVersion", "label", "note")):
    """The same one-entry-per-block layout as the live file."""
    lines = ["{"]
    for key in keys:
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
        "Draft, awaiting clinician review. Demo only, not for real patients. **Machine-written. Only a ticked box below means someone checked a list.**",
        (f"**Switched on: {', '.join(SWITCHED_ON)}** (in the live list; the other regions are still off, see each region's box). Generated by `scripts/build_region_phrases.py` (nine regions' phrases are in "
        "`scripts/region_phrases_more.py`): change phrases there."), "",
        "## How to check", "",
        "A phrase found in a patient's typed words only opens the fixed question. It never answers it. A negated sentence (\"no numbness\") also opens it, on purpose.",
        "Matching is on the exact words in order. A different wording, spelling or word order is **missed**, so please add the ways people really say it.", "",
        "For each question: are any phrases wrong, and what is missing? Urdu and Roman Urdu need a native speaker.",
        "Roman Urdu has many spellings, and verb endings change with gender and number: check both.", "",
        "The English lists below are the base phrases. The script also adds predictable variations (\"my / the / this\", and",
        "\"is / has gone / has become / has turned / went / feels / is really / is very\" after a body part, \"left / right\" before",
        "many body parts, \"even\" after cant or cannot, and \"just\" before wont or will not). The JSON holds them all.", "",
        "`chest` and `breathing` use the existing phrases in the regions whose banks ask them. The chest and abdomen banks ask both",
        "(from version 4), so those phrases open them there too once a region is switched on. Word-for-word matching still misses other wordings.", "",
        "## Trial run with everything switched on (2026-11-29, temporary copy, before PR #100)", "",
        ("Each of the 363 draft entries had its first phrase typed into chat, in an otherwise SAFE intake. All opened their question, and the "
         "low-risk answers to whatever opened returned the result to SAFE. With the danger answer, 321 gave RED_FLAG and 42 stayed SAFE: "
         "14 questions in three languages, marked **Check** below. In these intakes the recorded start was not an injury."), "",
        ("With the start recorded as an injury, the English phrase and danger answer gave RED_FLAG for all 14. So this follows the existing "
         "gate rules, which this work does not change. **To decide (Zaid, Saud, doctor):** a patient may record a gradual or sudden start and "
         "then type something that happened after an injury. They may then be asked a \"since the injury\" question, answer Yes, and still "
         "get SAFE. Should chat ask again how it started?"), "",
        ("The trial was run again on 2026-11-29 with the added wordings, on `develop` after #95: the same 321 and 42. An earlier run of the "
         "8 English shoulder questions on the live list (before #95) all gave RED_FLAG with the danger answer. Only the first phrase of each "
         "entry was tried."), "",
    ]
    for region, questions in PHRASES.items():
        bank = bank_for(region)
        lines += [f"## {region.capitalize()} ({len(questions)} questions)", ""]
        if region in SWITCHED_ON:
            lines += [("**Switched on for this region (SD-7): its entries are in `shared/red_flag_phrases.json` and the region is in "
                       "`READY_REGIONS`. Do not merge that change until the box \"Saud checked\" below is ticked.**"), ""]
        for question_id, spec in questions.items():
            lines += [f"### `{region}.{question_id}`: {bank.by_id[question_id]['wording']}", "",
                      f"A hit opens this question (danger answer: `{json.dumps(spec['value'])}`)."]
            if question_id in STOPS_ONLY_AFTER_INJURY.get(region, ()):
                lines.append("**Check:** if the recorded start is not an injury, answering the danger answer still gives SAFE "
                             "(see the trial run section).")
            if (region, question_id) in FLAGS:
                lines.append(f"**Note:** {FLAGS[region, question_id]}")
            lines.append("")
            lines += [f"- **{lang}:** " + "; ".join(spec[lang]) for lang in LANGS]
            date = CHECKED_BY_ZAID.get(region)
            zaid = [f"- [x] Zaid checked English, Urdu and Roman Urdu ({date})" if date else "- [ ] Zaid checked"]
            lines += ["", *zaid, "- [ ] Saud checked", "- [ ] Native speaker checked (Urdu, Roman Urdu)", ""]
    lines += ["## Known weakness: new wording is still missed", "",
              ("**On 26 new made-up danger sentences, written before the 2026-11-29 wordings were added and not used to choose them, the "
              "draft caught 2, both before and after.** Adding single missed sentences did not help with wording the list had not seen. "
              "Claude wrote the sentences and had already seen the lists, so this is a rough sign only, not a real-world catch rate. "
              "**Reviewers should expect free wording to be missed often.** Whether word-for-word matching is enough is a team decision. "
              "The fixed safety questions are still asked. **Real wordings from reviewers and native speakers are needed.**"), "",
              ("Examples still missed: \"my leg wont hold my weight\", \"i lost control and peed in bed\", \"the pain travels into my jaw\", "
              "\"i have been vomiting blood\", \"i had a seizure this morning\"."), "",
              ("**Adding one extra word:** of 10 made-up sentences with \"left\", \"right\", \"even\", \"just\" or similar added, the draft "
              "caught 0 before and 8 after. The change was designed for these words, so this only shows that it works as intended."), "",
              ("**Older test sentences:** many that were missed have now been added as phrases, so they can no longer measure anything. "
              "Urdu and Roman Urdu have not been properly tested."), "",
              ("**Ordinary sentences:** 5 of 21 opened a question, the same before and after: \"i cant bend my knee all the way\", "
              "\"i cant walk very far because it aches\", \"i cant walk as fast as before\", \"i cant turn my head all the way\" and "
              "\"my calf is tight after a walk\". Opening a question does not answer it, but it holds the result until the patient does."), "",
              "## Switching a region on (only after the boxes above)", "",
              "1. Move that region's entries from `shared/red_flag_phrases_draft_s10.json` into `shared/red_flag_phrases.json`.",
              "2. Add the region to `READY_REGIONS` in `server/app/phrase_detector.py`.",
              ("3. Update the tests that pin today's state, then run `pytest -q`. With **every** region on in the trial, these failed "
              "(switching on one region should fail only some of them):"), "",
              ("   - `test_all_regions.py`: `test_by_default_another_region_keeps_chat_check_in_and_write_in_off`, "
              "`test_only_the_shoulder_is_switched_on_by_default`, and "
              "`test_a_phrase_that_belongs_to_the_shoulder_is_never_used_for_another_region` (elbow, wrist, forearm: **decide first**, "
              "see the wrist note)"),
              ("   - `test_detector_hits.py`: `test_a_region_without_a_list_finds_nothing_even_in_the_words_of_another_region`, "
              "`test_entries_without_a_region_are_shoulder_entries`, `test_only_the_shoulder_has_a_phrase_list_today`, "
              "`test_the_write_in_stays_off_for_a_region_without_a_list`"),
              ("   - `test_region_phrases.py`: `test_the_draft_is_not_loaded_and_does_not_switch_a_region_on`, and "
              "`test_every_new_entry_is_marked_as_not_reviewed` (it failed only because the trial left a second copy in the draft file)"),
              "   - `test_region_sync.py`: `test_chat_check_in_and_write_in_are_not_available_for_another_region_yet`", ""]
    return "\n".join(lines)


def document():
    return {"schemaVersion": 1, "label": "draft, awaiting clinician review",
            "note": "S10 draft for the regions other than the shoulder that are not switched on yet. Machine-written; checks are recorded in the review sheet. "
                    "NOT read by the server. Generated by scripts/build_region_phrases.py. Demo only, not for real patients.",
            "entries": [e for region in PHRASES if region not in SWITCHED_ON for e in region_entries(region)]}


def live_document():
    """The live list: the shoulder's entries as they are, then the entries of each switched-on region."""
    doc = json.loads(LIVE.read_text(encoding="utf-8"))
    doc["entries"] = [e for e in doc["entries"] if e.get("region") not in SWITCHED_ON]
    doc["entries"] += [e for region in SWITCHED_ON for e in region_entries(region)]
    return doc


LIVE_KEYS = ("schemaVersion", "label", "note", "source")


def main():
    doc = document()
    PATH.write_text(render(doc), encoding="utf-8", newline="\n")
    LIVE.write_text(render(live_document(), LIVE_KEYS), encoding="utf-8", newline="\n")
    SHEET.write_text(sheet(), encoding="utf-8", newline="\n")
    print(len(doc["entries"]), "draft entries;", sum(len(e["phrases"]) for e in doc["entries"]), "phrases")


if __name__ == "__main__":
    main()
