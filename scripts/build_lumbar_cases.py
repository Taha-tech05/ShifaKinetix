"""Writes shared/gate_test_cases_lumbar.json (gate contract v2, lumbar bank lumbar-1).

Expected verdicts, care levels, scores and fired rule ids are stated by hand here
from docs/gate-contract.md and the lumbar rule file. Neither evaluator is run.
Synthetic cases only. Danger cases come first.

Run from the repository root: python scripts/build_lumbar_cases.py
"""

import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
from region_cases import Region  # noqa: E402

# The low-risk complete path: the 11 always-asked lumbar questions.
BASE = {"chest": False, "breathing": False, "onset": "gradual", "bladder_bowel": False, "nerve": False,
        "worsening": False, "history_serious": False, "illness": False, "pattern": False, "location": "lower",
        "pain_score": 3}
NERVE = {"nerve": True, "both_legs": False, "saddle": False, "sexual": False, "leg_weakness": False}
ILL = {"illness": True, "fever": False, "weight_loss": False, "sweats_appetite": False}
PAT = {"pattern": True, "night": False, "cough": False, "lump": False}
R = Region("lumbar", BASE)
answers, case = R.answers, R.case

# ---- Emergency and urgent first
case("emergency_chest", "Chest pain with back pain: call emergency help",
     answers(chest=True), "RED_FLAG", "EMERGENCY", 0, ["E_chest"])
case("emergency_serious_accident", "Back pain after a serious accident: call emergency help",
     answers(onset="serious_accident"), "RED_FLAG", "EMERGENCY", 0, ["E_serious_accident"])
case("emergency_bladder_bowel", "New bladder or bowel change (possible cauda equina): call emergency help",
     answers(bladder_bowel=True), "RED_FLAG", "EMERGENCY", 0, ["E_bladder_bowel"])
case("emergency_both_legs", "Symptoms in both legs: call emergency help",
     answers(**{**NERVE, "both_legs": True}), "RED_FLAG", "EMERGENCY", 0, ["E_both_legs"])
case("emergency_saddle", "Loss of feeling around the genitals or anus: call emergency help",
     answers(**{**NERVE, "saddle": True}), "RED_FLAG", "EMERGENCY", 0, ["E_saddle"])
case("emergency_sexual", "New change in sexual function with back pain: call emergency help",
     answers(**{**NERVE, "sexual": True}), "RED_FLAG", "EMERGENCY", 0, ["E_sexual"])
case("emergency_outranks_points", "An emergency sign stays emergency whatever the points",
     answers(bladder_bowel=True, worsening=True, pain_score=9), "RED_FLAG", "EMERGENCY", 4,
     ["E_bladder_bowel", "P_worsening", "P_pain_very_bad"])
case("emergency_leg_weakness", "Severe leg weakness or a foot that does not move properly: call emergency help (Leicestershire NHS leaflet)",
     answers(**{**NERVE, "leg_weakness": True}), "RED_FLAG", "EMERGENCY", 0, ["E_leg_weakness"])
case("urgent_fever_and_worsening", "Feeling unwell and quickly worsening pain: two urgent signs add up to urgent",
     answers(**{**ILL, "fever": True}, worsening=True), "RED_FLAG", "URGENT", 4, ["P_worsening", "P_fever"])
case("urgent_four_gp_signs", "Four see-a-GP signs together add up to urgent",
     answers(**{**ILL, "weight_loss": True}, **{**PAT, "night": True, "cough": True, "lump": True}), "RED_FLAG", "URGENT", 4,
     ["P_weight_loss", "P_night", "P_cough", "P_lump"])
case("emergency_danger_outranks_missing", "A hard stop stands even when other answers are missing",
     answers(drop=("location", "pain_score"), chest=True), "RED_FLAG", "EMERGENCY", 0,
     ["E_chest", "M_location", "M_pain_score"])
case("input_invalid_string_boolean", "A yes/no answer saved as text fails closed",
     [*answers(drop=("chest",)), {"questionId": "chest", "type": "yesno", "value": "no", "state": "answered"}],
     "RED_FLAG", "URGENT", 0, ["INPUT_INVALID"])
case("input_invalid_knee_question", "A knee question is not part of the lumbar bank and fails closed",
     [*answers(), {"questionId": "bend", "type": "yesno", "value": False, "state": "answered"}],
     "RED_FLAG", "URGENT", 0, ["INPUT_INVALID"])
case("input_invalid_choice", "A choice outside the options fails closed",
     answers(onset="fell"), "RED_FLAG", "URGENT", 0, ["INPUT_INVALID"])

# ---- Clarification: Not sure never gives SAFE
case("missing_everything", "No answers at all: every always-asked question is missing",
     [], "CLARIFY", None, 0, [f"M_{q}" for q in R.questions if q in BASE])
case("unknown_bladder_first", "Not sure about bladder or bowel change asks the fixed clarification",
     answers(bladder_bowel=None), "CLARIFY", None, 0, ["U_bladder_bowel"])
case("unknown_saddle_persistent", "Still not sure about saddle numbness goes to the unclear screen",
     answers(**{**NERVE, "saddle": "?!"}), "CLARIFY", None, 0, ["U!_saddle"])
case("unknown_onset_clarifies", "Not sure how it started asks the clarification",
     answers(onset=None), "CLARIFY", None, 0, ["U_onset"])
case("nerve_yes_opens_details", "Leg or saddle symptoms open the four nerve questions; missing ones block",
     answers(nerve=True), "CLARIFY", None, 0, ["M_both_legs", "M_saddle", "M_sexual", "M_leg_weakness"])
case("nerve_unknown_opens_details", "Not sure about leg symptoms also opens the nerve questions",
     answers(nerve=None), "CLARIFY", None, 0, ["M_both_legs", "M_saddle", "M_sexual", "M_leg_weakness"])
case("illness_opens_details", "Feeling unwell, weight loss, night sweats or loss of appetite opens its three questions",
     answers(illness=True), "CLARIFY", None, 0, ["M_fever", "M_sweats_appetite", "M_weight_loss"])

# ---- Safe: Soon, then Routine
case("soon_worsening", "Severe sudden or quickly worsening pain: see a doctor soon",
     answers(worsening=True), "SAFE", "SOON", 2, ["P_worsening"])
case("soon_fever", "Feeling hot, cold, shivery or unwell: see a doctor soon",
     answers(**{**ILL, "fever": True}), "SAFE", "SOON", 2, ["P_fever"])
case("soon_history_of_cancer", "New back pain with a history of cancer, HIV, TB or inflammatory arthritis: see a doctor soon",
     answers(history_serious=True), "SAFE", "SOON", 2, ["P_history_serious"])
case("soon_night_sweats_appetite", "Night sweats or loss of appetite with back pain: see a doctor soon",
     answers(**{**ILL, "sweats_appetite": True}), "SAFE", "SOON", 2, ["P_sweats_appetite"])
case("soon_very_bad_pain", "Very bad pain alone: see a doctor soon",
     answers(pain_score=9), "SAFE", "SOON", 2, ["P_pain_very_bad"])
case("soon_two_gp_signs", "Worse at night and worse when coughing: two see-a-GP signs give soon",
     answers(**{**PAT, "night": True, "cough": True}), "SAFE", "SOON", 2, ["P_night", "P_cough"])
case("soon_uncertain_worsening_upper_back", "Not sure about worsening (half of 2) with upper-back pain gives soon",
     answers(worsening=None, location="upper"), "SAFE", "SOON", 2, ["P_upper_back", "W_worsening:1"])
case("routine_low_risk", "No danger signs: the full assessment can continue",
     answers(), "SAFE", "ROUTINE", 0, [])
case("routine_sudden_lifting", "Sudden pain while lifting, with no other sign, carries no points",
     answers(onset="sudden"), "SAFE", "ROUTINE", 0, [])
case("routine_one_leg_symptoms", "Leg symptoms on one side only, with no saddle, bladder or sexual change",
     answers(**NERVE), "SAFE", "ROUTINE", 0, [])
case("routine_one_gp_sign", "A single see-a-GP sign stays routine",
     answers(**{**PAT, "lump": True}), "SAFE", "ROUTINE", 1, ["P_lump"])
case("routine_context_answers", "Duration never changes the result",
     answers(duration=10), "SAFE", "ROUTINE", 0, [])

if __name__ == "__main__":
    R.write("build_lumbar_cases.py")
