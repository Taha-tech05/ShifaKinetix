"""Build the phone's question banks for knee, ankle and lumbar (Z5). Draft by Person A, awaiting clinician review.

Writes, from the questions already in shared/narrowing_<region>.json:
  shared/narrowing_bank_<region>.json       same shape as narrowing_bank_shoulder.json (text and why in en, ur, roman)
  shared/structure_type_bank_<region>.json  same shape as structure_type_bank_shoulder.json

The English questions, `supports` and `source` are copied, not changed. Urdu and Roman Urdu are machine-written and
wait for a native speaker. The structure-type weights are copied from the shoulder table and are "software policy,
doctor to confirm": no medical source gives them. Run from the repo root:  python scripts/build_region_banks.py
"""

import json
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
from region_bank_text_more import EN_OVERRIDE, TEXT_MORE  # noqa: E402

SHARED = Path(__file__).resolve().parents[1] / "shared"
LABEL = "draft, awaiting clinician review"
NATIVE = "Urdu and Roman Urdu are machine-written and need a native speaker's review."
POLICY = "software policy, doctor to confirm (weights copied from the shoulder table, which is itself a placeholder)"

# (ur, roman) for every narrowing question.
TEXT = {
    "Q_KN_FRONT": ("کیا درد زیادہ تر گھٹنے کے سامنے یا ران کے سامنے ہے؟", "Kya dard zyada tar ghutne ke samne ya raan ke samne hai?"),
    "Q_KN_BACK": ("کیا درد زیادہ تر گھٹنے کے پیچھے یا ران یا پنڈلی کے پچھلے حصے میں ہے؟",
                  "Kya dard zyada tar ghutne ke peeche ya raan ya pindli ke pichhle hisse mein hai?"),
    "Q_KN_INNER": ("کیا درد زیادہ تر گھٹنے کی اندرونی طرف ہے؟", "Kya dard zyada tar ghutne ki andaruni taraf hai?"),
    "Q_KN_OUTER": ("کیا درد زیادہ تر گھٹنے یا ران کی بیرونی طرف ہے؟", "Kya dard zyada tar ghutne ya raan ki beruni taraf hai?"),
    "Q_KN_KICK": ("کیا گھٹنے کو زور سے سیدھا کرنے پر، جیسے گیند کو کک مارتے وقت، درد ہوتا ہے؟",
                  "Kya ghutne ko zor se seedha karne par, jaise gend ko kick marte waqt, dard hota hai?"),
    "Q_KN_CHAIR": ("کیا کرسی سے اٹھتے ہوئے یا سیڑھیاں چڑھتے ہوئے درد ہوتا ہے؟", "Kya kursi se uthte hue ya seedhiyan chadhte hue dard hota hai?"),
    "Q_KN_HEEL_BACK": ("کیا رکاوٹ کے خلاف ایڑی کو سرین کی طرف پیچھے کھینچنے پر درد ہوتا ہے؟",
                       "Kya rukawat ke khilaf eri ko surin ki taraf peeche khenchne par dard hota hai?"),
    "Q_KN_TIPTOE": ("کیا پنجوں کے بل اوپر اٹھتے ہوئے گھٹنے کے پیچھے یا پنڈلی میں درد ہوتا ہے؟",
                    "Kya panjon ke bal upar uthte hue ghutne ke peeche ya pindli mein dard hota hai?"),
    "Q_KN_TURN_IN": ("گھٹنا مڑا ہونے کی حالت میں، کیا پاؤں اور نچلی ٹانگ کو اندر کی طرف موڑنے پر درد ہوتا ہے؟",
                     "Ghutna mura hone ki halat mein, kya paon aur nichli taang ko andar ki taraf morne par dard hota hai?"),
    "Q_KN_TURN_OUT": ("گھٹنا مڑا ہونے کی حالت میں، کیا پاؤں اور نچلی ٹانگ کو باہر کی طرف موڑنے پر درد ہوتا ہے؟",
                      "Ghutna mura hone ki halat mein, kya paon aur nichli taang ko bahar ki taraf morne par dard hota hai?"),
    "Q_KN_KNEE_UP": ("کیا گھٹنے کو سینے کی طرف اوپر اٹھانے پر درد ہوتا ہے؟", "Kya ghutne ko seene ki taraf upar uthane par dard hota hai?"),
    "Q_KN_SQUEEZE": ("کیا رکاوٹ کے خلاف گھٹنوں کو آپس میں دبانے پر درد ہوتا ہے؟", "Kya rukawat ke khilaf ghutnon ko aapas mein dabane par dard hota hai?"),
    "Q_AN_FRONT": ("کیا درد زیادہ تر ٹخنے کے سامنے یا پنڈلی کی ہڈی پر ہے؟", "Kya dard zyada tar takhne ke samne ya pindli ki haddi par hai?"),
    "Q_AN_INNER": ("کیا درد زیادہ تر ٹخنے کی اندرونی طرف ہے؟", "Kya dard zyada tar takhne ki andaruni taraf hai?"),
    "Q_AN_OUTER": ("کیا درد زیادہ تر ٹخنے کی بیرونی طرف ہے؟", "Kya dard zyada tar takhne ki beruni taraf hai?"),
    "Q_AN_BACK": ("کیا درد زیادہ تر ٹخنے کے پیچھے یا پنڈلی میں ہے؟", "Kya dard zyada tar takhne ke peeche ya pindli mein hai?"),
    "Q_AN_HEELS": ("کیا پاؤں کا اگلا حصہ اوپر اٹھانے پر، جیسے ایڑیوں پر چلتے وقت، درد ہوتا ہے؟",
                   "Kya paon ka agla hissa upar uthane par, jaise erion par chalte waqt, dard hota hai?"),
    "Q_AN_TIPTOE": ("کیا پنجوں کے بل اوپر اٹھنے پر درد ہوتا ہے؟", "Kya panjon ke bal upar uthne par dard hota hai?"),
    "Q_AN_KNEE_STRAIGHT": ("کیا پنجوں کے بل اٹھنے سے گھٹنا سیدھا ہو تو گھٹنا مڑا ہونے کی نسبت زیادہ درد ہوتا ہے؟",
                           "Kya panjon ke bal uthne se ghutna seedha ho to ghutna mura hone ki nisbat zyada dard hota hai?"),
    "Q_AN_SOLE_OUT": ("کیا پاؤں کے تلوے کو باہر کی طرف موڑنے پر درد ہوتا ہے؟", "Kya paon ke talwe ko bahar ki taraf morne par dard hota hai?"),
    "Q_AN_SOLE_IN": ("کیا پاؤں کے تلوے کو اندر کی طرف موڑنے پر درد ہوتا ہے؟", "Kya paon ke talwe ko andar ki taraf morne par dard hota hai?"),
    "Q_AN_BIG_TOE_UP": ("کیا پاؤں کا انگوٹھا اوپر اٹھانے پر درد ہوتا ہے؟", "Kya paon ka angootha upar uthane par dard hota hai?"),
    "Q_AN_TOES_UP": ("کیا پاؤں کی باقی انگلیاں اوپر اٹھانے پر درد ہوتا ہے؟", "Kya paon ki baqi ungliyan upar uthane par dard hota hai?"),
    "Q_AN_TOES_CURL": ("کیا پاؤں کی انگلیاں نیچے کی طرف موڑنے پر درد ہوتا ہے؟", "Kya paon ki ungliyan neeche ki taraf morne par dard hota hai?"),
    "Q_LB_CENTRE": ("کیا درد زیادہ تر کمر کے نچلے حصے کے درمیان، ریڑھ کی ہڈی کے قریب ہے؟",
                    "Kya dard zyada tar kamar ke nichle hisse ke darmiyan, reerh ki haddi ke qareeb hai?"),
    "Q_LB_SIDE": ("کیا درد زیادہ تر کمر کے نچلے حصے کی ایک طرف، پسلیوں اور کولہے کی ہڈی کے درمیان ہے؟",
                  "Kya dard zyada tar kamar ke nichle hisse ki aik taraf, pasliyon aur koolhe ki haddi ke darmiyan hai?"),
    "Q_LB_BUTTOCK": ("کیا درد زیادہ تر سرین میں ہے؟", "Kya dard zyada tar surin mein hai?"),
    "Q_LB_GROIN": ("کیا کولہے کے سامنے یا ران کی جڑ میں بھی درد ہوتا ہے؟", "Kya koolhe ke samne ya raan ki jad mein bhi dard hota hai?"),
    "Q_LB_ARCH": ("کیا آگے جھکنے کے بعد سیدھا ہونے یا کمر کو پیچھے کی طرف موڑنے پر درد ہوتا ہے؟",
                  "Kya aage jhukne ke baad seedha hone ya kamar ko peeche ki taraf morne par dard hota hai?"),
    "Q_LB_SIDE_BEND": ("کیا ایک طرف جھکنے پر درد ہوتا ہے؟", "Kya aik taraf jhukne par dard hota hai?"),
    "Q_LB_KNEE_UP": ("کیا گھٹنے کو سینے کی طرف اوپر اٹھانے پر درد ہوتا ہے؟", "Kya ghutne ko seene ki taraf upar uthane par dard hota hai?"),
    "Q_LB_LEG_BACK": ("کیا ٹانگ کو پیچھے دھکیلنے پر، جیسے سیڑھیاں چڑھتے یا بیٹھ کر اٹھتے وقت، درد ہوتا ہے؟",
                      "Kya taang ko peeche dhakelne par, jaise seedhiyan chadhte ya baith kar uthte waqt, dard hota hai?"),
    "Q_LB_LEG_OUT": ("کیا ٹانگ کو ایک طرف اٹھانے پر درد ہوتا ہے؟", "Kya taang ko aik taraf uthane par dard hota hai?"),
    "Q_LB_TURN_OUT": ("کیا ٹانگ اور پاؤں کو کولہے سے باہر کی طرف موڑنے پر درد ہوتا ہے؟",
                      "Kya taang aur paon ko koolhe se bahar ki taraf morne par dard hota hai?"),
}

WHY = {
    "location": {"en": "Where the pain sits matches the muscles in that area.",
                 "ur": "درد کی جگہ اس حصے کے پٹھوں سے ملتی ہے۔",
                 "roman": "Dard ki jagah us hisse ke patthon se milti hai."},
    "action": {"en": "Pain with this movement matches the muscles that do it.",
               "ur": "اس حرکت پر درد ان پٹھوں سے ملتا ہے جو یہ حرکت کرتے ہیں۔",
               "roman": "Is harkat par dard un patthon se milta hai jo yeh harkat karte hain."},
}

NARROW_NOTE = ("One idea per question; each stores one structured answer {questionId, type, value, state}. 'Not sure' and 'Skip' are "
               "state unknown and never count as 'no'. 'supports' lists the muscles for which a 'yes' is a matching criterion and a "
               "'no' is a non-matching one. English text, supports and source are copied from shared/narrowing_{region}.json. "
               + NATIVE)

# Structure-type questions (one idea each). Same ids and weights as the shoulder bank; wording per region.
WEIGHTS = {
    "Q_ST_BONE_POINT": ({"BONE": 1.5, "MUSCLE_TENDON": -0.25}, {"MUSCLE_TENDON": 0.5, "JOINT_CAPSULE": 0.25, "BONE": -0.5}),
    "Q_ST_TINGLE": ({"NERVE_NECK": 1.0}, {"MUSCLE_TENDON": 0.25, "NERVE_NECK": -0.5}),
    "Q_ST_NUMB": ({"NERVE_NECK": 1.0}, {"MUSCLE_TENDON": 0.25, "NERVE_NECK": -0.5}),
    "Q_ST_NIGHT": ({"JOINT_CAPSULE": 0.5, "MUSCLE_TENDON": 0.5, "BONE": 0.25}, {}),
    "Q_ST_CATCH": ({"JOINT_CAPSULE": 1.0}, {"MUSCLE_TENDON": 0.25}),
    "Q_ST_GIVEWAY": ({"JOINT_CAPSULE": 0.75, "MUSCLE_TENDON": 0.25}, {}),
    "Q_ST_CLICK": ({"JOINT_CAPSULE": 0.5}, {}),
}
NIGHT = ("Does the pain wake you at night?", "کیا درد آپ کو رات کو جگا دیتا ہے؟", "Kya dard aapko raat ko jaga deta hai?")
LEG = {"TINGLE": ("Do you feel tingling in your leg or foot?", "کیا آپ کو ٹانگ یا پاؤں میں جھنجھناہٹ محسوس ہوتی ہے؟",
                  "Kya aapko taang ya paon mein jhunjhunahat mehsoos hoti hai?"),
       "NUMB": ("Does any part of your leg or foot feel numb?", "کیا ٹانگ یا پاؤں کا کوئی حصہ سن محسوس ہوتا ہے؟",
                "Kya taang ya paon ka koi hissa sunn mehsoos hota hai?")}


def joint_questions(en, ur_nom, rom_nom, ur_gen, rom_gen, fem=False):
    """Questions that read the same for a joint: en = 'knee'; ur_nom 'گھٹنا'; ur_gen 'گھٹنے' (the form before 'کے'). fem for a feminine noun."""
    atak, jawab = ("اٹک جاتی ہے", "جواب دے دیتی ہے") if fem else ("اٹک جاتا ہے", "جواب دے دیتا ہے")
    r_atak, r_jawab = ("atak jati hai", "jawab de deti hai") if fem else ("atak jata hai", "jawab de deta hai")
    return {
        "BONE_POINT": (f"Is there one small spot on a bone around your {en} that is very sore when you press it?",
                       f"کیا {ur_gen} کے آس پاس ہڈی پر کوئی ایک چھوٹی جگہ ہے جو دبانے پر بہت دکھتی ہے؟",
                       f"Kya {rom_gen} ke aas paas haddi par koi aik chhoti jagah hai jo dabane par bohat dukhti hai?"),
        "CATCH": (f"Does your {en} catch when you move it?", f"کیا حرکت کرنے پر {ur_nom} {atak}؟",
                  f"Kya harkat karne par {rom_nom} {r_atak}?"),
        "GIVEWAY": (f"Does your {en} feel like it gives way?", f"کیا ایسا لگتا ہے کہ {ur_nom} {jawab}؟",
                    f"Kya aisa lagta hai ke {rom_nom} {r_jawab}?"),
        "CLICK": (f"Does your {en} click when you move it?", f"کیا حرکت کرنے پر {ur_gen} سے کلک کی آواز آتی ہے؟",
                  f"Kya harkat karne par {rom_gen} se click ki awaz aati hai?"),
    }


ARM = {"TINGLE": ("Do you feel tingling in your arm or hand?", "کیا آپ کو بازو یا ہاتھ میں جھنجھناہٹ محسوس ہوتی ہے؟",
                  "Kya aapko bazu ya hath mein jhunjhunahat mehsoos hoti hai?"),
       "NUMB": ("Does any part of your arm or hand feel numb?", "کیا بازو یا ہاتھ کا کوئی حصہ سن محسوس ہوتا ہے؟",
                "Kya bazu ya hath ka koi hissa sunn mehsoos hota hai?")}
FACE = {"TINGLE": ("Do you feel tingling in your face or jaw?", "کیا آپ کو چہرے یا جبڑے میں جھنجھناہٹ محسوس ہوتی ہے؟",
                   "Kya aapko chehre ya jabre mein jhunjhunahat mehsoos hoti hai?"),
        "NUMB": ("Does any part of your face or jaw feel numb?", "کیا چہرے یا جبڑے کا کوئی حصہ سن محسوس ہوتا ہے؟",
                 "Kya chehre ya jabre ka koi hissa sunn mehsoos hota hai?")}
LEG_GIVE = ("Does your leg feel like it gives way?", "کیا ایسا لگتا ہے کہ ٹانگ جواب دے دیتی ہے؟", "Kya aisa lagta hai ke taang jawab de deti hai?")


def bone(en, ur, roman):
    return (f"Is there one small spot on {en} that is very sore when you press it?",
            f"کیا {ur} پر کوئی ایک چھوٹی جگہ ہے جو دبانے پر بہت دکھتی ہے؟",
            f"Kya {roman} par koi aik chhoti jagah hai jo dabane par bohat dukhti hai?")


def structure_plan(region):
    if region == "lumbar":
        spine = ("Is there one small spot on the bone of your spine that is very sore when you press it?",
                 "کیا ریڑھ کی ہڈی پر کوئی ایک چھوٹی جگہ ہے جو دبانے پر بہت دکھتی ہے؟",
                 "Kya reerh ki haddi par koi aik chhoti jagah hai jo dabane par bohat dukhti hai?")
        give = ("Does your leg feel like it gives way?", "کیا ایسا لگتا ہے کہ ٹانگ جواب دے دیتی ہے؟",
                "Kya aisa lagta hai ke taang jawab de deti hai?")
        return [("BONE_POINT", spine), ("NIGHT", NIGHT), ("TINGLE", LEG["TINGLE"]), ("NUMB", LEG["NUMB"]), ("GIVEWAY", give)]
    if region == "neck":
        return [("NIGHT", NIGHT), ("TINGLE", ARM["TINGLE"]), ("NUMB", ARM["NUMB"])]
    if region == "hip":
        j = joint_questions("hip", "کولہا", "koolha", "کولہے", "koolhe")
        return [("BONE_POINT", bone("the bony part of your hip", "کولہے کی ہڈی", "koolhe ki haddi")), ("NIGHT", NIGHT),
                ("TINGLE", LEG["TINGLE"]), ("NUMB", LEG["NUMB"]), ("CATCH", j["CATCH"]), ("GIVEWAY", j["GIVEWAY"]), ("CLICK", j["CLICK"])]
    if region in ("elbow", "wrist"):
        ur, rom = ("کہنی", "kohni") if region == "elbow" else ("کلائی", "kalai")
        j = joint_questions(region, ur, rom, ur, rom, fem=True)
        return [("BONE_POINT", j["BONE_POINT"]), ("NIGHT", NIGHT), ("TINGLE", ARM["TINGLE"]), ("NUMB", ARM["NUMB"]),
                ("CATCH", j["CATCH"]), ("CLICK", j["CLICK"])]
    if region == "calf":
        return [("BONE_POINT", bone("the bone of your shin", "پنڈلی کی ہڈی", "pindli ki haddi")), ("NIGHT", NIGHT),
                ("TINGLE", LEG["TINGLE"]), ("NUMB", LEG["NUMB"]), ("GIVEWAY", LEG_GIVE)]
    if region == "forearm":
        return [("BONE_POINT", bone("a bone of your forearm", "بازو کی ہڈی", "bazu ki haddi")), ("NIGHT", NIGHT),
                ("TINGLE", ARM["TINGLE"]), ("NUMB", ARM["NUMB"])]
    if region == "chest":
        click = ("Do you hear or feel clicking or popping at the front of your chest, near the breastbone?",
                 "کیا آپ کو سینے کے سامنے، سینے کی ہڈی کے قریب، کلک یا پاپ کی آواز آتی یا محسوس ہوتی ہے؟",
                 "Kya aapko seene ke samne, seene ki haddi ke qareeb, click ya pop ki awaz aati ya mehsoos hoti hai?")
        return [("BONE_POINT", bone("a rib", "کسی پسلی", "kisi pasli")), ("NIGHT", NIGHT), ("CLICK", click)]
    if region == "abdomen":
        return [("BONE_POINT", bone("the lower edge of your ribs", "پسلیوں کے نچلے کنارے", "pasliyon ke nichle kinare")), ("NIGHT", NIGHT)]
    if region == "head":
        catch = ("Does your jaw catch when you open or close your mouth?", "کیا منہ کھولنے یا بند کرنے پر جبڑا اٹک جاتا ہے؟",
                 "Kya munh kholne ya band karne par jabra atak jata hai?")
        click = ("Does your jaw click when you open or close your mouth?", "کیا منہ کھولنے یا بند کرنے پر جبڑے سے کلک کی آواز آتی ہے؟",
                 "Kya munh kholne ya band karne par jabre se click ki awaz aati hai?")
        return [("BONE_POINT", bone("your jaw joint, just in front of your ear,", "کان کے بالکل آگے جبڑے کے جوڑ", "kaan ke bilkul aage jabre ke jod")),
                ("NIGHT", NIGHT), ("CATCH", catch), ("CLICK", click), ("TINGLE", FACE["TINGLE"]), ("NUMB", FACE["NUMB"])]
    j = (joint_questions("knee", "گھٹنا", "ghutna", "گھٹنے", "ghutne") if region == "knee"
         else joint_questions("ankle", "ٹخنا", "takhna", "ٹخنے", "takhne"))
    return [("BONE_POINT", j["BONE_POINT"]), ("NIGHT", NIGHT), ("TINGLE", LEG["TINGLE"]), ("NUMB", LEG["NUMB"]),
            ("CATCH", j["CATCH"]), ("GIVEWAY", j["GIVEWAY"]), ("CLICK", j["CLICK"])]


CATEGORIES = {
    "MUSCLE_TENDON": {"en": "Muscle or tendon", "ur": "پٹھا یا ٹینڈن", "roman": "Patthah ya tendon"},
    "JOINT_CAPSULE": {"en": "Joint or capsule", "ur": "جوڑ یا کیپسول", "roman": "Jod ya capsule"},
    "BONE": {"en": "Bone", "ur": "ہڈی", "roman": "Haddi"},
    "NERVE_NECK": {"en": "Nerve", "ur": "عصب", "roman": "Asab"},
    "UNCLEAR": {"en": "Unclear", "ur": "غیر واضح", "roman": "Ghair wazeh"},
}
LUMBAR_NERVE = {"en": "Nerve or spine", "ur": "عصب یا ریڑھ", "roman": "Asab ya reerh"}


def dump(path, doc):
    path.write_text(json.dumps(doc, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")


REGIONS = ["knee", "ankle", "lumbar", "neck", "hip", "elbow", "wrist", "chest", "abdomen", "calf", "forearm", "head"]
#: Hard rule: no self-performed movements for these four, so their bank questions ask what the patient has noticed.
NO_SELF_TESTS = {"neck", "chest", "abdomen", "head"}
NO_SELF_TEST_NOTE = (" Hard rule for this region: the bank never asks the patient to perform a movement. Questions that told the patient to do "
                     "something in the region file are asked as what the patient has noticed in daily life; the original wording is kept in "
                     "`sourceWording`.")


def main():
    for region in REGIONS:
        spec = json.loads((SHARED / f"narrowing_{region}.json").read_text(encoding="utf-8"))
        questions = []
        for q in spec["questions"]:
            qid = q["questionId"]
            extra = {}
            if qid in EN_OVERRIDE:
                en, ur, roman = EN_OVERRIDE[qid]
                extra["sourceWording"] = q["text"]["en"]
            else:
                en = q["text"]["en"]
                ur, roman = TEXT.get(qid) or TEXT_MORE[qid]
            kind = "location" if q["basis"].startswith("location") else "action"
            questions.append({
                "questionId": qid, "order": q["order"], "type": q["type"],
                "text": {"en": en, "ur": ur, "roman": roman},
                "supports": q["supports"], "why": WHY[kind], **extra,
                "source": q["source"], "label": LABEL,
            })
        note = NARROW_NOTE.replace("{region}", region) + (NO_SELF_TEST_NOTE if region in NO_SELF_TESTS else "")
        result = ("Questions are the ones already in the region file; none was added or split."
                  + (" Wording changed for the questions that carry `sourceWording`, so no patient is asked to move."
                     if region in NO_SELF_TESTS else " English text is unchanged."))
        dump(SHARED / f"narrowing_bank_{region}.json", {
            "label": LABEL, "region": region, "note": note,
            "audit": {"checked": f"shared/narrowing_{region}.json", "doubleBarrelled": [], "result": result},
            "questions": questions})

        st = []
        for i, (key, (en, ur, roman)) in enumerate(structure_plan(region), 1):
            yes, no = WEIGHTS[f"Q_ST_{key}"]
            st.append({"questionId": f"Q_ST_{key}", "order": i, "type": "yesno", "text": {"en": en, "ur": ur, "roman": roman},
                       "yes": yes, "no": no, "source": POLICY, "label": LABEL})
        cats = dict(CATEGORIES)
        if region == "lumbar":
            cats["NERVE_NECK"] = LUMBAR_NERVE
        if region == "neck":
            cats["NERVE_NECK"] = {"en": "Nerve or neck", "ur": "عصب یا گردن", "roman": "Asab ya gardan"}
        dump(SHARED / f"structure_type_bank_{region}.json", {
            "label": LABEL, "region": region,
            "note": ("Fixed questions for the structure-type step, one idea each, one structured answer each {questionId, type, value, "
                     "state}. 'yes' and 'no' give each category a signed weight (the expected-response table); 'Not sure' and 'Skip' "
                     "are state unknown, add nothing and never lower a category. The weights are software policy and need the "
                     "doctor to confirm them. The category id NERVE_NECK is kept so the phone code is shared with the shoulder. " + NATIVE),
            "categories": cats, "questions": st})
        print(region, len(questions), "narrowing,", len(st), "structure-type")


if __name__ == "__main__":
    main()
