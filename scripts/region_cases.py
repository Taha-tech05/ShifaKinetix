"""Shared helpers for the per-region case builders (scripts/build_<region>_cases.py).

Expected outputs are stated by hand in each builder. Neither evaluator is imported
or run here; only the fixed text of each rule (reason, source, level, points) is
copied from the region's rule file. Synthetic cases only.
"""

import json
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
POLICY = "docs/gate-contract.md"
LABEL = "draft, awaiting clinician review"
REASONS = {
    "M": "Required safety answer is missing.",
    "U": "Safety answer is uncertain; ask the fixed clarification.",
    "U!": "Uncertainty persists after clarification; clinical review required.",
    "W": "Answer is uncertain; counted at half weight.",
    "INPUT_INVALID": "Invalid or conflicting answers; clinical review required.",
}


class Region:
    def __init__(self, region, base):
        self.region = region
        self.rules = {r["ruleId"]: r for r in self._load(f"gate_rules_{region}.json")["rules"]}
        self.questions = {q["questionId"]: q for q in self._load(f"questions_{region}.json")["questions"]}
        self.base = base  # the low-risk complete path
        # An always-asked yes/no question that a builder does not list yet (a newly added red flag) is answered No on the low-risk path.
        for qid, q in self.questions.items():
            if q["required"] and q["type"] == "yesno" and qid not in base:
                base[qid] = False
        self.cases: list[dict] = []

    @staticmethod
    def _load(name):
        return json.loads((ROOT / "shared" / name).read_text(encoding="utf-8"))

    def ans(self, question_id, value):
        """One saved answer. None means 'Not sure'; '?!' means 'Not sure' again after the clarification."""
        q = self.questions[question_id]
        if value in (None, "?!"):
            record = {"questionId": question_id, "type": q["type"], "value": None, "state": "unknown"}
            if value == "?!":
                record["clarificationAttempted"] = True
            return record
        return {"questionId": question_id, "type": q["type"], "value": value, "state": "answered"}

    def answers(self, drop=(), **changed):
        """The low-risk complete path, with changes. Keys are added in question-bank order."""
        values = {**self.base, **changed}
        return [self.ans(qid, values[qid]) for qid in self.questions if qid in values and qid not in drop]

    def fired(self, rule_id):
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
        rule = self.rules[rule_id]
        item = {"ruleId": rule_id, "matchedAnswers": [c["questionId"] for c in rule["all"]],
                "source": rule["source"], "reason": rule["description"]}
        if "level" in rule:
            item["level"] = rule["level"]
        else:
            item["points"] = rule["points"]
        return item

    def case(self, case_id, description, given, verdict, level, score, rule_ids):
        self.cases.append({
            "caseId": case_id, "description": description, "answers": given,
            "expectedVerdict": verdict, "expectedLevel": level, "expectedScore": score,
            "expectedOutput": {"verdict": verdict, "level": level, "score": score,
                               "firedRules": [self.fired(r) for r in rule_ids]},
            **({"mustNotBe": "SAFE"} if verdict != "SAFE" else {}),
            "source": POLICY, "label": LABEL,
        })

    def add_provisional_cases(self):
        """Two cases for every hard-stop question marked `provisional` (docs/provisional-until-doctor.md): Yes gives its level, Not sure asks the
        fixed clarification. Expected outputs are stated here from the rule file; neither evaluator is run."""
        for qid, q in self.questions.items():
            if "provisional" in q and q["tier"] == "weighted":
                rule = self.rules[f"P_{qid}"]
                points = rule["points"]
                half = points / 2
                half_text = str(int(half)) if half == int(half) else str(half)
                level = "SOON" if points >= 2 else "ROUTINE"
                self.case(f"provisional_{qid}", f"{q['wording']} adds {points} point(s) (provisional)",
                          self.answers(**{qid: True}), "SAFE", level, points, [f"P_{qid}"])
                self.case(f"provisional_{qid}_not_sure", f"Not sure about: {q['wording']} counts at half weight (provisional)",
                          self.answers(**{qid: None}), "SAFE", "SOON" if half >= 2 else "ROUTINE", half, [f"W_{qid}:{half_text}"])
                continue
            if "provisional" not in q or q["tier"] != "hardStop":
                continue
            rule_id = next(r["ruleId"] for r in self.rules.values() if r["all"][0]["questionId"] == qid)
            level = self.rules[rule_id]["level"]
            given = {}
            if q.get("askWhen"):
                given = {"onset": "injury"}
                for other_id, other in self.questions.items():
                    if other_id != qid and other.get("askWhen") == q["askWhen"] and other["type"] == "yesno":
                        given[other_id] = False
            word = "Emergency" if level == "EMERGENCY" else "Urgent"
            self.case(f"provisional_{qid}", f"{word}: {q['wording']} (provisional red flag, doctor to confirm)",
                      self.answers(**given, **{qid: True}), "RED_FLAG", level, 0, [rule_id])
            self.case(f"provisional_{qid}_not_sure", f"Not sure about: {q['wording']} asks the fixed clarification (provisional)",
                      self.answers(**given, **{qid: None}), "CLARIFY", None, 0, [f"U_{qid}"])

    def write(self, builder):
        self.cases.sort(key=lambda c: c["expectedVerdict"] != "RED_FLAG")  # danger first; the sort is stable
        out = {
            "schemaVersion": 2,
            "region": self.region,
            "label": LABEL,
            "note": f"Generated by scripts/{builder}. Expected outputs are stated by hand; edit that script, not this file.",
            "cases": self.cases,
        }
        path = ROOT / "shared" / f"gate_test_cases_{self.region}.json"
        path.write_text(json.dumps(out, indent=2, ensure_ascii=False) + "\n", encoding="utf-8")
        print(f"Wrote {len(self.cases)} {self.region} cases.")
