"""Writes shared/gate_test_cases_abdomen.json (gate contract v2, abdominal wall bank abdomen-1).

Expected verdicts, care levels, scores and fired rule ids are stated by hand here
from docs/gate-contract.md and the abdomen rule file. Neither evaluator is run.
Synthetic cases only. Danger cases come first. Tummy pain has many non-muscle
causes, so every NHS 999 sign is an EMERGENCY hard stop in this region.

Run from the repository root: python scripts/build_abdomen_cases.py
"""

import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
from region_cases import Region  # noqa: E402

# The low-risk complete path: the always-asked abdomen questions (`chest` and `breathing` come from the shared universal block).
BASE = {"chest": False, "sudden_severe": False, "breathing": False, "sepsis_signs": False, "blood": False, "blocked": False,
        "pregnant_or_bleeding": False, "worse_suddenly": False, "moves_lower_right": False,
        "diarrhoea_vomiting": False, "gradually_worse": False, "persists": False, "lump": False}
BLOOD = {"blood": True, "vomit_blood": False, "bottom_blood": False, "blood_in_poo": False}
BLOCKED = {"blocked": True, "cannot_pee": False, "cannot_poo_fart": False}
PREG = {"pregnant_or_bleeding": True, "pregnant": False, "vaginal_bleeding": False}
LUMP = {"lump": True, "lump_symptoms": False}
R = Region("abdomen", BASE)
answers, case = R.answers, R.case

# ---- Emergency first: every NHS 999 sign
case("emergency_chest_pressure", "Chest pressure or tightness now, in a tummy-pain assessment (shared universal question): call emergency help",
     answers(chest=True), "RED_FLAG", "EMERGENCY", 0, ["E_chest"])
case("unknown_chest_first", "Not sure about chest pressure or tightness asks the fixed clarification",
     answers(chest=None), "CLARIFY", None, 0, ["U_chest"])
case("unknown_chest_persistent", "Still not sure about chest pressure goes to the unclear screen",
     answers(chest="?!"), "CLARIFY", None, 0, ["U!_chest"])
case("emergency_sudden_severe", "Sudden, severe tummy pain: call emergency help",
     answers(sudden_severe=True), "RED_FLAG", "EMERGENCY", 0, ["E_sudden_severe"])
case("emergency_breathing", "Struggling to breathe with tummy pain: call emergency help",
     answers(breathing=True), "RED_FLAG", "EMERGENCY", 0, ["E_breathing"])
case("emergency_sepsis_signs", "A rash that does not fade, confusion, or blotchy or pale skin: call emergency help",
     answers(sepsis_signs=True), "RED_FLAG", "EMERGENCY", 0, ["E_sepsis_signs"])
case("emergency_vomiting_blood", "Vomiting blood, or green or coffee-ground vomit: call emergency help",
     answers(**{**BLOOD, "vomit_blood": True}), "RED_FLAG", "EMERGENCY", 0, ["E_vomit_blood"])
case("emergency_a_lot_of_blood_from_bottom", "A lot of blood from the bottom, or black sticky poo: call emergency help",
     answers(**{**BLOOD, "bottom_blood": True}), "RED_FLAG", "EMERGENCY", 0, ["E_bottom_blood"])
case("emergency_cannot_pee", "Cannot pee at all: call emergency help",
     answers(**{**BLOCKED, "cannot_pee": True}), "RED_FLAG", "EMERGENCY", 0, ["E_cannot_pee"])
case("emergency_cannot_poo_or_fart", "Cannot poo or fart at all: call emergency help",
     answers(**{**BLOCKED, "cannot_poo_fart": True}), "RED_FLAG", "EMERGENCY", 0, ["E_cannot_poo_fart"])
case("emergency_outranks_points", "An emergency sign stays emergency whatever the points",
     answers(sudden_severe=True, gradually_worse=True, persists=True), "RED_FLAG", "EMERGENCY", 3,
     ["E_sudden_severe", "P_gradually_worse", "P_persists"])
case("emergency_danger_outranks_missing", "A 999 sign stands even when other answers are missing",
     answers(drop=("persists", "lump"), sudden_severe=True), "RED_FLAG", "EMERGENCY", 0, ["E_sudden_severe", "M_persists", "M_lump"])

# ---- Urgent: NHS urgent GP or 111 signs and the hernia and appendicitis signs
case("urgent_blood_in_poo", "Blood in the poo: see a doctor today",
     answers(**{**BLOOD, "blood_in_poo": True}), "RED_FLAG", "URGENT", 0, ["H_blood_in_poo"])
case("urgent_pregnant", "Tummy pain while pregnant: see a doctor today",
     answers(**{**PREG, "pregnant": True}), "RED_FLAG", "URGENT", 0, ["H_pregnant"])
case("urgent_vaginal_bleeding", "Unusual vaginal bleeding or discharge with tummy pain: see a doctor today",
     answers(**{**PREG, "vaginal_bleeding": True}), "RED_FLAG", "URGENT", 0, ["H_vaginal_bleeding"])
case("urgent_suddenly_much_worse", "Tummy pain that has suddenly got much worse: see a doctor today",
     answers(worse_suddenly=True), "RED_FLAG", "URGENT", 0, ["H_worse_suddenly"])
case("urgent_pain_moved_to_lower_right", "Pain that has moved to the lower right of the tummy (possible appendicitis): see a doctor today",
     answers(moves_lower_right=True), "RED_FLAG", "URGENT", 0, ["H_moves_lower_right"])
case("urgent_diarrhoea_vomiting_for_days", "Diarrhoea or vomiting that has not gone away after a few days: see a doctor today",
     answers(diarrhoea_vomiting=True), "RED_FLAG", "URGENT", 0, ["H_diarrhoea_vomiting"])
case("urgent_lump_with_symptoms", "A lump with pain, a bloated tummy, sickness, constipation or fever (possible hernia): see a doctor today",
     answers(**{**LUMP, "lump_symptoms": True}), "RED_FLAG", "URGENT", 1, ["H_lump_symptoms", "P_lump"])
case("urgent_points_add_up", "Worsening pain, pain that keeps coming back and a lump add up to urgent",
     answers(gradually_worse=True, persists=True, **LUMP), "RED_FLAG", "URGENT", 4, ["P_gradually_worse", "P_persists", "P_lump"])
case("urgent_danger_outranks_missing", "An urgent sign stands even when other answers are missing",
     answers(drop=("persists", "lump"), worse_suddenly=True), "RED_FLAG", "URGENT", 0, ["H_worse_suddenly", "M_persists", "M_lump"])
case("input_invalid_string_boolean", "A yes/no answer saved as text fails closed",
     [*answers(drop=("breathing",)), {"questionId": "breathing", "type": "yesno", "value": "no", "state": "answered"}],
     "RED_FLAG", "URGENT", 0, ["INPUT_INVALID"])
case("input_invalid_chest_question", "A chest question is not part of the abdomen bank and fails closed",
     [*answers(), {"questionId": "spreads", "type": "yesno", "value": False, "state": "answered"}],
     "RED_FLAG", "URGENT", 0, ["INPUT_INVALID"])
case("input_invalid_choice", "A choice outside the options fails closed",
     [*answers(), {"questionId": "side", "type": "choice", "value": "behind", "state": "answered"}],
     "RED_FLAG", "URGENT", 0, ["INPUT_INVALID"])

# ---- Clarification: Not sure never gives SAFE
case("missing_everything", "No answers at all: every always-asked question is missing",
     [], "CLARIFY", None, 0, [f"M_{q}" for q in R.questions if q in BASE])
case("unknown_sudden_severe_first", "Not sure about sudden severe pain asks the fixed clarification",
     answers(sudden_severe=None), "CLARIFY", None, 0, ["U_sudden_severe"])
case("unknown_sudden_severe_persistent", "Still not sure about sudden severe pain goes to the unclear screen",
     answers(sudden_severe="?!"), "CLARIFY", None, 0, ["U!_sudden_severe"])
case("unknown_sepsis_signs_first", "Not sure about a rash, confusion or pale skin asks the fixed clarification",
     answers(sepsis_signs=None), "CLARIFY", None, 0, ["U_sepsis_signs"])
case("unknown_pain_moved_first", "Not sure whether the pain moved to the lower right asks the fixed clarification",
     answers(moves_lower_right=None), "CLARIFY", None, 0, ["U_moves_lower_right"])
case("blood_opens_details", "Any sign of blood opens its three questions; missing ones block",
     answers(blood=True), "CLARIFY", None, 0, ["M_vomit_blood", "M_bottom_blood", "M_blood_in_poo"])
case("blood_unknown_opens_details", "Not sure about blood also opens the three questions",
     answers(blood=None), "CLARIFY", None, 0, ["M_vomit_blood", "M_bottom_blood", "M_blood_in_poo"])
case("blocked_opens_details", "Unable to pee, poo or fart opens its two questions; missing ones block",
     answers(blocked=True), "CLARIFY", None, 0, ["M_cannot_pee", "M_cannot_poo_fart"])
case("pregnant_or_bleeding_opens_details", "Pregnancy or vaginal bleeding opens its two questions; missing ones block",
     answers(pregnant_or_bleeding=True), "CLARIFY", None, 0, ["M_pregnant", "M_vaginal_bleeding"])
case("lump_opens_hernia_question", "A lump opens the hernia question; a missing answer blocks",
     answers(lump=True), "CLARIFY", None, 1, ["P_lump", "M_lump_symptoms"])
case("unknown_cannot_pee_first", "Not sure about being unable to pee asks the fixed clarification",
     answers(**{**BLOCKED, "cannot_pee": None}), "CLARIFY", None, 0, ["U_cannot_pee"])

# ---- Safe: Soon, then Routine (the app still routes abdominal wall muscles to a doctor; see narrowing_abdomen.json)
case("soon_gradually_worse", "Pain that is gradually getting worse or does not go away: see a doctor soon",
     answers(gradually_worse=True), "SAFE", "SOON", 2, ["P_gradually_worse"])
case("soon_persists_and_lump", "Pain that keeps coming back and a lump: two see-a-GP signs give soon",
     answers(persists=True, **{**LUMP, "lump_symptoms": False}), "SAFE", "SOON", 2, ["P_persists", "P_lump"])
case("soon_uncertain_gradually_with_persists", "Not sure whether it is getting worse (half of 2) with pain that keeps coming back gives soon",
     answers(gradually_worse=None, persists=True), "SAFE", "SOON", 2, ["P_persists", "W_gradually_worse:1"])
case("routine_low_risk", "No danger signs in the gate; the abdominal wall muscles are still routed to a doctor, not narrowed",
     answers(), "SAFE", "ROUTINE", 0, [])
case("routine_persists_only", "Pain that keeps coming back alone stays routine in the gate",
     answers(persists=True), "SAFE", "ROUTINE", 1, ["P_persists"])
case("routine_painless_lump_only", "A lump with no other sign stays routine in the gate",
     answers(**{**LUMP, "lump_symptoms": False}), "SAFE", "ROUTINE", 1, ["P_lump"])
case("routine_context_answers", "The pain score, duration and where the pain is never change the result",
     answers(pain_score=9, duration=2, side="all"), "SAFE", "ROUTINE", 0, [])

if __name__ == "__main__":
    R.add_provisional_cases()
    R.write("build_abdomen_cases.py")
