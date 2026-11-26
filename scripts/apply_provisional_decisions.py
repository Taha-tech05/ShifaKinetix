"""Provisional answers to doctor items D2, D3 and D5 (docs/pending.md section 6). Draft by Person A.

The doctor was unavailable before the submission deadline, so by agreement of the team and the supervisor (2026-11-25) these were
decided from the sources and Person A's own understanding. No doctor has seen them. Each is listed in docs/provisional-until-doctor.md.
This is a frozen-core change (questions and rules): Saud must approve it in the PR.

  D3  Neck `cannot_turn`: the patient is no longer asked to try turning the head. The question now asks what they have already noticed,
      and tells them not to try it. The rule and its level (URGENT) are unchanged.
  D5  Calf: the three items the Leicestershire leaflet puts under "go to A&E straight away" (severe pain after an injury, cannot put any
      weight on the leg, sudden swollen red hot calf) go from URGENT to EMERGENCY. The DVT-signs item stays URGENT (NHS: urgent GP or 111).
  D2  Pain-score cutoffs (8 and 6) and the hip rule "pain 8 or more after an injury": numbers and levels stay, and the rules are marked
      as software policy with no cited source, so the doctor can find them.

Run from the repo root:  python scripts/apply_provisional_decisions.py   (idempotent), then rebuild the neck and calf cases.
"""

import json
from pathlib import Path

SHARED = Path(__file__).resolve().parents[1] / "shared"
PROV = "provisional, doctor to confirm"
POLICY = "software policy, no cited source: the cutoff is a draft choice, doctor to confirm"


def load(name):
    return json.loads((SHARED / name).read_text(encoding="utf-8"))


def dump(name, doc):
    (SHARED / name).write_text(json.dumps(doc, indent=2, ensure_ascii=False) + "\n", encoding="utf-8")


def bump(version):
    base, _, n = version.rpartition("-")
    return f"{base}-{int(n) + 1}"


def d3_neck():
    q, g = load("questions_neck.json"), load("gate_rules_neck.json")
    item = next(x for x in q["questions"] if x["questionId"] == "cannot_turn")
    if "provisionalChange" in item:
        return
    item["wording"] = ("Since the injury, have you been unable to turn your head halfway to look over your shoulder, to the left and to the right, "
                       "because of pain or stiffness? Please do not try it now.")
    item["clarification"] = ("Do not try turning your head to check. Answer from what you noticed since the injury. "
                             "If you cannot tell, choose Not sure again.")
    item["adaptation"] = ("The Canadian C-Spine Rule's last step ('actively rotate neck 45 degrees to the left and right') is an examiner's test. "
                          "Provisional change (D3): the patient reports what they have already noticed and is told not to try it, so the app never asks "
                          "someone with a possible neck injury to move the neck. Asked after any injury, which is more cautious. Not validated as "
                          "self-assessment. Draft, requires clinician review.")
    item["provisionalChange"] = PROV  # not `provisional`: the case builder makes cases only for new provisional questions
    q["contentVersion"] = bump(q["contentVersion"])
    g["contentVersion"] = q["contentVersion"]
    dump("questions_neck.json", q)
    dump("gate_rules_neck.json", g)
    print("neck cannot_turn reworded ->", q["contentVersion"])


def d5_calf():
    q, g = load("questions_calf.json"), load("gate_rules_calf.json")
    texts = {"severe_after_injury": "Severe leg pain after an injury: go to A&E now.",
             "cannot_bear_weight": "Cannot put any weight on the leg: go to A&E now.",
             "sudden_hot_swollen": "Sudden swelling, redness, heat and pain in the calf: go to A&E now."}
    rules = g["rules"]
    changed = False
    for qid, text in texts.items():
        old = next((r for r in rules if r["ruleId"] == f"H_{qid}"), None)
        if old is None:
            continue
        rules.remove(old)
        old.update({"ruleId": f"E_{qid}", "description": text, "level": "EMERGENCY", "provisional": PROV})
        last_e = max(i for i, r in enumerate(rules) if r.get("level") == "EMERGENCY")
        rules.insert(last_e + 1, old)
        changed = True
    if changed:
        q["contentVersion"] = bump(q["contentVersion"])
        g["contentVersion"] = q["contentVersion"]
        dump("questions_calf.json", q)
        dump("gate_rules_calf.json", g)
        print("calf A&E items -> EMERGENCY ->", q["contentVersion"])


def d2_markers():
    for path in sorted(SHARED.glob("gate_rules_*.json")):
        doc = json.loads(path.read_text(encoding="utf-8"))
        touched = False
        for rule in doc["rules"]:
            uses_pain = any(c["questionId"] == "pain_score" for c in rule["all"])
            if uses_pain and "provisional" not in rule:
                rule["provisional"] = POLICY
                touched = True
        if touched:
            dump(path.name, doc)
            print(path.name, "pain-score rules marked as software policy")


if __name__ == "__main__":
    d3_neck()
    d5_calf()
    d2_markers()
