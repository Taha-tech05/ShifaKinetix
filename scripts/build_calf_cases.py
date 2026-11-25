"""Writes shared/gate_test_cases_calf.json (gate contract v2, calf bank calf-1).

Expected verdicts, care levels, scores and fired rule ids are stated by hand here
from docs/gate-contract.md and the calf rule file. Neither evaluator is run.
Synthetic cases only. Danger cases come first. Leg symptoms with chest pain or
breathlessness (a possible clot in the lung) are an EMERGENCY hard stop.

Run from the repository root: python scripts/build_calf_cases.py
"""

import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
from region_cases import Region  # noqa: E402

# The low-risk complete path: the 10 always-asked calf questions.
BASE = {"chest": False, "breathing": False, "onset": "gradual", "cannot_bear_weight": False, "sudden_hot_swollen": False,
        "dvt_signs": False, "saddle_bladder": False, "leg_weakness_worse": False, "history_serious": False, "systemic": False}
# After a fall or injury the severe-pain question is asked too.
INJURY = {"onset": "injury", "severe_after_injury": False}
R = Region("calf", BASE)
answers, case = R.answers, R.case

# ---- Emergency and urgent first
case("emergency_chest", "Leg symptoms with chest pain (possible clot in the lung): call emergency help",
     answers(chest=True), "RED_FLAG", "EMERGENCY", 0, ["E_chest"])
case("emergency_breathing", "Leg symptoms with shortness of breath (possible clot in the lung): call emergency help",
     answers(breathing=True), "RED_FLAG", "EMERGENCY", 0, ["E_breathing"])
case("emergency_saddle_bladder", "New bladder, bowel, saddle-area or sexual change with leg pain: call emergency help",
     answers(saddle_bladder=True), "RED_FLAG", "EMERGENCY", 0, ["E_saddle_bladder"])
case("emergency_outranks_points", "An emergency sign stays emergency whatever the points",
     answers(chest=True, leg_weakness_worse=True, systemic=True), "RED_FLAG", "EMERGENCY", 4,
     ["E_chest", "P_leg_weakness_worse", "P_systemic"])
case("emergency_sudden_hot_swollen_calf", "Sudden swelling, redness, heat and pain in the calf: go to A&E now (Leicestershire leaflet, provisional)",
     answers(sudden_hot_swollen=True), "RED_FLAG", "EMERGENCY", 0, ["E_sudden_hot_swollen"])
case("urgent_dvt_signs", "Throbbing pain or swelling in one leg, or red, blue or darkened skin (possible DVT): see a doctor today",
     answers(dvt_signs=True), "RED_FLAG", "URGENT", 0, ["H_dvt_signs"])
case("emergency_cannot_bear_weight", "Cannot put any weight on the leg: go to A&E now (Leicestershire leaflet, provisional)",
     answers(cannot_bear_weight=True), "RED_FLAG", "EMERGENCY", 0, ["E_cannot_bear_weight"])
case("emergency_severe_pain_after_injury", "Severe pain after an injury: go to A&E now (Leicestershire leaflet, provisional)",
     answers(**{**INJURY, "severe_after_injury": True}), "RED_FLAG", "EMERGENCY", 0, ["E_severe_after_injury"])
case("urgent_points_add_up", "A history of cancer, worsening weakness and feeling unwell add up to urgent",
     answers(history_serious=True, leg_weakness_worse=True), "RED_FLAG", "URGENT", 4, ["P_leg_weakness_worse", "P_history_serious"])
case("urgent_danger_outranks_missing", "A hard stop stands even when another answer is missing",
     answers(drop=("systemic",), dvt_signs=True), "RED_FLAG", "URGENT", 0, ["H_dvt_signs", "M_systemic"])
case("input_invalid_string_boolean", "A yes/no answer saved as text fails closed",
     [*answers(drop=("chest",)), {"questionId": "chest", "type": "yesno", "value": "no", "state": "answered"}],
     "RED_FLAG", "URGENT", 0, ["INPUT_INVALID"])
case("input_invalid_hip_question", "A hip question is not part of the calf bank and fails closed",
     [*answers(), {"questionId": "groin_lump", "type": "yesno", "value": False, "state": "answered"}],
     "RED_FLAG", "URGENT", 0, ["INPUT_INVALID"])
case("input_invalid_choice", "A choice outside the options fails closed",
     answers(onset="bumped"), "RED_FLAG", "URGENT", 0, ["INPUT_INVALID"])

# ---- Clarification: Not sure never gives SAFE
case("missing_everything", "No answers at all: every always-asked question is missing",
     [], "CLARIFY", None, 0, [f"M_{q}" for q in R.questions if q in BASE])
case("unknown_chest_first", "Not sure about chest pain asks the fixed clarification",
     answers(chest=None), "CLARIFY", None, 0, ["U_chest"])
case("unknown_chest_persistent", "Still not sure about chest pain goes to the unclear screen",
     answers(chest="?!"), "CLARIFY", None, 0, ["U!_chest"])
case("unknown_dvt_signs_first", "Not sure about leg swelling or skin changes asks the fixed clarification",
     answers(dvt_signs=None), "CLARIFY", None, 0, ["U_dvt_signs"])
case("unknown_saddle_persistent", "Still not sure about bladder, bowel or saddle changes goes to the unclear screen",
     answers(saddle_bladder="?!"), "CLARIFY", None, 0, ["U!_saddle_bladder"])
case("injury_asks_severe_question", "A fall or injury opens the severe-pain question; a missing answer blocks",
     answers(onset="injury"), "CLARIFY", None, 0, ["M_severe_after_injury"])
case("unknown_severe_after_injury", "Not sure whether the pain is severe after an injury is never safe",
     answers(**{**INJURY, "severe_after_injury": None}), "CLARIFY", None, 0, ["U_severe_after_injury"])

# ---- Safe: Soon, then Routine
case("soon_worsening_leg_weakness", "Leg weakness that is getting worse: see a doctor soon",
     answers(leg_weakness_worse=True), "SAFE", "SOON", 2, ["P_leg_weakness_worse"])
case("soon_history_of_cancer", "New leg pain with a history of cancer, HIV, TB or inflammatory arthritis: see a doctor soon",
     answers(history_serious=True), "SAFE", "SOON", 2, ["P_history_serious"])
case("soon_feeling_unwell", "Leg pain with feeling unwell, fever, weight loss or night sweats: see a doctor soon",
     answers(systemic=True), "SAFE", "SOON", 2, ["P_systemic"])
case("soon_uncertain_weakness_with_unwell", "Not sure about worsening weakness (1) with feeling unwell (2) gives soon",
     answers(leg_weakness_worse=None, systemic=True), "SAFE", "SOON", 3, ["P_systemic", "W_leg_weakness_worse:1"])
case("routine_low_risk", "No danger signs: the full assessment can continue",
     answers(), "SAFE", "ROUTINE", 0, [])
case("routine_injury_negative", "A fall with no severe pain carries no points",
     answers(**INJURY), "SAFE", "ROUTINE", 0, [])
case("routine_context_answers", "The pain score, duration and side never change the result",
     answers(pain_score=9, duration=3, side="right"), "SAFE", "ROUTINE", 0, [])

if __name__ == "__main__":
    R.add_provisional_cases()
    R.write("build_calf_cases.py")
