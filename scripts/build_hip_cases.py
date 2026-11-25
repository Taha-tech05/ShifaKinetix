"""Writes shared/gate_test_cases_hip.json (gate contract v2, hip and groin bank hip-1).

Expected verdicts, care levels, scores and fired rule ids are stated by hand here
from docs/gate-contract.md and the hip rule file. Neither evaluator is run.
Synthetic cases only. Danger cases come first.

Run from the repository root: python scripts/build_hip_cases.py
"""

import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
from region_cases import Region  # noqa: E402

# The low-risk complete path: the 11 always-asked hip questions.
BASE = {"chest": False, "breathing": False, "onset": "gradual", "weight_bearing": False, "inflammation": False,
        "groin_lump": False, "testicle_issue": False, "limits_activity": False, "worsening": False,
        "morning_stiffness": False, "pain_score": 3}
INJURY = {"onset": "injury", "numb_leg": False}
INFL = {"inflammation": True, "swollen_hot": False, "colour": False, "fever_unwell": False}
LUMP = {"groin_lump": True, "lump_painful": False, "lump_other": False}
TESTICLE = {"testicle_issue": True, "testicle_severe": False, "testicle_sick": False, "testicle_lasting": False,
            "testicle_change": False}
R = Region("hip", BASE)
answers, case = R.answers, R.case

# ---- Emergency and urgent first
case("emergency_chest", "Chest pain with hip pain: call emergency help",
     answers(chest=True), "RED_FLAG", "EMERGENCY", 0, ["E_chest"])
case("emergency_cannot_bear_weight", "Cannot walk or put weight on the leg: go to A&E",
     answers(weight_bearing=True), "RED_FLAG", "EMERGENCY", 0, ["E_weight_bearing"])
case("emergency_severe_after_fall", "Severe hip pain after a fall: go to A&E",
     answers(**INJURY, pain_score=9), "RED_FLAG", "EMERGENCY", 2, ["E_severe_after_injury", "P_pain_very_bad"])
case("emergency_numb_after_fall", "Tingling or loss of feeling in the leg after a fall: go to A&E",
     answers(**{**INJURY, "numb_leg": True}), "RED_FLAG", "EMERGENCY", 0, ["E_numb_after_injury"])
case("emergency_testicle_severe", "Sudden, severe pain in a testicle: go to A&E immediately (NHS testicle-pain page)",
     answers(**{**TESTICLE, "testicle_severe": True}), "RED_FLAG", "EMERGENCY", 0, ["E_testicle_severe"])
case("emergency_testicle_sick", "Testicle pain with sickness or tummy pain: go to A&E immediately",
     answers(**{**TESTICLE, "testicle_sick": True}), "RED_FLAG", "EMERGENCY", 0, ["E_testicle_sick"])
case("emergency_testicle_lasting", "Testicle pain lasting over an hour or continuing at rest: go to A&E immediately",
     answers(**{**TESTICLE, "testicle_lasting": True}), "RED_FLAG", "EMERGENCY", 0, ["E_testicle_lasting"])
case("urgent_swollen_hot", "Swollen, hot hip: see a doctor today",
     answers(**{**INFL, "swollen_hot": True}), "RED_FLAG", "URGENT", 0, ["H_swollen_hot"])
case("urgent_colour_change", "Skin around the hip has changed colour: see a doctor today",
     answers(**{**INFL, "colour": True}), "RED_FLAG", "URGENT", 0, ["H_colour"])
case("urgent_fever_unwell", "Hip pain with feeling unwell and a high temperature: see a doctor today",
     answers(**{**INFL, "fever_unwell": True}), "RED_FLAG", "URGENT", 0, ["H_fever_unwell"])
case("urgent_painful_groin_lump", "A painful groin lump (possible hernia): see a doctor today (NHS hernia page)",
     answers(**{**LUMP, "lump_painful": True}), "RED_FLAG", "URGENT", 0, ["H_lump_painful"])
case("urgent_lump_with_sickness", "A groin lump with a bloated tummy, sickness or fever: see a doctor today",
     answers(**{**LUMP, "lump_other": True}), "RED_FLAG", "URGENT", 0, ["H_lump_other"])
case("urgent_testicle_change", "A testicle lump, swelling or change in shape: see a doctor today",
     answers(**{**TESTICLE, "testicle_change": True}), "RED_FLAG", "URGENT", 0, ["H_testicle_change"])
case("urgent_points_add_up", "Very bad pain that stops activities and is getting worse adds up to urgent",
     answers(pain_score=9, limits_activity=True, worsening=True), "RED_FLAG", "URGENT", 4,
     ["P_pain_very_bad", "P_limits_activity", "P_worsening"])
case("urgent_danger_outranks_missing", "A hard stop stands even when other answers are missing",
     answers(drop=("morning_stiffness", "pain_score"), **{**INFL, "swollen_hot": True}), "RED_FLAG", "URGENT", 0,
     ["H_swollen_hot", "M_morning_stiffness", "M_pain_score"])
case("input_invalid_string_boolean", "A yes/no answer saved as text fails closed",
     [*answers(drop=("chest",)), {"questionId": "chest", "type": "yesno", "value": "no", "state": "answered"}],
     "RED_FLAG", "URGENT", 0, ["INPUT_INVALID"])
case("input_invalid_neck_question", "A neck question is not part of the hip bank and fails closed",
     [*answers(), {"questionId": "light", "type": "yesno", "value": False, "state": "answered"}],
     "RED_FLAG", "URGENT", 0, ["INPUT_INVALID"])
case("input_invalid_choice", "A choice outside the options fails closed",
     answers(onset="slipped"), "RED_FLAG", "URGENT", 0, ["INPUT_INVALID"])

# ---- Clarification: Not sure never gives SAFE
case("missing_everything", "No answers at all: every always-asked question is missing",
     [], "CLARIFY", None, 0, [f"M_{q}" for q in R.questions if q in BASE])
case("injury_asks_numbness", "A fall or injury opens the numbness question; a missing answer blocks",
     answers(onset="injury"), "CLARIFY", None, 0, ["M_numb_leg"])
case("unknown_onset_clarifies", "Not sure whether there was a fall asks the clarification",
     answers(onset=None, numb_leg=False), "CLARIFY", None, 0, ["U_onset"])
case("unknown_weight_bearing_persistent", "Still not sure about walking goes to the unclear screen",
     answers(weight_bearing="?!"), "CLARIFY", None, 0, ["U!_weight_bearing"])
case("inflammation_opens_details", "Swollen, hot, discoloured or unwell opens its three questions",
     answers(inflammation=True), "CLARIFY", None, 0, ["M_swollen_hot", "M_colour", "M_fever_unwell"])
case("groin_lump_opens_details", "A groin bulge opens the two hernia questions; missing ones block",
     answers(groin_lump=True), "CLARIFY", None, 0, ["M_lump_painful", "M_lump_other"])
case("testicle_issue_opens_details", "A testicle problem opens the four testicle questions; missing ones block",
     answers(testicle_issue=True), "CLARIFY", None, 0,
     ["M_testicle_severe", "M_testicle_sick", "M_testicle_lasting", "M_testicle_change"])
case("unknown_testicle_severe_first", "Not sure about sudden severe testicle pain asks the fixed clarification",
     answers(**{**TESTICLE, "testicle_severe": None}), "CLARIFY", None, 0, ["U_testicle_severe"])
case("unknown_fever_unwell_first", "Not sure about fever and feeling unwell asks the fixed clarification",
     answers(**{**INFL, "fever_unwell": None}), "CLARIFY", None, 0, ["U_fever_unwell"])

# ---- Safe: Soon, then Routine
case("soon_sudden_severe_no_fall", "Severe pain that started suddenly without a fall: see a doctor soon",
     answers(onset="sudden", pain_score=8), "SAFE", "SOON", 2, ["P_pain_very_bad"])
case("soon_two_gp_signs", "Pain stopping activities and getting worse: two see-a-GP signs give soon",
     answers(limits_activity=True, worsening=True), "SAFE", "SOON", 2, ["P_limits_activity", "P_worsening"])
case("soon_three_minor_signs", "Strong pain, sleep affected and morning stiffness add up to soon",
     answers(pain_score=6, limits_activity=True, morning_stiffness=True), "SAFE", "SOON", 3,
     ["P_pain_moderate", "P_limits_activity", "P_morning_stiffness"])
case("routine_low_risk", "No danger signs: the full assessment can continue",
     answers(), "SAFE", "ROUTINE", 0, [])
case("routine_mild_pain_after_fall", "Mild pain after a fall with no numbness and able to walk stays routine",
     answers(**INJURY, pain_score=5), "SAFE", "ROUTINE", 0, [])
case("routine_uncertain_stiffness_with_strong_pain", "Not sure about stiffness (half of 1) with strong pain stays routine",
     answers(pain_score=6, morning_stiffness=None), "SAFE", "ROUTINE", 1.5, ["P_pain_moderate", "W_morning_stiffness:0.5"])
case("routine_one_gp_sign", "A single see-a-GP sign stays routine",
     answers(worsening=True), "SAFE", "ROUTINE", 1, ["P_worsening"])
case("routine_groin_lump_painless", "A painless groin lump with no other sign carries no points (still worth a GP visit)",
     answers(**LUMP), "SAFE", "ROUTINE", 0, [])
case("routine_context_answers", "Duration and side never change the result",
     answers(duration=14, side="right"), "SAFE", "ROUTINE", 0, [])

if __name__ == "__main__":
    R.add_provisional_cases()
    R.write("build_hip_cases.py")
