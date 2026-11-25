"""Writes shared/gate_test_cases_neck.json (gate contract v2, neck bank neck-1).

Expected verdicts, care levels, scores and fired rule ids are stated by hand here
from docs/gate-contract.md and the neck rule file. Neither evaluator is run.
Synthetic cases only. Danger cases come first.

Run from the repository root: python scripts/build_neck_cases.py
"""

import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
from region_cases import Region  # noqa: E402

# The low-risk complete path: the 6 always-asked neck questions.
BASE = {"chest": False, "breathing": False, "onset": "gradual", "illness": False, "arm_signs": False, "painkillers_failed": False}
# After an injury the four Canadian C-Spine Rule questions are asked too.
INJURY = {"onset": "injury", "age65": False, "dangerous_mechanism": False, "limb_tingling": False, "cannot_turn": False}
ILL = {"illness": True, "light": False, "rash": False, "confused": False, "fever": False, "headache": False}
R = Region("neck", BASE)
answers, case = R.answers, R.case

# ---- Emergency and urgent first
case("emergency_chest", "Chest pain with neck pain: call emergency help",
     answers(chest=True), "RED_FLAG", "EMERGENCY", 0, ["E_chest"])
case("emergency_stiff_neck_light", "Stiff neck and bright light hurts the eyes (possible meningitis): call emergency help",
     answers(**{**ILL, "light": True}), "RED_FLAG", "EMERGENCY", 0, ["E_stiff_neck_light"])
case("emergency_rash", "A rash that does not fade under a glass: call emergency help",
     answers(**{**ILL, "rash": True}), "RED_FLAG", "EMERGENCY", 0, ["E_rash"])
case("emergency_confused", "Confused or very sleepy: call emergency help",
     answers(**{**ILL, "confused": True}), "RED_FLAG", "EMERGENCY", 0, ["E_confused"])
case("emergency_fever_headache", "Fever with a very painful headache: call emergency help",
     answers(**{**ILL, "fever": True, "headache": True}), "RED_FLAG", "EMERGENCY", 4,
     ["E_fever_headache", "P_fever", "P_headache"])
case("urgent_ccr_age", "Neck injury at 65 or older: Canadian C-Spine Rule, see a doctor today",
     answers(**{**INJURY, "age65": True}), "RED_FLAG", "URGENT", 0, ["H_ccr_age"])
case("urgent_ccr_mechanism", "Neck injury from a dangerous accident: see a doctor today",
     answers(**{**INJURY, "dangerous_mechanism": True}), "RED_FLAG", "URGENT", 0, ["H_ccr_mechanism"])
case("urgent_ccr_tingling", "Tingling in the arms or legs after a neck injury: see a doctor today",
     answers(**{**INJURY, "limb_tingling": True}), "RED_FLAG", "URGENT", 0, ["H_ccr_tingling"])
case("urgent_ccr_rotation", "Cannot turn the head halfway each way after an injury: see a doctor today",
     answers(**{**INJURY, "cannot_turn": True}), "RED_FLAG", "URGENT", 0, ["H_ccr_rotation"])
case("urgent_danger_outranks_missing", "A hard stop stands even when other answers are missing",
     answers(drop=("painkillers_failed",), **{**INJURY, "age65": True}), "RED_FLAG", "URGENT", 0,
     ["H_ccr_age", "M_painkillers_failed"])
case("input_invalid_string_boolean", "A yes/no answer saved as text fails closed",
     [*answers(drop=("chest",)), {"questionId": "chest", "type": "yesno", "value": "no", "state": "answered"}],
     "RED_FLAG", "URGENT", 0, ["INPUT_INVALID"])
case("input_invalid_ankle_question", "An ankle question is not part of the neck bank and fails closed",
     [*answers(), {"questionId": "weight_bearing", "type": "yesno", "value": False, "state": "answered"}],
     "RED_FLAG", "URGENT", 0, ["INPUT_INVALID"])
case("input_invalid_choice", "A choice outside the options fails closed",
     answers(onset="whiplash"), "RED_FLAG", "URGENT", 0, ["INPUT_INVALID"])

# ---- Clarification: Not sure never gives SAFE
case("missing_everything", "No answers at all: every always-asked question is missing",
     [], "CLARIFY", None, 0, [f"M_{q}" for q in R.questions if q in BASE])
case("injury_asks_ccr", "An injury opens the four Canadian C-Spine Rule questions; missing ones block",
     answers(onset="injury"), "CLARIFY", None, 0, ["M_age65", "M_dangerous_mechanism", "M_limb_tingling", "M_cannot_turn"])
case("unknown_onset_clarifies", "Not sure about an injury asks the clarification and opens the injury questions",
     answers(onset=None, age65=False, dangerous_mechanism=False, limb_tingling=False, cannot_turn=False),
     "CLARIFY", None, 0, ["U_onset"])
case("unknown_rotation_persistent", "Still not sure whether the head turns after an injury goes to the unclear screen",
     answers(**{**INJURY, "cannot_turn": "?!"}), "CLARIFY", None, 0, ["U!_cannot_turn"])
case("illness_opens_details", "Feeling unwell, a bad headache or a rash opens the meningitis questions",
     answers(illness=True), "CLARIFY", None, 0, ["M_light", "M_rash", "M_confused", "M_fever", "M_headache"])
case("unknown_rash_first", "Not sure about a non-fading rash asks the fixed clarification",
     answers(**{**ILL, "rash": None}), "CLARIFY", None, 0, ["U_rash"])

# ---- Safe: Soon, then Routine
case("soon_fever", "Fever or shivers alone: see a doctor soon",
     answers(**{**ILL, "fever": True}), "SAFE", "SOON", 2, ["P_fever"])
case("soon_headache", "A very painful headache alone: see a doctor soon",
     answers(**{**ILL, "headache": True}), "SAFE", "SOON", 2, ["P_headache"])
case("soon_arm_and_painkillers", "Pins and needles in the arm and painkillers not helping: two see-a-GP signs give soon",
     answers(arm_signs=True, painkillers_failed=True), "SAFE", "SOON", 2, ["P_arm_signs", "P_painkillers_failed"])
case("soon_uncertain_fever_with_arm_signs", "Not sure about fever (half of 2) with a cold arm gives soon",
     answers(**{**ILL, "fever": None}, arm_signs=True), "SAFE", "SOON", 2, ["P_arm_signs", "W_fever:1"])
case("routine_low_risk", "No danger signs: the full assessment can continue",
     answers(), "SAFE", "ROUTINE", 0, [])
case("routine_injury_negative_ccr", "An injury with every Canadian C-Spine Rule question negative carries no points",
     answers(**INJURY), "SAFE", "ROUTINE", 0, [])
case("routine_arm_signs_only", "Pins and needles alone stays routine",
     answers(arm_signs=True), "SAFE", "ROUTINE", 1, ["P_arm_signs"])
case("routine_context_answers", "The pain score and duration never change the neck result",
     answers(pain_score=9, duration=3), "SAFE", "ROUTINE", 0, [])

if __name__ == "__main__":
    R.add_provisional_cases()
    R.write("build_neck_cases.py")
