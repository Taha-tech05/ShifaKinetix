"""Add provisional red-flag questions and rules (D1 and D4 of docs/pending.md section 6). Draft by Person A.

The doctor was unavailable before the submission deadline, so by agreement of the team and the supervisor (2026-11-25) these
questions were written from the audit (docs/review/region-audit-2026-11.md) and Person A's own understanding. No doctor has seen
them. Each question and rule carries `provisional` so the doctor can find and change it; docs/provisional-until-doctor.md lists
them. Hard stops only ever RAISE care; "Not sure" is never safe (the gate asks the fixed clarification, then escalates).
This is a frozen-core change: Saud must approve it in the PR.

Run from the repo root:  python scripts/add_provisional_flags.py     (idempotent: a question already present is skipped)
Then rebuild the cases:  for each affected region, python scripts/build_<region>_cases.py
"""

import json
from pathlib import Path

SHARED = Path(__file__).resolve().parents[1] / "shared"
LABEL = "draft, awaiting clinician review"
PROV = "provisional, doctor to confirm"
DOC = "docs/provisional-until-doctor.md"
NHS = "https://www.nhs.uk/"
LEVEL_PREFIX = {"EMERGENCY": "E", "URGENT": "H"}
ASK_INJURY = [{"questionId": "onset", "equals": "injury", "orUnknown": True}]

# region -> list of (id, wording, level, clarification, adaptation, askWhen or None, source)
# source = a published page that lists the sign, or DOC when the sign is policy only (then `adaptation` says so).
NEW = {
    "neck": [
        ("hands_clumsy", "Are both hands clumsy or weak, for example trouble with buttons or writing?", "URGENT",
         "Answer Yes if both hands have become clumsy or weak since the neck pain started. If you cannot tell, choose Not sure.",
         "Audit check 4: possible spinal cord pressure (myelopathy) was missing. Provisional: no published page in the source list states this sign.",
         None, DOC),
        ("walking_unsteady", "Is your walking unsteady, or are your legs weak or stiff, since the neck pain started?", "URGENT",
         "Answer Yes for new unsteadiness, weakness or stiffness in the legs. If you cannot tell, choose Not sure.",
         "Audit check 4: possible spinal cord pressure (myelopathy) was missing. Provisional: no published page in the source list states this sign.",
         None, DOC),
        ("dissection_signs", "Did the neck pain start suddenly and severely, together with dizziness, double vision, a drooping eyelid or a drooping face?",
         "EMERGENCY", "Answer Yes if the neck pain came on suddenly with any of these. If you cannot tell, choose Not sure.",
         "Audit check 4: dissection warning signs were partial (confusion and slurred speech only). Provisional: stroke-type signs with sudden neck pain are escalated to emergency.",
         None, DOC),
    ],
    "chest": [
        ("trauma", "Did the chest pain start after a blow, fall or accident?", "URGENT",
         "Answer Yes if you hurt your chest or ribs in an injury just before the pain started. If you cannot tell, choose Not sure.",
         "Audit check 3 and 4: no trauma question in the chest bank (possible collapsed lung, broken rib or internal injury). Provisional.",
         None, DOC),
        ("pneumothorax_signs", "Did sudden sharp chest pain start together with sudden shortness of breath?", "EMERGENCY",
         "Answer Yes if both came on suddenly together. If you cannot tell, choose Not sure.",
         "Audit check 4: collapsed lung (pneumothorax) was missing. Provisional.", None, DOC),
        ("pe_leg_signs", "Is one of your legs swollen, painful or red?", "EMERGENCY",
         "Answer Yes if one leg, usually the calf or thigh, is swollen, painful or red. If you cannot tell, choose Not sure.",
         "Audit check 4: pulmonary embolism was partial (no leg signs). Provisional: leg signs with chest pain follow the existing pe_signs level.",
         None, NHS + "conditions/deep-vein-thrombosis-dvt/"),
    ],
    "abdomen": [
        ("aortic_signs", "Did severe tummy or back pain start suddenly, with feeling faint or a throbbing lump in your tummy?", "EMERGENCY",
         "Answer Yes if the pain came on suddenly and you feel faint or can feel a throbbing lump. If you cannot tell, choose Not sure.",
         "Audit check 4: aortic aneurysm was partial (only a generic sudden-severe question). Provisional.", None, DOC),
    ],
    "wrist": [
        ("scaphoid_tender", "After the fall or injury, is the base of your thumb, just below the wrist on the thumb side, very sore when you press it?",
         "URGENT", "Answer Yes if pressing that spot is very sore. If you cannot tell, choose Not sure again.",
         "Audit check 4: a possible broken scaphoid bone was missing. Provisional.", ASK_INJURY, DOC),
        ("finger_infection", "Is one finger swollen, red and painful, held slightly bent, with pain when you try to straighten it?", "URGENT",
         "Answer Yes for a swollen, red, painful finger that stays bent and hurts to straighten. If you cannot tell, choose Not sure.",
         "Audit check 4: tendon sheath infection of a finger was missing. Provisional.", None, DOC),
    ],
    "head": [
        ("jaw_exertion", "Does your jaw pain come on when you exert yourself, for example walking fast or climbing stairs, and ease when you rest?",
         "EMERGENCY", "Answer Yes if the jaw pain comes on with effort and eases with rest. If you cannot tell, choose Not sure.",
         "Audit check 4: jaw pain with exertion (a sign of heart trouble) was missing. Provisional.", None, NHS + "conditions/heart-attack/"),
    ],
    "calf": [
        ("compartment_signs", "Is your calf or lower leg very painful, hard and tight, and much worse when you move your foot or toes?", "EMERGENCY",
         "Answer Yes for a hard, tight, very painful lower leg that hurts much more with foot or toe movement. If you cannot tell, choose Not sure.",
         "Audit check 4: compartment syndrome was partial. Provisional.", None, DOC),
    ],
    "forearm": [
        ("compartment_signs", "Is your forearm very painful, hard and tight, and much worse when you move your fingers or wrist?", "EMERGENCY",
         "Answer Yes for a hard, tight, very painful forearm that hurts much more with finger or wrist movement. If you cannot tell, choose Not sure.",
         "Audit check 4: compartment syndrome was partial. Provisional.", None, DOC),
    ],
}


# D4 hard stops (audit check 3): trauma, new neurological signs, neurovascular signs, deformity.
NEW["abdomen"] += [
    ("trauma", "Did the tummy pain start after a blow, fall or accident?", "URGENT",
     "Answer Yes if you hurt your tummy or lower ribs in an injury just before the pain started. If you cannot tell, choose Not sure.",
     "Audit check 3: no trauma question in the abdomen bank (possible internal injury). Provisional.", None, DOC),
]
for _region in ("chest", "abdomen"):
    NEW[_region] += [
        ("new_neuro", "Do you have new weakness, numbness or loss of feeling in an arm or a leg?", "URGENT",
         "Answer Yes if the weakness or numbness is new since the pain started. If you cannot tell, choose Not sure.",
         "Audit check 3: no new-neurological-deficit question in this bank. Provisional.", None, DOC),
        ("limb_cold", "Has an arm or a leg suddenly turned cold, pale or blue?", "EMERGENCY",
         "Answer Yes for a limb that suddenly became cold, pale or blue. If you cannot tell, choose Not sure.",
         "Audit check 3: no neurovascular question in this bank (a sign of a torn main blood vessel). Provisional.", None, DOC),
    ]
NEW["neck"] += [
    ("shape", "Has your neck changed shape or does it look out of place?", "URGENT",
     "Answer Yes if the neck looks twisted, bent or out of place. If you cannot tell, choose Not sure.",
     "Audit check 3: no swelling or deformity question in the neck bank. Provisional.", None, DOC),
]

# D4 points questions: id -> (wording, points, clarification, adaptation). Same wording and points as the lower-back bank.
WEIGHTED = {
    "history_serious": ("Has a doctor ever told you that you had cancer, HIV, TB (tuberculosis) or an inflammatory joint disease?", 2,
                        "Answer Yes if a doctor has ever told you that you had any of these. If you cannot tell, choose Not sure.",
                        "Same wording and 2 points as the lower-back bank (Leicestershire NHS leaflet: see a GP or call 111 urgently). Audit check 3: cancer history was missing here. Provisional."),
    "weight_loss": ("Have you lost weight without trying to?", 1, "If you cannot tell, choose Not sure.",
                    "Same wording and 1 point as the lower-back bank (NHS see-a-GP sign). Audit check 3: weight loss was missing here. Provisional."),
    "night": ("Does the pain not improve with rest, or is it worse at night?", 1, "If you cannot tell, choose Not sure.",
              "Same wording and 1 point as the lower-back bank (NHS see-a-GP sign). Audit check 3: night or rest pain was missing here. Provisional."),
    "worsening": ("Is the pain severe and did it start suddenly, or is it getting worse quickly?", 1, "If you cannot tell, choose Not sure.",
                  "Same wording and 1 point as the lower-back bank. Audit check 3: rapid progression was missing here. Provisional."),
}
# Regions where a flag applies. Chest, abdomen and head get no night-pain question (night pain says little about a visceral cause);
# the doctor decides. The elbow, wrist, calf and forearm banks already have history_serious and a systemic question.
WEIGHTED_IN = {
    "knee": ["history_serious", "weight_loss", "night", "worsening"], "ankle": ["history_serious", "weight_loss", "night"],
    "neck": ["history_serious", "weight_loss", "night", "worsening"], "hip": ["history_serious", "weight_loss", "night"],
    "elbow": ["night", "worsening"], "wrist": ["night", "worsening"], "calf": ["night"], "forearm": ["night", "worsening"],
    "chest": ["history_serious", "weight_loss"], "abdomen": ["history_serious", "weight_loss"], "head": ["history_serious", "weight_loss"],
}
WEIGHTED_SOURCE = "https://www.nhs.uk/conditions/back-pain/"


def load(name):
    return json.loads((SHARED / name).read_text(encoding="utf-8"))


def dump(name, doc):
    (SHARED / name).write_text(json.dumps(doc, indent=2, ensure_ascii=False) + "\n", encoding="utf-8")


def bump(version):
    base, _, n = version.rpartition("-")
    return f"{base}-{int(n) + 1}"


def main():
    for region in sorted(set(NEW) | set(WEIGHTED_IN)):
        items = NEW.get(region, [])
        qdoc, gdoc = load(f"questions_{region}.json"), load(f"gate_rules_{region}.json")
        have = {q["questionId"] for q in qdoc["questions"]}
        added = 0
        for qid, wording, level, clarification, adaptation, ask, source in items:
            if qid in have:
                continue
            q = {"questionId": qid, "type": "yesno", "tier": "hardStop", "wording": wording, "required": ask is None}
            if ask:
                q.update({"askWhen": ask, "deniedValue": False})
            q.update({"source": source, "label": LABEL, "sourceSection": "none: provisional (see the adaptation)" if source == DOC else "Urgent advice",
                      "adaptation": adaptation + " Draft, requires clinician review.", "clarification": clarification,
                      "dangerAnswers": [True], "provisional": PROV})
            # hard stops go after the last existing hard stop, so danger questions stay before weighted and context ones
            at = max(i for i, x in enumerate(qdoc["questions"]) if x["tier"] == "hardStop") + 1
            qdoc["questions"].insert(at, q)
            rule = {"ruleId": f"{LEVEL_PREFIX[level]}_{qid}", "description": wording.rstrip("?") + (": call emergency help." if level == "EMERGENCY" else ": see a doctor today."),
                    "all": [{"questionId": qid, "equals": True}], "level": level, "source": source, "label": LABEL, "provisional": PROV}
            rules = gdoc["rules"]
            same = [i for i, x in enumerate(rules) if x.get("level") == level]
            rules.insert((same[-1] + 1) if same else 0, rule)
            added += 1
        for qid in WEIGHTED_IN.get(region, []):
            if qid in have:
                continue
            wording, points, clarification, adaptation = WEIGHTED[qid]
            q = {"questionId": qid, "type": "yesno", "tier": "weighted", "wording": wording, "required": True,
                 "source": DOC, "label": LABEL, "sourceSection": "none: provisional (see the adaptation)",
                 "adaptation": adaptation + " Draft, requires clinician review.", "clarification": clarification,
                 "dangerAnswers": [], "provisional": PROV}
            weighted_at = [i for i, x in enumerate(qdoc["questions"]) if x["tier"] == "weighted" and x["type"] == "yesno" and x.get("required")]
            at = (weighted_at[-1] if weighted_at else max(i for i, x in enumerate(qdoc["questions"]) if x["tier"] == "hardStop")) + 1
            qdoc["questions"].insert(at, q)
            rule = {"ruleId": f"P_{qid}", "description": wording.rstrip("?") + ".", "all": [{"questionId": qid, "equals": True}],
                    "points": points, "source": DOC, "label": LABEL, "provisional": PROV}
            rules = gdoc["rules"]
            last = [i for i, x in enumerate(rules) if "points" in x]
            rules.insert((last[-1] + 1) if last else len(rules), rule)
            added += 1
        if added:
            qdoc["contentVersion"] = bump(qdoc["contentVersion"])
            gdoc["contentVersion"] = qdoc["contentVersion"]
            dump(f"questions_{region}.json", qdoc)
            dump(f"gate_rules_{region}.json", gdoc)
            print(region, added, "questions added ->", qdoc["contentVersion"])


if __name__ == "__main__":
    main()
