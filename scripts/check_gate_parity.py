"""A-owned cross-language contract test; C owns server/app/gate.py."""

import json
from pathlib import Path
import subprocess
import sys

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "server"))
from app.gate import BANKS, evaluate  # noqa: E402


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


def main():
    failures, counts = [], []
    for region in BANKS:
        n, region_failures = check(region)
        counts.append(f"{region} {n}")
        failures += region_failures
    if failures:
        print("Gate parity FAILED. Implement docs/gate-contract.md before merging.")
        print("\n".join(failures[:8]))
        print(f"{len(failures)} discrepancies ({', '.join(counts)} cases).")
        return 1
    print(f"Gate parity passed: complete outputs match ({', '.join(counts)} cases).")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
