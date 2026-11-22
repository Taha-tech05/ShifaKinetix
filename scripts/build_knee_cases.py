"""Writes shared/gate_test_cases_knee.json (gate contract v2, knee bank knee-1).

Expected verdicts, care levels, scores and fired rule ids are stated by hand in
this file from docs/gate-contract.md and the knee rule file. Neither evaluator is
imported or run, so the fixtures stay independent of both implementations. Only
the fixed text of each rule (reason, source, level, points) is copied from the
shared rule file. Synthetic cases only. Danger cases come first.

Run from the repository root: python scripts/build_knee_cases.py
"""

import json
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
RULES = {r["ruleId"]: r for r in json.loads((ROOT / "shared/gate_rules_knee.json").read_text(encoding="utf-8"))["rules"]}
QUESTIONS = {q["questionId"]: q for q in json.loads((ROOT / "shared/questions_knee.json").read_text(encoding="utf-8"))["questions"]}
POLICY = "docs/gate-contract.md"
LABEL = "draft, awaiting clinician review"
REASONS = {
    "M": "Required safety answer is missing.",
    "U": "Safety answer is uncertain; ask the fixed clarification.",
    "U!": "Uncertainty persists after clarification; clinical review required.",
    "W": "Answer is uncertain; counted at half weight.",
    "INPUT_INVALID": "Invalid or conflicting answers; clinical review required.",
}
CASES: list[dict] = []


def ans(question_id, value):
    """One saved answer. value None means 'Not sure'; '?!' means 'Not sure' again after the clarification."""
    q = QUESTIONS[question_id]
    if value in (None, "?!"):
        record = {"questionId": question_id, "type": q["type"], "value": None, "state": "unknown"}
        if value == "?!":
            record["clarificationAttempted"] = True
        return record
    return {"questionId": question_id, "type": q["type"], "value": value, "state": "answered"}


# The low-risk complete path: the 10 always-asked knee questions.
BASE = {"chest": False, "breathing": False, "onset": "gradual", "weight_bearing": False, "bend": False,
        "mechanical": "none", "shape": False, "inflammation": False, "calf": False, "pain_score": 3}
# After an injury the three Ottawa questions are asked too.
INJURY = {"onset": "injury", "ottawa_age": False, "fibula_tender": False, "patella_tender": False}


def answers(drop=(), **changed):
    """The low-risk complete path, with changes. Keys are added in question-bank order."""
    values = {**BASE, **changed}
    return [ans(qid, values[qid]) for qid in QUESTIONS if qid in values and qid not in drop]


def fired(rule_id):
    """Expected fired-rule entry. M_x, U_x (first 'Not sure'), U!_x (after clarification), W_x:points."""
    if rule_id == "INPUT_INVALID":
        return {"ruleId": rule_id, "matchedAnswers": [], "source": POLICY, "reason": REASONS[rule_id]}
    if rule_id.startswith("W_"):
        qid, points = rule_id[2:].split(":")
        return {"ruleId": f"W_{qid}", "matchedAnswers": [qid], "source": POLICY, "reason": REASONS["W"],
                "points": float(points) if "." in points else int(points)}
    for prefix in ("U!", "M", "U"):
        if rule_id.startswith(prefix + "_"):
            qid = rule_id[len(prefix) + 1:]
            return {"ruleId": f"{prefix[0]}_{qid}", "matchedAnswers": [qid], "source": POLICY, "reason": REASONS[prefix]}
    rule = RULES[rule_id]
    item = {"ruleId": rule_id, "matchedAnswers": [c["questionId"] for c in rule["all"]],
            "source": rule["source"], "reason": rule["description"]}
    if "level" in rule:
        item["level"] = rule["level"]
    else:
        item["points"] = rule["points"]
    return item


def case(case_id, description, given, verdict, level, score, rule_ids):
    CASES.append({
        "caseId": case_id, "description": description, "answers": given,
        "expectedVerdict": verdict, "expectedLevel": level, "expectedScore": score,
        "expectedOutput": {"verdict": verdict, "level": level, "score": score, "firedRules": [fired(r) for r in rule_ids]},
        **({"mustNotBe": "SAFE"} if verdict != "SAFE" else {}),
        "source": POLICY, "label": LABEL,
    })


INFL = {"inflammation": True, "swelling": "none", "redness": False, "fever": False}

# ---- Emergency and urgent first
case("emergency_chest", "Chest pressure with knee pain: call emergency help",
     answers(chest=True), "RED_FLAG", "EMERGENCY", 0, ["E_chest"])
case("emergency_breathing_with_calf", "Short of breath with a swollen, throbbing calf: call emergency help (NHS DVT 999 advice)",
     answers(breathing=True, calf=True), "RED_FLAG", "EMERGENCY", 0, ["E_breathing", "H_calf"])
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
     [], "CLARIFY", None, 0, [f"M_{q}" for q in BASE])
case("unknown_weight_bearing_first", "Not sure about walking 4 steps asks the fixed clarification",
     answers(weight_bearing=None), "CLARIFY", None, 0, ["U_weight_bearing"])
case("unknown_weight_bearing_persistent", "Still not sure after the clarification goes to the unclear screen",
     answers(weight_bearing="?!"), "CLARIFY", None, 0, ["U!_weight_bearing"])
case("unknown_calf_persistent", "Still not sure about the calf after the clarification goes to the unclear screen",
     answers(calf="?!"), "CLARIFY", None, 0, ["U!_calf"])
case("unknown_onset_clarifies", "Not sure whether there was an injury asks the clarification and opens the Ottawa questions",
     answers(onset=None, ottawa_age=False, fibula_tender=False, patella_tender=False), "CLARIFY", None, 0, ["U_onset"])
case("injury_asks_ottawa", "An injury opens the three Ottawa questions; missing ones block",
     answers(onset="injury"), "CLARIFY", None, 0, ["M_ottawa_age", "M_fibula_tender", "M_patella_tender"])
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


def main():
    out = {
        "schemaVersion": 2,
        "region": "knee",
        "label": LABEL,
        "note": "Generated by scripts/build_knee_cases.py. Expected outputs are stated by hand; edit that script, not this file.",
        "cases": CASES,
    }
    (ROOT / "shared/gate_test_cases_knee.json").write_text(json.dumps(out, indent=2, ensure_ascii=False) + "\n", encoding="utf-8")
    print(f"Wrote {len(CASES)} cases.")


if __name__ == "__main__":
    main()
