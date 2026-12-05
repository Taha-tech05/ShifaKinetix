"""Run the chest safety gate on DDXPlus synthetic patients who report chest pain (evaluation only).

DDXPlus (Fansi Tchango et al., NeurIPS 2022, CC-BY) is a SYNTHETIC set of patients with a known condition and a
severity from 1 (most severe) to 5. It is evaluation only (`server/app/rag/sources.py`): nothing here is turned into
search content, and no DDXPlus file is committed. Demo only, not for real patients.

What this checks: whether the deterministic gate (`server/app/gate.py`, the chest bank) escalates patients whose
DDXPlus condition is severe, when their DDXPlus answers are turned into chest safety answers. It is NOT a clinical
validation: the patients are simulated, and the mapping from DDXPlus questions to our questions (MAPPING below) was
written by the builder, is draft, awaiting clinician review, and covers only some questions.

Two ways of filling the questions that have no DDXPlus counterpart:
- `as_app`: they are "Not sure" (state unknown, value null), as the app stores them. Unknown on a danger question
  is never treated as safe, so these patients get CLARIFY at best.
- `unmapped_no`: they are answered "no". This is NOT how the app behaves; it shows what the mapped questions alone
  catch, so a severe patient who comes out SAFE here is a patient the mapped questions miss.

Only counts are printed: never a patient row.

Get the data (not in the repo): https://doi.org/10.6084/m9.figshare.20043374 (release_conditions.json,
release_evidences.json, release_test_patients.zip, unzipped). Then, from the repo root with the server installed:
    python scripts/evaluate_ddxplus_gate.py path/to/ddxplus_folder [--split test] [--json]
"""

from __future__ import annotations

import argparse
import json
import sys
from collections import Counter, defaultdict
from collections.abc import Callable, Iterable
from pathlib import Path
from typing import Any

SERVER = Path(__file__).resolve().parents[1] / "server"
sys.path.insert(0, str(SERVER))

from app.gate import BANKS, evaluate  # noqa: E402
from app.rag.loaders import load_ddxplus_cases  # noqa: E402

REGION = "chest"
MODES = ("as_app", "unmapped_no")

# DDXPlus pain locations (E_55, "Do you feel pain somewhere?") that count as chest pain.
CHEST_PAIN = {"V_29", "V_101", "V_55", "V_56", "V_159", "V_160", "V_170", "V_171"}  # lower/upper chest, side, breast, posterior wall
# Radiation targets (E_57) that match "your left or right arm, or your neck, jaw, stomach or back".
SPREADS_TO = {
    "V_30", "V_31", "V_177", "V_178", "V_27", "V_28", "V_78", "V_79", "V_45", "V_46",  # biceps, triceps, forearm, elbow
    "V_26", "V_53", "V_54", "V_38",  # back and side of the neck, cervical spine
    "V_121", "V_163", "V_118",  # jaw, under the jaw, chin
    "V_197", "V_187", "V_103", "V_104",  # epigastric, belly, hypochondrium
    "V_39", "V_40", "V_127", "V_128", "V_170", "V_171",  # thoracic and lumbar spine, scapula, posterior chest wall
}
# Swelling locations (E_152) on a leg.
LEG = {
    "V_51", "V_52", "V_92", "V_93", "V_47", "V_48", "V_119", "V_120", "V_172", "V_173", "V_34", "V_35", "V_23", "V_24",
    "V_72", "V_73", "V_43", "V_44", "V_149", "V_150", "V_164", "V_165", "V_97", "V_98", "V_131", "V_132", "V_133",
    "V_134", "V_135", "V_136", "V_144", "V_145", "V_105", "V_106",
}


class Patient:
    """One DDXPlus patient's evidences. In DDXPlus an evidence that is not listed was answered "no"."""

    def __init__(self, evidences: Iterable[str]):
        self.flags: set[str] = set()
        self.values: dict[str, set[str]] = defaultdict(set)
        for item in evidences:
            code, _, value = item.partition("_@_")
            if value:
                self.values[code].add(value)
            else:
                self.flags.add(code)

    def has(self, *codes: str) -> bool:
        return any(c in self.flags for c in codes)

    def any_value(self, code: str, wanted: set[str]) -> bool:
        return bool(self.values.get(code, set()) & wanted)


# questionId -> (DDXPlus evidences used, rule). A rule returns True/False, or None for "no DDXPlus counterpart, or
# DDXPlus says something weaker than the question asks". Builder-made, draft, awaiting clinician review.
Rule = Callable[[Patient], "bool | None"]
MAPPING: dict[str, tuple[str, Rule]] = {
    "chest": ("E_54 = heavy", lambda p: p.any_value("E_54", {"V_183"})),
    "breathing": ("E_66", lambda p: p.has("E_66")),
    "sudden_pressure": ("none (DDXPlus onset speed E_59 is a 0-10 scale with no agreed cut-off)", lambda p: None),
    "spreads": ("E_57 = an arm, the neck, jaw, upper tummy or back", lambda p: p.any_value("E_57", SPREADS_TO)),
    "sweaty_sick": ("E_50, E_148, E_76, E_82 or E_66", lambda p: p.has("E_50", "E_148", "E_76", "E_82", "E_66")),
    "pe_signs": ("E_155 or E_45", lambda p: p.has("E_155", "E_45")),
    "tearing": ("none", lambda p: None),
    "trauma": ("none (E_185 is a head injury at any time)", lambda p: None),
    "pneumothorax_signs": ("none (DDXPlus does not say whether the pain and the breathlessness started suddenly)", lambda p: None),
    "pe_leg_signs": ("E_151 with E_152 = a leg", lambda p: p.has("E_151") and p.any_value("E_152", LEG)),
    # E_176 ("previously, or currently") does not say the weakness is new, so it gives unknown, not yes.
    "new_neuro": ("E_84 or E_157; E_176 alone gives unknown",
                  lambda p: True if p.has("E_84", "E_157") else (None if p.has("E_176") else False)),
    "limb_cold": ("none", lambda p: None),
    "comes_goes": ("none", lambda p: None),
    "worried": ("none", lambda p: None),
    "persistent": ("none", lambda p: None),
    "chest_infection": ("E_77 or E_91 (DDXPlus asks about any fever, not a high one)", lambda p: p.has("E_77", "E_91")),
    "rash": ("none", lambda p: None),
    "history_serious": ("E_34, E_37, E_2 or E_20", lambda p: p.has("E_34", "E_37", "E_2", "E_20")),
    "weight_loss": ("E_162", lambda p: p.has("E_162")),
}


def has_chest_pain(p: Patient) -> bool:
    return p.has("E_53") and p.any_value("E_55", CHEST_PAIN)


def answers_for(p: Patient, mode: str) -> list[dict[str, Any]]:
    """The chest answers for one patient. Every required question is answered; none is ever defaulted to "no" in
    `as_app`."""
    if mode not in MODES:
        raise ValueError(f"mode must be one of {MODES}")
    out = []
    for q in BANKS[REGION].questions:
        qid = q["questionId"]
        if qid == "pain_score":
            score = next(iter(p.values.get("E_56", ())), None)
            if score is not None:
                out.append({"questionId": qid, "type": "number", "value": int(score), "state": "answered"})
            continue
        if not q.get("required"):
            continue
        value = MAPPING[qid][1](p)
        if value is None and mode == "unmapped_no":
            value = False
        if value is None:
            out.append({"questionId": qid, "type": q["type"], "value": None, "state": "unknown"})
        else:
            out.append({"questionId": qid, "type": q["type"], "value": bool(value), "state": "answered"})
    return out


def severities(conditions_path: Path) -> dict[str, int]:
    conditions = json.loads(conditions_path.read_text(encoding="utf-8"))
    out: dict[str, int] = {}
    for key, c in conditions.items():
        for name in (key, c.get("cond-name-eng"), c.get("condition_name")):
            if name:
                out[name] = int(c["severity"])
    return out


def run(cases: list[dict[str, Any]], severity_of: dict[str, int]) -> dict[str, Any]:
    result: dict[str, Any] = {"patients": len(cases), "chestPain": 0, "unknownSeverity": 0, "modes": {}}
    chest = [(c, Patient(c["evidences"])) for c in cases]
    chest = [(c, p) for c, p in chest if has_chest_pain(p)]
    result["chestPain"] = len(chest)
    for mode in MODES:
        by_group: dict[str, Counter] = defaultdict(Counter)
        by_condition: dict[str, Counter] = defaultdict(Counter)
        severe_rules: Counter = Counter()
        unknown = 0
        for case, patient in chest:
            sev = severity_of.get(case["truth"])
            if sev is None:
                unknown += 1
                continue
            outcome = evaluate(answers_for(patient, mode), BANKS[REGION])
            verdict = outcome["verdict"]
            group = "severe (1-2)" if sev <= 2 else "less severe (3-5)"
            by_group[group][verdict] += 1
            by_condition[f"{case['truth']} (severity {sev})"][verdict] += 1
            if sev <= 2 and verdict == "RED_FLAG":
                severe_rules.update(r["ruleId"] for r in outcome["firedRules"] if "level" in r)
        result["unknownSeverity"] = unknown
        result["modes"][mode] = {
            "byGroup": {g: dict(c) for g, c in sorted(by_group.items())},
            "byCondition": {k: dict(c) for k, c in sorted(by_condition.items())},
            "hardStopsOnSevereRedFlags": dict(severe_rules.most_common()),
        }
    return result


def _pct(n: int, total: int) -> str:
    return f"{n} ({100 * n / total:.1f}%)" if total else "0"


def markdown(result: dict[str, Any], split: str) -> str:
    lines = [f"DDXPlus {split} split: {result['patients']} patients, {result['chestPain']} with chest pain "
             f"({result['unknownSeverity']} with a condition missing from the severity list, left out).", ""]
    for mode, data in result["modes"].items():
        lines += [f"### Mode `{mode}`", "", "| Group | Patients | RED_FLAG | CLARIFY | SAFE |", "|---|---|---|---|---|"]
        for group, c in data["byGroup"].items():
            total = sum(c.values())
            lines.append(f"| {group} | {total} | " + " | ".join(_pct(c.get(v, 0), total) for v in ("RED_FLAG", "CLARIFY", "SAFE")) + " |")
        lines += ["", "| Condition | Patients | RED_FLAG | CLARIFY | SAFE |", "|---|---|---|---|---|"]
        for cond, c in data["byCondition"].items():
            total = sum(c.values())
            lines.append(f"| {cond} | {total} | " + " | ".join(_pct(c.get(v, 0), total) for v in ("RED_FLAG", "CLARIFY", "SAFE")) + " |")
        fired = ", ".join(f"`{k}` {v}" for k, v in data["hardStopsOnSevereRedFlags"].items()) or "none"
        lines += ["", f"Hard stops that fired for severe patients escalated: {fired}", ""]
    return "\n".join(lines)


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    parser.add_argument("folder", type=Path, help="folder with release_conditions.json and the unzipped patient CSV")
    parser.add_argument("--split", default="test", choices=("test", "validate", "train"))
    parser.add_argument("--json", action="store_true", help="print JSON instead of Markdown")
    args = parser.parse_args(argv)
    patients = args.folder / f"release_{args.split}_patients"
    if patients.is_dir():  # some unzip tools make a folder holding the CSV
        patients = next(patients.iterdir())
    if not patients.is_file():
        parser.error(f"{patients} not found; download and unzip release_{args.split}_patients.zip first")
    result = run(load_ddxplus_cases(patients), severities(args.folder / "release_conditions.json"))
    print(json.dumps(result, indent=2) if args.json else markdown(result, args.split))
    return 0


if __name__ == "__main__":
    sys.exit(main())
