"""Writes shared/gate_test_cases_knee.json (gate contract v2, knee bank knee-1).

Expected verdicts, care levels, scores and fired rule ids are stated by hand in
this file from docs/gate-contract.md and the knee rule file. Neither evaluator is
imported or run, so the fixtures stay independent of both implementations. Only
the fixed text of each rule (reason, source, level, points) is copied from the
shared rule file. Synthetic cases only. Danger cases come first.

Run from the repository root: python scripts/build_knee_cases.py
"""

import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
from region_cases import Region  # noqa: E402

# The low-risk complete path: the 10 always-asked knee questions.
BASE = {"chest": False, "breathing": False, "onset": "gradual", "weight_bearing": False, "bend": False,
        "mechanical": "none", "shape": False, "inflammation": False, "calf": False, "pain_score": 3}
# After an injury the three Ottawa questions and the two NHS injury questions (numbness, skin colour) are asked too.
INJURY = {"onset": "injury", "ottawa_age": False, "fibula_tender": False, "patella_tender": False,
          "numb_injury": False, "colour_injury": False}
R = Region("knee", BASE)
answers, case = R.answers, R.case

INFL = {"inflammation": True, "swelling": "none", "redness": False, "fever": False}

# ---- Emergency and urgent first
case("emergency_chest", "Chest pressure with knee pain: call emergency help",
     answers(chest=True), "RED_FLAG", "EMERGENCY", 0, ["E_chest"])
case("emergency_breathing_with_calf", "Short of breath with a swollen, throbbing calf: call emergency help (NHS DVT 999 advice)",
     answers(breathing=True, calf=True), "RED_FLAG", "EMERGENCY", 0, ["E_breathing", "H_calf"])
case("emergency_numb_after_injury", "Numbness or tingling in the leg after an injury: go to A&E (NHS sprains 999 advice)",
     answers(**{**INJURY, "numb_injury": True}), "RED_FLAG", "EMERGENCY", 0, ["E_numb_injury"])
case("emergency_cold_foot_after_injury", "Blue, grey or cold skin on the leg after an injury: go to A&E (NHS sprains 999 advice)",
     answers(**{**INJURY, "colour_injury": True}), "RED_FLAG", "EMERGENCY", 0, ["E_colour_injury"])
case("urgent_cannot_bear_weight", "Cannot take 4 steps on the leg: see a doctor today",
     answers(weight_bearing=True), "RED_FLAG", "URGENT", 0, ["H_weight_bearing"])
case("urgent_cannot_bend", "Cannot bend the knee to a right angle: see a doctor today",
     answers(bend=True), "RED_FLAG", "URGENT", 0, ["H_bend"])
case("urgent_locked", "Knee locked and cannot be straightened: see a doctor today",
     answers(mechanical="locks"), "RED_FLAG", "URGENT", 0, ["H_locked"])
case("urgent_changed_shape", "Knee has changed shape: see a doctor today",
     answers(shape=True), "RED_FLAG", "URGENT", 0, ["H_shape"])
case("urgent_ottawa_age", "Injury at age 55 or older: Ottawa Knee Rule, see a doctor today",
     answers(**{**INJURY, "ottawa_age": True}), "RED_FLAG", "URGENT", 0, ["H_ottawa_age"])
case("urgent_ottawa_fibula", "Injury with a very sore fibula head: Ottawa Knee Rule, see a doctor today",
     answers(**{**INJURY, "fibula_tender": True}), "RED_FLAG", "URGENT", 0, ["H_ottawa_fibula"])
case("urgent_ottawa_patella", "Injury with a very sore kneecap: Ottawa Knee Rule, see a doctor today",
     answers(**{**INJURY, "patella_tender": True}), "RED_FLAG", "URGENT", 0, ["H_ottawa_patella"])
case("urgent_badly_swollen", "Badly swollen knee: see a doctor today",
     answers(**{**INFL, "swelling": "severe"}), "RED_FLAG", "URGENT", 0, ["H_swelling_severe"])
case("urgent_fever_red_knee", "Fever with a red, hot knee (possible infection): see a doctor today",
     answers(**{**INFL, "redness": True, "fever": True, "infection_risk": False}), "RED_FLAG", "URGENT", 3,
     ["H_fever_redness", "P_fever", "P_redness"])
case("urgent_infection_risk_red_knee", "Recent knee injection with a red knee: see a doctor today",
     answers(**{**INFL, "redness": True, "infection_risk": True}), "RED_FLAG", "URGENT", 1,
     ["H_infection_risk_redness", "P_redness"])
case("urgent_calf_dvt", "Swollen, throbbing calf on one side (possible DVT): see a doctor today",
     answers(calf=True), "RED_FLAG", "URGENT", 0, ["H_calf"])
case("urgent_points_add_up", "Knee gives way and very bad pain: two signs add up to urgent",
     answers(mechanical="gives_way", pain_score=9), "RED_FLAG", "URGENT", 4, ["P_gives_way", "P_pain_very_bad"])
case("urgent_danger_outranks_missing", "A hard stop stands even when other answers are missing",
     answers(drop=("calf", "pain_score"), weight_bearing=True), "RED_FLAG", "URGENT", 0,
     ["H_weight_bearing", "M_calf", "M_pain_score"])
case("input_invalid_string_boolean", "A yes/no answer saved as text fails closed",
     [*answers(drop=("chest",)), {"questionId": "chest", "type": "yesno", "value": "no", "state": "answered"}],
     "RED_FLAG", "URGENT", 0, ["INPUT_INVALID"])
case("input_invalid_shoulder_question", "A shoulder question is not part of the knee bank and fails closed",
     [*answers(), {"questionId": "sensation", "type": "yesno", "value": False, "state": "answered"}],
     "RED_FLAG", "URGENT", 0, ["INPUT_INVALID"])
case("input_invalid_choice", "A choice outside the options fails closed",
     answers(mechanical="sometimes"), "RED_FLAG", "URGENT", 0, ["INPUT_INVALID"])

# ---- Clarification: Not sure never gives SAFE
case("missing_everything", "No answers at all: every always-asked question is missing",
     [], "CLARIFY", None, 0, [f"M_{q}" for q in R.questions if q in BASE])
case("unknown_weight_bearing_first", "Not sure about walking 4 steps asks the fixed clarification",
     answers(weight_bearing=None), "CLARIFY", None, 0, ["U_weight_bearing"])
case("unknown_weight_bearing_persistent", "Still not sure after the clarification goes to the unclear screen",
     answers(weight_bearing="?!"), "CLARIFY", None, 0, ["U!_weight_bearing"])
case("unknown_calf_persistent", "Still not sure about the calf after the clarification goes to the unclear screen",
     answers(calf="?!"), "CLARIFY", None, 0, ["U!_calf"])
case("unknown_onset_clarifies", "Not sure whether there was an injury asks the clarification and opens the Ottawa questions",
     answers(onset=None, ottawa_age=False, fibula_tender=False, patella_tender=False, numb_injury=False, colour_injury=False),
     "CLARIFY", None, 0, ["U_onset"])
case("injury_asks_ottawa", "An injury opens the three Ottawa questions and the two NHS injury questions; missing ones block",
     answers(onset="injury"), "CLARIFY", None, 0,
     ["M_ottawa_age", "M_fibula_tender", "M_patella_tender", "M_numb_injury", "M_colour_injury"])
case("unknown_numb_after_injury", "Not sure about numbness after an injury asks the fixed clarification",
     answers(**{**INJURY, "numb_injury": None}), "CLARIFY", None, 0, ["U_numb_injury"])
case("unknown_fibula_tender", "Not sure whether the fibula head is sore after an injury is never safe",
     answers(**{**INJURY, "fibula_tender": None}), "CLARIFY", None, 0, ["U_fibula_tender"])
case("gateway_yes_opens_details", "Swollen, red or feverish opens its detail questions; missing ones block",
     answers(inflammation=True), "CLARIFY", None, 0, ["M_swelling", "M_redness", "M_fever"])
case("redness_asks_infection_risk", "A red knee opens the infection-risk question",
     answers(**{**INFL, "redness": True}), "CLARIFY", None, 1, ["P_redness", "M_infection_risk"])

# ---- Safe: Soon, then Routine
case("soon_gives_way", "The knee gives way: see a doctor soon",
     answers(mechanical="gives_way"), "SAFE", "SOON", 2, ["P_gives_way"])
case("soon_clicks_painful", "Painful clicking: see a doctor soon",
     answers(mechanical="clicks_painful"), "SAFE", "SOON", 2, ["P_clicks_painful"])
case("soon_very_bad_pain", "Very bad pain alone: see a doctor soon",
     answers(pain_score=8), "SAFE", "SOON", 2, ["P_pain_very_bad"])
case("soon_fever_only", "Feeling feverish alone: see a doctor soon",
     answers(**{**INFL, "fever": True}), "SAFE", "SOON", 2, ["P_fever"])
case("soon_uncertain_fever_and_mild_swelling", "Not sure about fever (half of 2) and a little swelling add up to soon",
     answers(**{**INFL, "swelling": "mild", "fever": None}), "SAFE", "SOON", 2, ["P_swelling_mild", "W_fever:1"])
case("routine_low_risk", "No danger signs: the full assessment can continue",
     answers(), "SAFE", "ROUTINE", 0, [])
case("routine_injury_negative_ottawa", "An injury with every Ottawa finding negative carries no points",
     answers(**INJURY), "SAFE", "ROUTINE", 0, [])
case("routine_one_minor_sign", "Strong pain (6 out of 10) alone stays routine",
     answers(pain_score=6), "SAFE", "ROUTINE", 1, ["P_pain_moderate"])
case("routine_context_answers", "Duration and side never change the result",
     answers(duration=30, side="both"), "SAFE", "ROUTINE", 0, [])


if __name__ == "__main__":
    R.add_provisional_cases()
    R.write("build_knee_cases.py")
