"""Writes shared/gate_test_cases_elbow.json (gate contract v2, elbow bank elbow-1).

Expected verdicts, care levels, scores and fired rule ids are stated by hand here
from docs/gate-contract.md and the elbow rule file. Neither evaluator is run.
Synthetic cases only. Danger cases come first.

Run from the repository root: python scripts/build_elbow_cases.py
"""

import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
from region_cases import Region  # noqa: E402

# The low-risk complete path: the 10 always-asked elbow questions.
BASE = {"chest": False, "breathing": False, "onset": "gradual", "exertion_pain": False, "severe_move": False,
        "numb_arm": False, "inflammation": False, "history_serious": False, "both_elbows": False, "weeks": False}
# After a fall or injury the snapping/shape question and the movement question are asked too.
INJURY = {"onset": "injury", "snap_shape": False, "move_after_injury": False}
INFL = {"inflammation": True, "swelling_fever": False, "systemic": False}
R = Region("elbow", BASE)
answers, case = R.answers, R.case

# ---- Emergency and urgent first
case("emergency_chest", "Arm pain with chest pressure or heaviness (possible heart attack): call emergency help",
     answers(chest=True), "RED_FLAG", "EMERGENCY", 0, ["E_chest"])
case("emergency_breathing", "Struggling to breathe: call emergency help",
     answers(breathing=True), "RED_FLAG", "EMERGENCY", 0, ["E_breathing"])
case("urgent_exertion_pain", "Arm pain on effort that eases at rest (possible heart problem): see a doctor today",
     answers(exertion_pain=True), "RED_FLAG", "URGENT", 0, ["H_exertion_pain"])
case("urgent_severe_cannot_move", "Severe arm pain that is difficult to move: see a doctor today",
     answers(severe_move=True), "RED_FLAG", "URGENT", 0, ["H_severe_move"])
case("urgent_numb_arm", "Tingling, numbness or sudden weakness in the arm: see a doctor today",
     answers(numb_arm=True), "RED_FLAG", "URGENT", 0, ["H_numb_arm"])
case("urgent_snap_or_shape_after_injury", "A snap at injury or a changed shape: see a doctor today",
     answers(**{**INJURY, "snap_shape": True}), "RED_FLAG", "URGENT", 0, ["H_snap_shape"])
case("urgent_swelling_with_fever", "Swollen elbow with a very high temperature or shivers: see a doctor today",
     answers(**{**INFL, "swelling_fever": True}), "RED_FLAG", "URGENT", 0, ["H_swelling_fever"])
case("urgent_points_add_up", "A history of cancer and both elbows stiff in the morning add up to urgent",
     answers(history_serious=True, both_elbows=True), "RED_FLAG", "URGENT", 4, ["P_history_serious", "P_both_elbows"])
case("urgent_danger_outranks_missing", "A hard stop stands even when other answers are missing",
     answers(drop=("weeks",), severe_move=True), "RED_FLAG", "URGENT", 0, ["H_severe_move", "M_weeks"])
case("input_invalid_string_boolean", "A yes/no answer saved as text fails closed",
     [*answers(drop=("chest",)), {"questionId": "chest", "type": "yesno", "value": "no", "state": "answered"}],
     "RED_FLAG", "URGENT", 0, ["INPUT_INVALID"])
case("input_invalid_hip_question", "A hip question is not part of the elbow bank and fails closed",
     [*answers(), {"questionId": "groin_lump", "type": "yesno", "value": False, "state": "answered"}],
     "RED_FLAG", "URGENT", 0, ["INPUT_INVALID"])
case("input_invalid_choice", "A choice outside the options fails closed",
     answers(onset="bumped"), "RED_FLAG", "URGENT", 0, ["INPUT_INVALID"])

# ---- Clarification: Not sure never gives SAFE
case("missing_everything", "No answers at all: every always-asked question is missing",
     [], "CLARIFY", None, 0, [f"M_{q}" for q in R.questions if q in BASE])
case("unknown_numb_first", "Not sure about tingling or numbness asks the fixed clarification",
     answers(numb_arm=None), "CLARIFY", None, 0, ["U_numb_arm"])
case("unknown_numb_persistent", "Still not sure about numbness goes to the unclear screen",
     answers(numb_arm="?!"), "CLARIFY", None, 0, ["U!_numb_arm"])
case("unknown_exertion_persistent", "Still not sure whether the pain comes on with effort goes to the unclear screen",
     answers(exertion_pain="?!"), "CLARIFY", None, 0, ["U!_exertion_pain"])
case("injury_asks_details", "A fall or injury opens the snapping and movement questions; missing ones block",
     answers(onset="injury"), "CLARIFY", None, 0, ["M_snap_shape", "M_move_after_injury"])
case("unknown_onset_clarifies", "Not sure about an injury asks the clarification and opens the injury questions",
     answers(onset=None, snap_shape=False, move_after_injury=False), "CLARIFY", None, 0, ["U_onset"])
case("unknown_snap_after_injury", "Not sure whether the arm changed shape after an injury is never safe",
     answers(**{**INJURY, "snap_shape": None}), "CLARIFY", None, 0, ["U_snap_shape"])
case("inflammation_opens_details", "Swollen, hot, feverish or unwell opens its two questions",
     answers(inflammation=True), "CLARIFY", None, 0, ["M_swelling_fever", "M_systemic"])
case("unknown_swelling_fever_first", "Not sure about swelling with a high temperature asks the fixed clarification",
     answers(**{**INFL, "swelling_fever": None}), "CLARIFY", None, 0, ["U_swelling_fever"])

# ---- Safe: Soon, then Routine
case("soon_move_after_injury", "Painful or difficult to move after a fall: see a doctor soon",
     answers(**{**INJURY, "move_after_injury": True}), "SAFE", "SOON", 2, ["P_move_after_injury"])
case("soon_history_of_cancer", "New elbow pain with a history of cancer, HIV, TB or inflammatory arthritis: see a doctor soon",
     answers(history_serious=True), "SAFE", "SOON", 2, ["P_history_serious"])
case("soon_feeling_unwell", "Elbow pain with feeling unwell, weight loss or night sweats: see a doctor soon",
     answers(**{**INFL, "systemic": True}), "SAFE", "SOON", 2, ["P_systemic"])
case("soon_both_elbows_stiff", "Both elbows painful with morning stiffness: see a doctor soon",
     answers(both_elbows=True), "SAFE", "SOON", 2, ["P_both_elbows"])
case("soon_uncertain_history_with_weeks", "Not sure about a history (half of 2) with pain lasting weeks gives soon",
     answers(history_serious=None, weeks=True), "SAFE", "SOON", 2, ["P_weeks", "W_history_serious:1"])
case("routine_low_risk", "No danger signs: the full assessment can continue",
     answers(), "SAFE", "ROUTINE", 0, [])
case("routine_injury_negative", "A fall with no snap, no change of shape and easy movement carries no points",
     answers(**INJURY), "SAFE", "ROUTINE", 0, [])
case("routine_weeks_only", "Pain for more than a few weeks alone stays routine",
     answers(weeks=True), "SAFE", "ROUTINE", 1, ["P_weeks"])
case("routine_context_answers", "The pain score, duration and side never change the result",
     answers(pain_score=9, duration=3, side="right"), "SAFE", "ROUTINE", 0, [])

if __name__ == "__main__":
    R.add_provisional_cases()
    R.write("build_elbow_cases.py")
