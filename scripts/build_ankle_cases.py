"""Writes shared/gate_test_cases_ankle.json (gate contract v2, ankle and foot bank ankle-1).

Expected verdicts, care levels, scores and fired rule ids are stated by hand here
from docs/gate-contract.md and the ankle rule file. Neither evaluator is run.
Synthetic cases only. Danger cases come first.

Run from the repository root: python scripts/build_ankle_cases.py
"""

import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
from region_cases import Region  # noqa: E402

# The low-risk complete path: the 13 always-asked ankle questions.
BASE = {"chest": False, "breathing": False, "onset": "gradual", "weight_bearing": False, "shape": False, "numb": False,
        "colour": False, "calf": False, "swelling_bruising": False, "faint": False, "fever": False, "diabetes": False,
        "pain_score": 3}
# After an injury the crack question and the two Ottawa questions are asked too.
INJURY = {"onset": "injury", "crack": False, "malleolus_tender": False, "midfoot_tender": False}
R = Region("ankle", BASE)
answers, case = R.answers, R.case

# ---- Emergency and urgent first
case("emergency_chest", "Chest pain with ankle pain: call emergency help",
     answers(chest=True), "RED_FLAG", "EMERGENCY", 0, ["E_chest"])
case("emergency_crack", "Heard a crack at the time of injury: go to A&E",
     answers(**{**INJURY, "crack": True}), "RED_FLAG", "EMERGENCY", 0, ["E_crack"])
case("emergency_shape_after_injury", "Odd angle after an injury: go to A&E",
     answers(**INJURY, shape=True), "RED_FLAG", "EMERGENCY", 0, ["E_shape_injury", "H_shape"])
case("emergency_numb_after_injury", "Pins and needles after an injury: go to A&E",
     answers(**INJURY, numb=True), "RED_FLAG", "EMERGENCY", 1, ["E_numb_injury", "P_numb"])
case("emergency_cold_foot_after_injury", "Blue or cold foot after an injury: go to A&E",
     answers(**INJURY, colour=True), "RED_FLAG", "EMERGENCY", 0, ["E_colour_injury", "H_colour"])
case("urgent_cannot_bear_weight", "Cannot take 4 steps on the foot: see a doctor today",
     answers(weight_bearing=True), "RED_FLAG", "URGENT", 0, ["H_weight_bearing"])
case("urgent_ottawa_malleolus", "Injury with a very sore ankle bone: Ottawa Ankle Rule, see a doctor today",
     answers(**{**INJURY, "malleolus_tender": True}), "RED_FLAG", "URGENT", 0, ["H_ottawa_malleolus"])
case("urgent_ottawa_midfoot", "Injury with a very sore midfoot bone: Ottawa Ankle Rule, see a doctor today",
     answers(**{**INJURY, "midfoot_tender": True}), "RED_FLAG", "URGENT", 0, ["H_ottawa_midfoot"])
case("urgent_shape_no_injury", "Changed shape without an injury: see a doctor today",
     answers(shape=True), "RED_FLAG", "URGENT", 0, ["H_shape"])
case("urgent_cold_foot_no_injury", "Blue or cold foot without an injury: see a doctor today",
     answers(colour=True), "RED_FLAG", "URGENT", 0, ["H_colour"])
case("urgent_calf_dvt", "Swollen, throbbing calf on one side (possible DVT): see a doctor today",
     answers(calf=True), "RED_FLAG", "URGENT", 0, ["H_calf"])
case("urgent_points_add_up", "Large swelling and feeling faint: two urgent signs add up to urgent",
     answers(swelling_bruising=True, faint=True), "RED_FLAG", "URGENT", 4, ["P_swelling_bruising", "P_faint"])
case("urgent_danger_outranks_missing", "A hard stop stands even when other answers are missing",
     answers(drop=("diabetes", "pain_score"), weight_bearing=True), "RED_FLAG", "URGENT", 0,
     ["H_weight_bearing", "M_diabetes", "M_pain_score"])
case("input_invalid_string_boolean", "A yes/no answer saved as text fails closed",
     [*answers(drop=("chest",)), {"questionId": "chest", "type": "yesno", "value": "no", "state": "answered"}],
     "RED_FLAG", "URGENT", 0, ["INPUT_INVALID"])
case("input_invalid_lumbar_question", "A lumbar question is not part of the ankle bank and fails closed",
     [*answers(), {"questionId": "saddle", "type": "yesno", "value": False, "state": "answered"}],
     "RED_FLAG", "URGENT", 0, ["INPUT_INVALID"])
case("input_invalid_choice", "A choice outside the options fails closed",
     answers(onset="kick"), "RED_FLAG", "URGENT", 0, ["INPUT_INVALID"])

# ---- Clarification: Not sure never gives SAFE
case("missing_everything", "No answers at all: every always-asked question is missing",
     [], "CLARIFY", None, 0, [f"M_{q}" for q in R.questions if q in BASE])
case("unknown_weight_bearing_persistent", "Still not sure about walking 4 steps goes to the unclear screen",
     answers(weight_bearing="?!"), "CLARIFY", None, 0, ["U!_weight_bearing"])
case("unknown_colour_first", "Not sure about skin colour asks the fixed clarification",
     answers(colour=None), "CLARIFY", None, 0, ["U_colour"])
case("injury_asks_ottawa", "An injury opens the crack and Ottawa questions; missing ones block",
     answers(onset="injury"), "CLARIFY", None, 0, ["M_crack", "M_malleolus_tender", "M_midfoot_tender"])
case("unknown_onset_clarifies", "Not sure about an injury asks the clarification and opens the injury questions",
     answers(onset=None, crack=False, malleolus_tender=False, midfoot_tender=False), "CLARIFY", None, 0, ["U_onset"])
case("unknown_midfoot_after_injury", "Not sure whether the midfoot is sore after an injury is never safe",
     answers(**{**INJURY, "midfoot_tender": None}), "CLARIFY", None, 0, ["U_midfoot_tender"])

# ---- Safe: Soon, then Routine
case("soon_swelling_bruising", "A large amount of swelling or bruising: see a doctor soon",
     answers(swelling_bruising=True), "SAFE", "SOON", 2, ["P_swelling_bruising"])
case("soon_faint", "Feeling faint or sick from the pain: see a doctor soon",
     answers(faint=True), "SAFE", "SOON", 2, ["P_faint"])
case("soon_fever", "A high temperature or shivers: see a doctor soon",
     answers(fever=True), "SAFE", "SOON", 2, ["P_fever"])
case("soon_very_bad_pain", "Severe ankle pain alone: see a doctor soon",
     answers(pain_score=8), "SAFE", "SOON", 2, ["P_pain_very_bad"])
case("soon_numb_with_diabetes", "Tingling foot with diabetes and no injury: two see-a-GP signs give soon",
     answers(numb=True, diabetes=True), "SAFE", "SOON", 2, ["P_numb", "P_diabetes"])
case("soon_uncertain_fever_with_diabetes", "Not sure about fever (half of 2) with diabetes gives soon",
     answers(fever=None, diabetes=True), "SAFE", "SOON", 2, ["P_diabetes", "W_fever:1"])
case("routine_low_risk", "No danger signs: the full assessment can continue",
     answers(), "SAFE", "ROUTINE", 0, [])
case("routine_injury_negative_ottawa", "An injury with no crack and every Ottawa finding negative carries no points",
     answers(**INJURY), "SAFE", "ROUTINE", 0, [])
case("routine_numb_only_no_injury", "Tingling without an injury alone stays routine",
     answers(numb=True), "SAFE", "ROUTINE", 1, ["P_numb"])
case("routine_context_answers", "Duration and side never change the result",
     answers(duration=5, side="left"), "SAFE", "ROUTINE", 0, [])

if __name__ == "__main__":
    R.add_provisional_cases()
    R.write("build_ankle_cases.py")
