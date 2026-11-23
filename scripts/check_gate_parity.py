"""A-owned cross-language contract test; C owns server/app/gate.py."""

import json
from pathlib import Path
import subprocess
import sys

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "server"))
from app.gate import BANKS, evaluate, evaluate_region  # noqa: E402
from app.session_gate import evaluate_session_gate  # noqa: E402


def case_file(region):
    return ROOT / "shared" / ("gate_test_cases.json" if region == "shoulder" else f"gate_test_cases_{region}.json")


def check(region):
    cases = json.loads(case_file(region).read_text(encoding="utf-8"))["cases"]
    result = subprocess.run(
        ["node", str(ROOT / "mobile/scripts/export-gate.cjs"), region],
        check=True, capture_output=True, text=True,
    )
    mobile = {item["caseId"]: item["output"] for item in json.loads(result.stdout)}
    failures = []
    for case in cases:
        try:
            server = evaluate(case["answers"], BANKS[region])
            if mobile[case["caseId"]] != case["expectedOutput"]:
                failures.append(f"{region}/{case['caseId']}: TypeScript differs from expected output")
            if server != case["expectedOutput"]:
                failures.append(f"{region}/{case['caseId']}: Python differs from expected output")
            if server != mobile[case["caseId"]]:
                failures.append(f"{region}/{case['caseId']}: Python/TypeScript mismatch")
        except Exception as error:
            failures.append(f"{region}/{case['caseId']}: Python raised {type(error).__name__}: {error}")
    return len(cases), failures


def check_session(region):
    """The session gate, with no app evidence, must give the gate's own output for every case, in both languages."""
    cases = json.loads(case_file(region).read_text(encoding="utf-8"))["cases"]
    # The session layer drops question ids that are not in the bank (only the plain gate calls them invalid), so cases
    # that are about malformed ids are left out; every other case must agree.
    cases = [c for c in cases if all(r["ruleId"] != "INPUT_INVALID" for r in c["expectedOutput"]["firedRules"])]
    result = subprocess.run(
        ["node", str(ROOT / "mobile/scripts/export-gate.cjs"), "--session", region],
        check=True, capture_output=True, text=True,
    )
    mobile = {item["caseId"]: item["output"] for item in json.loads(result.stdout)}
    failures = []
    for case in cases:
        server = evaluate_session_gate(case["answers"], [], (), region)
        if mobile[case["caseId"]] != case["expectedOutput"]:
            failures.append(f"{region}/{case['caseId']}: TypeScript session gate differs from the gate")
        if server != case["expectedOutput"]:
            failures.append(f"{region}/{case['caseId']}: Python session gate differs from the gate")
    return failures


# Regions that must fail closed in BOTH languages: never SAFE, never the shoulder bank.
UNREGISTERED = ["hand", "", " knee", "KNEE", "knee_left", "constructor", "__proto__", "toString", "hasOwnProperty", None, 5, True]


def check_unsupported():
    result = subprocess.run(
        ["node", str(ROOT / "mobile/scripts/export-gate.cjs"), "--unsupported", json.dumps(UNREGISTERED)],
        check=True, capture_output=True, text=True,
    )
    mobile = json.loads(result.stdout)
    shoulder = json.loads(case_file("shoulder").read_text(encoding="utf-8"))["cases"]
    answers = next(c for c in shoulder if c["caseId"] == "routine_low_risk")["answers"]
    failures = []
    for region, item in zip(UNREGISTERED, mobile, strict=True):
        server = {"gate": evaluate_region(answers, region), "session": evaluate_session_gate(answers, [], (), region)}
        for name in ("gate", "session"):
            if item[name] != server[name]:
                failures.append(f"region {region!r} ({name}): Python/TypeScript mismatch")
            if server[name]["verdict"] == "SAFE" or server[name]["firedRules"][0]["ruleId"] != "REGION_UNSUPPORTED":
                failures.append(f"region {region!r} ({name}): did not fail closed")
    return failures


def main():
    failures, counts = [], []
    for region in BANKS:
        n, region_failures = check(region)
        counts.append(f"{region} {n}")
        failures += region_failures
        failures += check_session(region)
    failures += check_unsupported()
    if failures:
        print("Gate parity FAILED. Implement docs/gate-contract.md before merging.")
        print("\n".join(failures[:8]))
        print(f"{len(failures)} discrepancies ({', '.join(counts)} cases).")
        return 1
    print(f"Gate parity passed: complete outputs match ({', '.join(counts)} cases), session gate agrees, "
          f"{len(UNREGISTERED)} unregistered regions fail closed in both.")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
