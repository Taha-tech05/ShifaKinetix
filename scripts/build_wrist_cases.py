"""Writes shared/gate_test_cases_wrist.json (gate contract v2, wrist and hand bank wrist-1).

Expected verdicts, care levels, scores and fired rule ids are stated by hand here
from docs/gate-contract.md and the wrist rule file. Neither evaluator is run.
Synthetic cases only. Danger cases come first.

Run from the repository root: python scripts/build_wrist_cases.py
"""

import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
from region_cases import Region  # noqa: E402

# The low-risk complete path: the 14 always-asked wrist and hand questions.
BASE = {"chest": False, "breathing": False, "onset": "gradual", "severe_pain": False, "cannot_move": False,
        "lost_feeling": False, "shape_colour": False, "both_hands_clumsy": False, "inflammation": False,
        "history_serious": False, "both_hands_stiff": False, "tingling": False, "diabetes": False, "weeks": False}
# After a fall or injury the snap, movement and base-of-thumb questions are asked too.
INJURY = {"onset": "injury", "snap": False, "move_after_injury": False, "scaphoid_tender": False}
INFL = {"inflammation": True, "lump_painful": False, "swelling_fever": False, "faint_sick": False, "systemic": False,
        "warm_swollen": False}
R = Region("wrist", BASE)
answers, case = R.answers, R.case

# ---- Emergency and urgent first
case("emergency_chest", "Chest pain with wrist or hand pain: call emergency help",
     answers(chest=True), "RED_FLAG", "EMERGENCY", 0, ["E_chest"])
case("emergency_breathing", "Struggling to breathe: call emergency help",
     answers(breathing=True), "RED_FLAG", "EMERGENCY", 0, ["E_breathing"])
case("urgent_snap_after_injury", "A snap, grinding or popping noise at the time of injury: see a doctor today",
     answers(**{**INJURY, "snap": True}), "RED_FLAG", "URGENT", 0, ["H_snap"])
case("urgent_severe_pain", "Severe wrist or hand pain: see a doctor today",
     answers(severe_pain=True), "RED_FLAG", "URGENT", 0, ["H_severe_pain"])
case("urgent_cannot_move", "Cannot move the wrist, thumb or fingers, or hold things: see a doctor today",
     answers(cannot_move=True), "RED_FLAG", "URGENT", 0, ["H_cannot_move"])
case("urgent_lost_feeling", "Lost the feeling in part or all of the hand: see a doctor today",
     answers(lost_feeling=True), "RED_FLAG", "URGENT", 0, ["H_lost_feeling"])
case("urgent_shape_or_colour", "A changed shape or colour of the wrist, hand or fingers: see a doctor today",
     answers(shape_colour=True), "RED_FLAG", "URGENT", 0, ["H_shape_colour"])
case("urgent_both_hands_clumsy", "Reduced feeling in both hands with increasing clumsiness: see a doctor today",
     answers(both_hands_clumsy=True), "RED_FLAG", "URGENT", 0, ["H_both_hands_clumsy"])
case("urgent_painful_hot_lump", "A very painful, hot or red lump on the wrist: see a doctor today",
     answers(**{**INFL, "lump_painful": True}), "RED_FLAG", "URGENT", 0, ["H_lump_painful"])
case("urgent_swelling_with_fever", "A lot of swelling, redness or heat around a joint with a fever: see a doctor today",
     answers(**{**INFL, "swelling_fever": True}), "RED_FLAG", "URGENT", 0, ["H_swelling_fever"])
case("urgent_points_add_up", "A history of cancer and both hands stiff in the morning add up to urgent",
     answers(history_serious=True, both_hands_stiff=True), "RED_FLAG", "URGENT", 4, ["P_history_serious", "P_both_hands_stiff"])
case("urgent_danger_outranks_missing", "A hard stop stands even when other answers are missing",
     answers(drop=("weeks",), cannot_move=True), "RED_FLAG", "URGENT", 0, ["H_cannot_move", "M_weeks"])
case("input_invalid_string_boolean", "A yes/no answer saved as text fails closed",
     [*answers(drop=("chest",)), {"questionId": "chest", "type": "yesno", "value": "no", "state": "answered"}],
     "RED_FLAG", "URGENT", 0, ["INPUT_INVALID"])
case("input_invalid_elbow_question", "An elbow question is not part of the wrist bank and fails closed",
     [*answers(), {"questionId": "numb_arm", "type": "yesno", "value": False, "state": "answered"}],
     "RED_FLAG", "URGENT", 0, ["INPUT_INVALID"])
case("input_invalid_choice", "A choice outside the options fails closed",
     answers(onset="twisted"), "RED_FLAG", "URGENT", 0, ["INPUT_INVALID"])

# ---- Clarification: Not sure never gives SAFE
case("missing_everything", "No answers at all: every always-asked question is missing",
     [], "CLARIFY", None, 0, [f"M_{q}" for q in R.questions if q in BASE])
case("unknown_lost_feeling_first", "Not sure about losing feeling in the hand asks the fixed clarification",
     answers(lost_feeling=None), "CLARIFY", None, 0, ["U_lost_feeling"])
case("unknown_lost_feeling_persistent", "Still not sure about losing feeling goes to the unclear screen",
     answers(lost_feeling="?!"), "CLARIFY", None, 0, ["U!_lost_feeling"])
case("unknown_cannot_move_persistent", "Still not sure whether you can move or hold things goes to the unclear screen",
     answers(cannot_move="?!"), "CLARIFY", None, 0, ["U!_cannot_move"])
case("unknown_clumsy_first", "Not sure about clumsiness with reduced feeling in both hands asks the fixed clarification",
     answers(both_hands_clumsy=None), "CLARIFY", None, 0, ["U_both_hands_clumsy"])
case("injury_asks_details", "A fall or injury opens the snap, movement and base-of-thumb questions; missing ones block",
     answers(onset="injury"), "CLARIFY", None, 0, ["M_snap", "M_move_after_injury", "M_scaphoid_tender"])
case("unknown_onset_clarifies", "Not sure about an injury asks the clarification and opens the injury questions",
     answers(onset=None, snap=False, move_after_injury=False, scaphoid_tender=False), "CLARIFY", None, 0, ["U_onset"])
case("unknown_snap_after_injury", "Not sure about a snap after an injury is never safe",
     answers(**{**INJURY, "snap": None}), "CLARIFY", None, 0, ["U_snap"])
case("inflammation_opens_details", "Swollen, warm, a lump, faint or unwell opens its five questions; missing ones block",
     answers(inflammation=True), "CLARIFY", None, 0,
     ["M_lump_painful", "M_swelling_fever", "M_faint_sick", "M_systemic", "M_warm_swollen"])
case("unknown_lump_first", "Not sure about a very painful, hot or red lump asks the fixed clarification",
     answers(**{**INFL, "lump_painful": None}), "CLARIFY", None, 0, ["U_lump_painful"])

# ---- Safe: Soon, then Routine
case("soon_move_after_injury", "Painful or difficult to move after a fall: see a doctor soon",
     answers(**{**INJURY, "move_after_injury": True}), "SAFE", "SOON", 2, ["P_move_after_injury"])
case("soon_faint_or_unwell", "Feeling faint, dizzy, sick or unwell with the pain: see a doctor soon",
     answers(**{**INFL, "faint_sick": True}), "SAFE", "SOON", 2, ["P_faint_sick"])
case("soon_loss_of_appetite_sweats", "Loss of appetite, weight loss or night sweats with the pain: see a doctor soon",
     answers(**{**INFL, "systemic": True}), "SAFE", "SOON", 2, ["P_systemic"])
case("soon_history_of_cancer", "New pain with a history of cancer, HIV, TB or inflammatory arthritis: see a doctor soon",
     answers(history_serious=True), "SAFE", "SOON", 2, ["P_history_serious"])
case("soon_both_hands_stiff", "Both hands painful with morning stiffness: see a doctor soon",
     answers(both_hands_stiff=True), "SAFE", "SOON", 2, ["P_both_hands_stiff"])
case("soon_tingling_and_diabetes", "Tingling with diabetes: two see-a-GP signs give soon",
     answers(tingling=True, diabetes=True), "SAFE", "SOON", 2, ["P_tingling", "P_diabetes"])
case("soon_uncertain_faint_with_weeks", "Not sure about feeling faint (half of 2) with pain lasting weeks gives soon",
     answers(**{**INFL, "faint_sick": None}, weeks=True), "SAFE", "SOON", 2, ["P_weeks", "W_faint_sick:1"])
case("routine_low_risk", "No danger signs: the full assessment can continue",
     answers(), "SAFE", "ROUTINE", 0, [])
case("routine_injury_negative", "A fall with no snap and easy movement carries no points",
     answers(**INJURY), "SAFE", "ROUTINE", 0, [])
case("routine_tingling_only", "Tingling alone stays routine",
     answers(tingling=True), "SAFE", "ROUTINE", 1, ["P_tingling"])
case("routine_warm_swollen_only", "A warm, swollen, stiff wrist alone stays routine",
     answers(**{**INFL, "warm_swollen": True}), "SAFE", "ROUTINE", 1, ["P_warm_swollen"])
case("routine_context_answers", "The pain score, duration and side never change the result",
     answers(pain_score=9, duration=3, side="left"), "SAFE", "ROUTINE", 0, [])

if __name__ == "__main__":
    R.add_provisional_cases()
    R.write("build_wrist_cases.py")
