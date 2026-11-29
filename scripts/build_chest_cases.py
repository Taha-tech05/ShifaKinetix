"""Writes shared/gate_test_cases_chest.json (gate contract v2, chest wall bank chest-1).

Expected verdicts, care levels, scores and fired rule ids are stated by hand here
from docs/gate-contract.md and the chest rule file. Neither evaluator is run.
Synthetic cases only. Danger cases come first. Chest pain can come from the heart
or lungs, so every NHS 999 sign is an EMERGENCY hard stop in this region.

Run from the repository root: python scripts/build_chest_cases.py
"""

import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
from region_cases import Region  # noqa: E402

# The low-risk complete path: the always-asked chest questions (`chest` and `breathing` come from the shared universal block).
BASE = {"chest": False, "sudden_pressure": False, "spreads": False, "sweaty_sick": False, "breathing": False, "pe_signs": False,
        "tearing": False, "comes_goes": False, "worried": False, "persistent": False, "chest_infection": False,
        "rash": False}
R = Region("chest", BASE)
answers, case = R.answers, R.case

# ---- Emergency first: every NHS 999 chest sign
case("emergency_chest_pressure", "Chest pressure or tightness now (shared universal question): call emergency help",
     answers(chest=True), "RED_FLAG", "EMERGENCY", 0, ["E_chest"])
case("emergency_chest_pressure_without_sudden_start", "Chest tightness now is an emergency even when the pain did not start suddenly",
     answers(chest=True, comes_goes=True), "RED_FLAG", "EMERGENCY", 1, ["E_chest", "P_comes_goes"])
case("emergency_sudden_pressure", "Sudden chest pain like squeezing, pressure or burning that does not go away: call emergency help",
     answers(sudden_pressure=True), "RED_FLAG", "EMERGENCY", 0, ["E_sudden_pressure"])
case("emergency_spreads_to_arm_or_jaw", "Chest pain that spreads to the arm, neck, jaw, stomach or back: call emergency help",
     answers(spreads=True), "RED_FLAG", "EMERGENCY", 0, ["E_spreads"])
case("emergency_sweaty_sick_breathless", "Chest pain with sweating, sickness, light-headedness or shortness of breath: call emergency help",
     answers(sweaty_sick=True), "RED_FLAG", "EMERGENCY", 0, ["E_sweaty_sick"])
case("emergency_difficulty_breathing", "Chest pain with difficulty breathing (possible pulmonary embolism): call emergency help",
     answers(breathing=True), "RED_FLAG", "EMERGENCY", 0, ["E_breathing"])
case("emergency_fast_heartbeat_or_blood", "Chest pain with a fast heartbeat or coughing up blood: call emergency help",
     answers(pe_signs=True), "RED_FLAG", "EMERGENCY", 0, ["E_pe_signs"])
case("emergency_tearing_pain", "Sudden tearing chest or back pain with breathlessness or problems walking, seeing or speaking: call emergency help",
     answers(tearing=True), "RED_FLAG", "EMERGENCY", 0, ["E_tearing"])
case("emergency_outranks_points", "An emergency sign stays emergency whatever the points",
     answers(sudden_pressure=True, persistent=True, chest_infection=True), "RED_FLAG", "EMERGENCY", 4,
     ["E_sudden_pressure", "P_persistent", "P_chest_infection"])
case("emergency_several_signs_together", "Several 999 signs together are still one emergency",
     answers(sudden_pressure=True, spreads=True, sweaty_sick=True), "RED_FLAG", "EMERGENCY", 0,
     ["E_sudden_pressure", "E_spreads", "E_sweaty_sick"])
case("emergency_danger_outranks_missing", "A 999 sign stands even when other answers are missing",
     answers(drop=("rash", "worried"), spreads=True), "RED_FLAG", "EMERGENCY", 0, ["E_spreads", "M_worried", "M_rash"])
case("urgent_points_add_up", "Pain that has not gone away, with a chest-infection sign and a worry add up to urgent",
     answers(persistent=True, chest_infection=True), "RED_FLAG", "URGENT", 4, ["P_persistent", "P_chest_infection"])
case("input_invalid_string_boolean", "A yes/no answer saved as text fails closed",
     [*answers(drop=("breathing",)), {"questionId": "breathing", "type": "yesno", "value": "no", "state": "answered"}],
     "RED_FLAG", "URGENT", 0, ["INPUT_INVALID"])
case("input_invalid_wrist_question", "A wrist question is not part of the chest bank and fails closed",
     [*answers(), {"questionId": "lost_feeling", "type": "yesno", "value": False, "state": "answered"}],
     "RED_FLAG", "URGENT", 0, ["INPUT_INVALID"])
case("input_invalid_number", "A pain score saved as text fails closed",
     [*answers(), {"questionId": "pain_score", "type": "number", "value": "high", "state": "answered"}],
     "RED_FLAG", "URGENT", 0, ["INPUT_INVALID"])

# ---- Clarification: Not sure never gives SAFE
case("missing_everything", "No answers at all: every always-asked question is missing",
     [], "CLARIFY", None, 0, [f"M_{q}" for q in R.questions if q in BASE])
case("unknown_chest_first", "Not sure about chest pressure or tightness asks the fixed clarification",
     answers(chest=None), "CLARIFY", None, 0, ["U_chest"])
case("unknown_chest_persistent", "Still not sure about chest pressure goes to the unclear screen",
     answers(chest="?!"), "CLARIFY", None, 0, ["U!_chest"])
case("unknown_sudden_pressure_first", "Not sure about sudden pressure or squeezing asks the fixed clarification",
     answers(sudden_pressure=None), "CLARIFY", None, 0, ["U_sudden_pressure"])
case("unknown_sudden_pressure_persistent", "Still not sure about sudden pressure goes to the unclear screen",
     answers(sudden_pressure="?!"), "CLARIFY", None, 0, ["U!_sudden_pressure"])
case("unknown_spreads_persistent", "Still not sure whether the pain spreads goes to the unclear screen",
     answers(spreads="?!"), "CLARIFY", None, 0, ["U!_spreads"])
case("unknown_sweaty_sick_first", "Not sure about sweating or breathlessness with the pain asks the fixed clarification",
     answers(sweaty_sick=None), "CLARIFY", None, 0, ["U_sweaty_sick"])
case("unknown_tearing_first", "Not sure about a tearing pain asks the fixed clarification",
     answers(tearing=None), "CLARIFY", None, 0, ["U_tearing"])
case("unknown_fast_heartbeat_first", "Not sure about a fast heartbeat or coughing blood asks the fixed clarification",
     answers(pe_signs=None), "CLARIFY", None, 0, ["U_pe_signs"])

# ---- Safe: Soon, then Routine (the app still advises a doctor; see narrowing_chest.json)
case("soon_pain_has_not_gone_away", "Unexplained chest pain that has not gone away: see a doctor soon",
     answers(persistent=True), "SAFE", "SOON", 2, ["P_persistent"])
case("soon_chest_infection_signs", "Coughing yellow or green mucus or a high temperature: see a doctor soon",
     answers(chest_infection=True), "SAFE", "SOON", 2, ["P_chest_infection"])
case("soon_comes_and_goes_and_worried", "Pain that comes and goes and a worry about it: two see-a-GP signs give soon",
     answers(comes_goes=True, worried=True), "SAFE", "SOON", 2, ["P_comes_goes", "P_worried"])
case("soon_uncertain_persistent_with_comes_goes", "Not sure whether it has gone away (half of 2) with pain that comes and goes gives soon",
     answers(persistent=None, comes_goes=True), "SAFE", "SOON", 2, ["P_comes_goes", "W_persistent:1"])
case("routine_low_risk", "No danger signs; the muscles of the chest wall are still routed to a doctor, not narrowed",
     answers(), "SAFE", "ROUTINE", 0, [])
case("routine_comes_and_goes_only", "Pain that comes and goes alone stays routine",
     answers(comes_goes=True), "SAFE", "ROUTINE", 1, ["P_comes_goes"])
case("routine_blistering_rash_only", "A tingling, blistering rash alone stays routine in the gate",
     answers(rash=True), "SAFE", "ROUTINE", 1, ["P_rash"])
case("routine_context_answers", "The pain score, duration and side never change the result",
     answers(pain_score=9, duration=2, side="middle"), "SAFE", "ROUTINE", 0, [])

if __name__ == "__main__":
    R.add_provisional_cases()
    R.write("build_chest_cases.py")
