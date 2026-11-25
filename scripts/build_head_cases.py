"""Writes shared/gate_test_cases_head.json (gate contract v2, head and jaw bank head-1).

Expected verdicts, care levels, scores and fired rule ids are stated by hand here
from docs/gate-contract.md and the head rule file. Neither evaluator is run.
Synthetic cases only. Danger cases come first. A headache can come from the brain or
its blood vessels, so every NHS 999 or A&E sign is an EMERGENCY hard stop.

Run from the repository root: python scripts/build_head_cases.py
"""

import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
from region_cases import Region  # noqa: E402

# The low-risk complete path: the 21 always-asked head and jaw questions.
BASE = {"chest": False, "breathing": False, "onset": "gradual", "sudden_severe": False, "seizure": False, "stroke_signs": False,
        "vision_loss": False, "drowsy_confused": False, "rash": False, "fever_stiff_neck": False, "head_injury_3m": False,
        "vision_problems": False, "worse_on_strain": False, "sick_vomiting": False, "jaw_eating_scalp": False, "cannot_eat_drink": False,
        "jaw_locking": False, "frequent_severe": False, "clicking": False, "not_improving": False, "regular": False}
# After a blow, fall or injury the seven head-injury questions are asked too.
INJURY = {"onset": "injury", "inj_conscious": False, "inj_mechanism": False, "inj_skull": False, "inj_senses": False,
          "inj_behaviour": False, "inj_111": False, "inj_weeks": False}
R = Region("head", BASE)
answers, case = R.answers, R.case

# ---- Emergency first: every NHS 999 or A&E sign
case("emergency_chest", "Jaw pain with chest pressure (possible heart attack): call emergency help",
     answers(chest=True), "RED_FLAG", "EMERGENCY", 0, ["E_chest"])
case("emergency_breathing", "Struggling to breathe: call emergency help",
     answers(breathing=True), "RED_FLAG", "EMERGENCY", 0, ["E_breathing"])
case("emergency_sudden_severe", "A sudden, extremely painful headache: call emergency help",
     answers(sudden_severe=True), "RED_FLAG", "EMERGENCY", 0, ["E_sudden_severe"])
case("emergency_seizure", "A seizure with a headache: call emergency help",
     answers(seizure=True), "RED_FLAG", "EMERGENCY", 0, ["E_seizure"])
case("emergency_stroke_signs", "Face or body weakness or numbness, or trouble speaking or balancing: call emergency help",
     answers(stroke_signs=True), "RED_FLAG", "EMERGENCY", 0, ["E_stroke_signs"])
case("emergency_vision_loss", "Loss of vision with a headache: call emergency help",
     answers(vision_loss=True), "RED_FLAG", "EMERGENCY", 0, ["E_vision_loss"])
case("emergency_drowsy_confused", "Drowsy or confused with a headache: call emergency help",
     answers(drowsy_confused=True), "RED_FLAG", "EMERGENCY", 0, ["E_drowsy_confused"])
case("emergency_non_fading_rash", "A rash that does not fade under a glass with a headache (possible meningitis): call emergency help",
     answers(rash=True), "RED_FLAG", "EMERGENCY", 0, ["E_rash"])
case("emergency_fever_stiff_neck", "A very high temperature, a stiff neck or dislike of bright light with a headache: call emergency help",
     answers(fever_stiff_neck=True), "RED_FLAG", "EMERGENCY", 0, ["E_fever_stiff_neck"])
case("emergency_headache_after_head_injury", "A headache and a head injury in the last 3 months: call emergency help",
     answers(head_injury_3m=True), "RED_FLAG", "EMERGENCY", 0, ["E_head_injury_3m"])
case("emergency_knocked_out", "Knocked out, or cannot stay awake after a head injury: call emergency help",
     answers(**{**INJURY, "inj_conscious": True}), "RED_FLAG", "EMERGENCY", 0, ["E_inj_conscious"])
case("emergency_fall_or_high_speed", "A fall from over 1 metre or a high-speed head injury: call emergency help",
     answers(**{**INJURY, "inj_mechanism": True}), "RED_FLAG", "EMERGENCY", 0, ["E_inj_mechanism"])
case("emergency_skull_signs", "Clear fluid from the ears or nose, bruising behind the ears or a dent in the head: call emergency help",
     answers(**{**INJURY, "inj_skull": True}), "RED_FLAG", "EMERGENCY", 0, ["E_inj_skull"])
case("emergency_new_vision_or_hearing_problem", "New vision or hearing problems after a head injury: call emergency help",
     answers(**{**INJURY, "inj_senses": True}), "RED_FLAG", "EMERGENCY", 0, ["E_inj_senses"])
case("emergency_behaviour_change", "A change in behaviour after a head injury: call emergency help",
     answers(**{**INJURY, "inj_behaviour": True}), "RED_FLAG", "EMERGENCY", 0, ["E_inj_behaviour"])
case("emergency_outranks_points", "An emergency sign stays emergency whatever the points",
     answers(seizure=True, jaw_locking=True, frequent_severe=True), "RED_FLAG", "EMERGENCY", 4,
     ["E_seizure", "P_jaw_locking", "P_frequent_severe"])
case("emergency_danger_outranks_missing", "A 999 sign stands even when another answer is missing",
     answers(drop=("regular",), seizure=True), "RED_FLAG", "EMERGENCY", 0, ["E_seizure", "M_regular"])

# ---- Urgent: NHS 111 and urgent-GP signs
case("urgent_after_injury_sick_or_blood_thinners", "Sick, dizzy, on blood thinners or drinking at the time of the injury: see a doctor today",
     answers(**{**INJURY, "inj_111": True}), "RED_FLAG", "URGENT", 0, ["H_inj_111"])
case("urgent_vision_problems", "Blurred or double vision with a headache: see a doctor today",
     answers(vision_problems=True), "RED_FLAG", "URGENT", 0, ["H_vision_problems"])
case("urgent_worse_on_strain", "A headache made worse by coughing, sneezing, bending or exercise: see a doctor today",
     answers(worse_on_strain=True), "RED_FLAG", "URGENT", 0, ["H_worse_on_strain"])
case("urgent_headache_with_vomiting", "A headache with being sick: see a doctor today",
     answers(sick_vomiting=True), "RED_FLAG", "URGENT", 0, ["H_sick_vomiting"])
case("urgent_jaw_pain_eating_or_tender_scalp", "Jaw pain when eating, or a tender scalp (possible temporal arteritis): see a doctor today",
     answers(jaw_eating_scalp=True), "RED_FLAG", "URGENT", 0, ["H_jaw_eating_scalp"])
case("urgent_cannot_eat_or_drink", "Unable to eat or drink because of the pain: see a doctor today",
     answers(cannot_eat_drink=True), "RED_FLAG", "URGENT", 0, ["H_cannot_eat_drink"])
case("urgent_points_add_up", "Jaw locking, frequent severe headaches and clicking add up to urgent",
     answers(jaw_locking=True, frequent_severe=True, clicking=True), "RED_FLAG", "URGENT", 5,
     ["P_jaw_locking", "P_frequent_severe", "P_clicking"])
case("urgent_danger_outranks_missing", "An urgent sign stands even when another answer is missing",
     answers(drop=("regular",), cannot_eat_drink=True), "RED_FLAG", "URGENT", 0, ["H_cannot_eat_drink", "M_regular"])
case("input_invalid_string_boolean", "A yes/no answer saved as text fails closed",
     [*answers(drop=("seizure",)), {"questionId": "seizure", "type": "yesno", "value": "no", "state": "answered"}],
     "RED_FLAG", "URGENT", 0, ["INPUT_INVALID"])
case("input_invalid_calf_question", "A calf question is not part of the head bank and fails closed",
     [*answers(), {"questionId": "dvt_signs", "type": "yesno", "value": False, "state": "answered"}],
     "RED_FLAG", "URGENT", 0, ["INPUT_INVALID"])
case("input_invalid_choice", "A choice outside the options fails closed",
     answers(onset="bumped"), "RED_FLAG", "URGENT", 0, ["INPUT_INVALID"])

# ---- Clarification: Not sure never gives SAFE
case("missing_everything", "No answers at all: every always-asked question is missing",
     [], "CLARIFY", None, 0, [f"M_{q}" for q in R.questions if q in BASE])
case("unknown_sudden_severe_first", "Not sure about a sudden, extremely painful headache asks the fixed clarification",
     answers(sudden_severe=None), "CLARIFY", None, 0, ["U_sudden_severe"])
case("unknown_sudden_severe_persistent", "Still not sure about a sudden severe headache goes to the unclear screen",
     answers(sudden_severe="?!"), "CLARIFY", None, 0, ["U!_sudden_severe"])
case("unknown_stroke_signs_first", "Not sure about face weakness or trouble speaking asks the fixed clarification",
     answers(stroke_signs=None), "CLARIFY", None, 0, ["U_stroke_signs"])
case("unknown_stroke_signs_persistent", "Still not sure about face weakness or trouble speaking goes to the unclear screen",
     answers(stroke_signs="?!"), "CLARIFY", None, 0, ["U!_stroke_signs"])
case("unknown_rash_first", "Not sure about a non-fading rash asks the fixed clarification",
     answers(rash=None), "CLARIFY", None, 0, ["U_rash"])
case("unknown_vision_loss_first", "Not sure about loss of vision asks the fixed clarification",
     answers(vision_loss=None), "CLARIFY", None, 0, ["U_vision_loss"])
case("unknown_jaw_eating_scalp_first", "Not sure about jaw pain when eating or a tender scalp asks the fixed clarification",
     answers(jaw_eating_scalp=None), "CLARIFY", None, 0, ["U_jaw_eating_scalp"])
case("injury_opens_head_injury_questions", "A blow or fall opens the seven head-injury questions; missing ones block",
     answers(onset="injury"), "CLARIFY", None, 0,
     ["M_inj_conscious", "M_inj_mechanism", "M_inj_skull", "M_inj_senses", "M_inj_behaviour", "M_inj_111", "M_inj_weeks"])
case("unknown_onset_opens_injury_questions", "Not sure how it started asks the clarification and opens the injury questions",
     answers(onset=None, **{k: v for k, v in INJURY.items() if k != "onset"}), "CLARIFY", None, 0, ["U_onset"])
case("unknown_knocked_out_after_injury", "Not sure whether you were knocked out after an injury is never safe",
     answers(**{**INJURY, "inj_conscious": None}), "CLARIFY", None, 0, ["U_inj_conscious"])

# ---- Safe: Soon, then Routine
case("soon_jaw_locking", "Difficulty opening the mouth fully or jaw locking: see a doctor soon",
     answers(jaw_locking=True), "SAFE", "SOON", 2, ["P_jaw_locking"])
case("soon_frequent_severe_headaches", "Frequent, severe headaches: see a doctor soon",
     answers(frequent_severe=True), "SAFE", "SOON", 2, ["P_frequent_severe"])
case("soon_two_see_a_gp_signs", "A headache not getting better and regular headaches: two see-a-GP signs give soon",
     answers(not_improving=True, regular=True), "SAFE", "SOON", 2, ["P_not_improving", "P_regular"])
case("soon_uncertain_locking_with_clicking", "Not sure about jaw locking (half of 2) with clicking gives soon",
     answers(jaw_locking=None, clicking=True), "SAFE", "SOON", 2, ["P_clicking", "W_jaw_locking:1"])
case("routine_low_risk", "No danger signs: the full assessment can continue",
     answers(), "SAFE", "ROUTINE", 0, [])
case("routine_injury_negative", "A blow with none of the danger signs carries no points",
     answers(**INJURY), "SAFE", "ROUTINE", 0, [])
case("routine_clicking_only", "Clicking or popping of the jaw alone stays routine",
     answers(clicking=True), "SAFE", "ROUTINE", 1, ["P_clicking"])
case("routine_injury_lasting_weeks", "Head-injury symptoms lasting over 2 weeks alone stay routine",
     answers(**{**INJURY, "inj_weeks": True}), "SAFE", "ROUTINE", 1, ["P_inj_weeks"])
case("routine_context_answers", "The pain score, duration and side never change the result",
     answers(pain_score=9, duration=3, side="left"), "SAFE", "ROUTINE", 0, [])

if __name__ == "__main__":
    R.add_provisional_cases()
    R.write("build_head_cases.py")
