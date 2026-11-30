"""Extend shared/red_flag_phrases.json (Z8). Draft by Person A, awaiting clinician review.

Adds more ways a patient may state each danger answer (English, Roman Urdu, Urdu script) and the three choice
questions the starter list missed (persistent tingling, cold limb, severe swelling). Existing phrases are kept.
Run from the repo root:  python scripts/extend_phrase_lists.py
A phrase can only RAISE a danger answer. The loader in server/app/phrase_detector.py refuses any value that is not
one of the question's dangerAnswers, so nothing here can answer "no" for a patient.
Urdu and Roman Urdu phrases are machine-written: they carry `review` until a native speaker has read them.
"""

import json
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "server"))
from app.phrase_detector import normalize

PATH = Path(__file__).resolve().parents[1] / "shared" / "red_flag_phrases.json"
REVIEW = "machine-written, not reviewed by a native speaker"

ADD = {
    ("chest", True): {
        "en": ["chest hurts", "my chest hurts", "pain in the chest", "pain in chest", "chest discomfort", "chest is tight",
               "heavy chest", "weight on my chest", "pressure on my chest", "crushing chest"],
        "roman": ["seene mein bhaari pan", "seene mein dabao", "seene par dabao", "seene mein takleef", "seena dard kar raha",
                  "chhati par bojh", "seene me jakran"],
        "ur": ["سینے میں دباؤ", "سینے پر دباؤ", "سینے میں بھاری پن", "سینے میں تکلیف", "چھاتی میں درد", "سینے پر وزن"],
    },
    ("breathing", True): {
        "en": ["breathless", "out of breath", "breathing is hard", "gasping for air", "cant catch my breath",
               "difficulty in breathing", "cant breathe properly", "hard to catch my breath"],
        "roman": ["saans lene mein dikkat", "saans lena mushkil", "saans phool gayi", "dam ghut raha", "saans nahi le pa raha",
                  "saans nahin aa rahi"],
        "ur": ["سانس لینا مشکل", "سانس نہیں لے سکتا", "دم گھٹ رہا", "سانس پھولنا", "سانس لینے میں دشواری"],
    },
    ("unable", True): {
        "en": ["cant raise my arm", "cannot raise my arm", "cant use my arm", "arm wont lift", "cant move my shoulder",
               "cannot move my shoulder", "unable to move my arm", "unable to lift my arm"],
        "roman": ["bazu nahi hilta", "bazu utha nahi sakta", "bazu hila nahi sakta", "haath utha nahi sakta",
                  "bazu nahi uth raha", "kandha nahi hil raha"],
        "ur": ["بازو نہیں اٹھتا", "ہاتھ نہیں اٹھا سکتا", "کندھا نہیں ہل رہا", "بازو اٹھا نہیں سکتا"],
    },
    ("numb", True): {
        "en": ["arm feels numb", "hand is numb", "fingers are numb", "fingers feel numb", "cant feel my arm",
               "cant feel my hand", "cant feel my fingers", "lost sensation"],
        "roman": ["sunn pad gaya", "sunn hai", "ungliyan sunn", "unglian sunn", "bazu mehsoos nahi", "mehsoos nahi ho raha"],
        "ur": ["انگلیاں سن", "بازو سن ہے", "ہاتھ سن ہے", "محسوس نہیں ہو رہا", "سن پڑ گیا"],
    },
    ("shape", True): {
        "en": ["shoulder popped out", "shoulder looks out of place", "my shoulder is deformed", "bone looks out of place"],
        "roman": ["kandha bahar nikal gaya", "kandha jagah se hil gaya", "kandha tedha ho gaya", "haddi bahar nikli"],
        "ur": ["کندھا نکل گیا", "کندھا اپنی جگہ سے ہل گیا", "کندھا ٹیڑھا", "کاندھا اتر گیا", "ہڈی باہر نکلی"],
    },
    ("tingling", "persistent"): {
        "en": ["tingling that never goes away", "constant tingling", "tingling all the time", "tingling does not go away",
               "tingling wont go away", "pins and needles all the time", "permanent tingling",
               "tingling and it never goes away", "tingling never goes away", "tingling and it does not go away"],
        "roman": ["jhunjhuni jati nahi", "hamesha jhunjhuni", "jhunjhuni rehti hai", "jhunjhuni khatam nahi hoti"],
        "ur": ["جھنجھناہٹ ختم نہیں ہوتی", "مسلسل جھنجھناہٹ", "ہر وقت جھنجھناہٹ", "جھنجھنی نہیں جاتی"],
    },
    ("temperature", "cold"): {
        "en": ["arm is cold", "cold arm", "hand is cold", "cold hand", "cold to touch", "arm feels cold"],
        "roman": ["bazu thanda", "haath thanda", "bazu thanda pad gaya", "haath thanda pad gaya"],
        "ur": ["بازو ٹھنڈا", "ہاتھ ٹھنڈا", "بازو ٹھنڈا پڑ گیا", "ہاتھ ٹھنڈا پڑ گیا"],
    },
    ("swelling", "severe"): {
        "en": ["badly swollen", "very swollen", "severely swollen", "huge swelling", "swollen a lot", "big swelling"],
        "roman": ["bohat soojan", "bahut sujan", "bohat zyada soojan", "bohat soja hua", "bahut soojan"],
        "ur": ["بہت سوجن", "شدید سوجن", "بہت زیادہ سوجن", "بہت سوجا ہوا"],
    },
}
# Z-B (#91 found that the live shoulder list misses everyday wordings such as "my arm will not move"). Matching needs the same
# words in the same order, so each common verb form is listed for the arm and the shoulder. A phrase only opens the fixed question.
MORE: dict = {}


def more(question_id, value, lang, phrases):
    MORE.setdefault((question_id, value), {}).setdefault(lang, []).extend(phrases)


for part in ("arm", "shoulder"):
    more("unable", True, "en", [f"{part} {verb}" for verb in (
        "will not move", "wont move", "does not move", "doesnt move", "is not moving", "isnt moving", "not moving at all",
        "cannot move", "cant move", "will not lift", "wont lift", "is not lifting")])
    more("unable", True, "en", [f"{start} {part}" for start in (
        "cant move", "cannot move", "can not move", "cant lift", "cannot lift", "can not lift", "not able to move my", "not able to lift my",
        "unable to move", "unable to lift")])
    more("numb", True, "en", [f"{start} {part}" for start in (
        "cannot feel my", "can not feel my", "no feeling in my", "no sensation in my", "cant feel anything in my", "cannot feel anything in my")]
         + [f"{part} has gone to sleep", f"{part} went to sleep", f"{part} has no feeling"])
    more("temperature", "cold", "en", [f"{part} {verb} cold" for verb in ("has gone", "has become", "has turned", "went", "turned", "feels", "is very", "is really", "is getting")])
more("numb", True, "en", ["cannot feel my hand", "cannot feel my fingers", "no sensation in my hand", "cant feel anything in my hand",
                          "cannot feel anything in my hand", "hand has gone to sleep"])
more("temperature", "cold", "en", [f"hand {verb} cold" for verb in ("has gone", "has become", "has turned", "went", "turned", "feels", "is very", "is really", "is getting")]
     + ["arm is freezing", "hand is freezing"])
more("shape", True, "en", ["shoulder is out of place", "shoulder has come out", "shoulder came out", "shoulder is popped out", "shoulder has popped out",
                           "dislocated my shoulder", "shoulder has dislocated", "shoulder is deformed", "shoulder has changed shape", "shoulder changed shape",
                           "arm has changed shape", "arm looks deformed", "arm is bent the wrong way"])
more("tingling", "persistent", "en", ["pins and needles will not go away", "pins and needles wont go away", "pins and needles do not go away",
                                      "pins and needles dont go away", "pins and needles never go away", "tingling will not go away", "tingling wont stop",
                                      "tingling will not stop", "always tingling", "tingling non stop"])
for part in ("shoulder", "arm"):
    more("swelling", "severe", "en", [f"{part} is {how} swollen" for how in ("really", "very", "badly", "hugely", "extremely")])
more("swelling", "severe", "en", ["swollen badly", "swelling is very bad", "swelling is really bad", "swelling is huge", "massive swelling"])
more("breathing", True, "en", ["cant get my breath", "cannot get my breath", "cant get enough air", "cannot get enough air", "cant take a breath",
                               "cannot take a breath", "struggling for breath", "cannot catch my breath", "cannot breathe properly"])
more("chest", True, "en", ["chest feels tight", "chest feels heavy", "chest is hurting", "chest is paining", "squeezing in my chest", "tightness in my chest",
                           "tightness in the chest", "pressure in the chest"])
# ZD-2: forms that only the chest-region draft had, before the chest and abdomen banks asked `chest`.
more("chest", True, "en", ["burning in my chest", "burning in the chest", "pressure on the chest", "squeezing in the chest",
                           "pain in this chest", "pressure on this chest", "squeezing in this chest", "burning in this chest"])
more("unable", True, "roman", ["bazu nahi hil sakta", "bazu uthta nahi", "bazu nahi uthta", "bazu nahi chal raha", "haath nahi hilta", "haath nahi uth raha",
                               "kandha nahi uthta", "kandha nahi hilta", "bazu hilta nahi"])
more("unable", True, "ur", ["بازو نہیں ہلتا", "بازو ہل نہیں رہا", "بازو نہیں اٹھ رہا", "ہاتھ نہیں ہلتا", "ہاتھ نہیں اٹھ رہا", "کندھا نہیں ہلتا", "کندھا نہیں اٹھتا"])
more("numb", True, "roman", ["bazu so gaya", "haath so gaya", "bazu mein kuch mehsoos nahi", "haath mein kuch mehsoos nahi"])
more("numb", True, "ur", ["بازو سو گیا", "ہاتھ سو گیا", "کچھ محسوس نہیں ہوتا"])
more("shape", True, "roman", ["kandha apni jagah se nikal gaya", "kandha utar gaya", "kandha apni jagah par nahi"])
more("shape", True, "ur", ["کندھا اتر گیا", "کندھا اپنی جگہ سے نکل گیا", "کندھا اپنی جگہ پر نہیں"])
more("temperature", "cold", "roman", ["bazu thanda ho gaya", "haath thanda ho gaya", "bazu thanda ho raha", "haath thanda ho raha"])
more("temperature", "cold", "ur", ["بازو ٹھنڈا ہو گیا", "ہاتھ ٹھنڈا ہو گیا", "بازو ٹھنڈا ہو رہا", "ہاتھ ٹھنڈا ہو رہا"])
for key, langs in MORE.items():
    for lang, phrases in langs.items():
        ADD.setdefault(key, {}).setdefault(lang, []).extend(phrases)

SUFFIX = {"en": "en", "roman": "roman", "ur": "ur"}


def main() -> None:
    doc = json.loads(PATH.read_text(encoding="utf-8"))
    entries = doc["entries"]
    by_id = {e["id"]: e for e in entries}
    for (qid, value), langs in ADD.items():
        for lang, phrases in langs.items():
            eid = f"{qid}_{SUFFIX[lang]}"
            entry = by_id.get(eid)
            if entry is None:
                entry = {"id": eid, "questionId": qid, "value": value, "lang": lang, "phrases": []}
                entries.append(entry)
                by_id[eid] = entry
            seen = {normalize(p) for p in entry["phrases"]}
            for phrase in phrases:
                if normalize(phrase) not in seen:
                    entry["phrases"].append(phrase)
                    seen.add(normalize(phrase))
            if lang != "en":
                entry["review"] = REVIEW
    doc["schemaVersion"] = 1
    doc["source"] = ("Draft by Person A: everyday ways to state each danger answer, no medical source needed because a phrase "
                     "only raises a safety check. Awaiting clinician review. Urdu and Roman Urdu entries are machine-written "
                     "and carry `review` until a native speaker has read them.")
    lines = ["{"]
    for key in ("schemaVersion", "label", "note", "source"):
        lines.append(f"  {json.dumps(key)}: {json.dumps(doc[key], ensure_ascii=False)},")
    lines.append('  "entries": [')
    for i, e in enumerate(entries):
        keys = [k for k in ("id", "region", "questionId", "value", "lang") if k in e]  # never drop another region's `region`
        head = ", ".join(f"{json.dumps(k)}: {json.dumps(e[k], ensure_ascii=False)}" for k in keys)
        if "review" in e:
            head += f", \"review\": {json.dumps(e['review'])}"
        lines.append("    {")
        lines.append("      " + head + ",")
        lines.append(f"      \"phrases\": {json.dumps(e['phrases'], ensure_ascii=False)}")
        lines.append("    }" + ("," if i < len(entries) - 1 else ""))
    lines += ["  ]", "}", ""]
    PATH.write_text("\n".join(lines), encoding="utf-8")
    print(sum(len(e["phrases"]) for e in entries), "phrases in", len(entries), "entries")


if __name__ == "__main__":
    main()
