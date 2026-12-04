"""Evaluate the additive SA-11 detector against an independently authored JSONL set.

Input is one JSON object per line: {id, region, text, expectedQuestionIds, author}.
For ordinary text use an empty expectedQuestionIds list. The evaluator never
prints source text. `author` must identify someone other than the detector
implementer; that declaration is recorded in the output but cannot be verified
by software.

Run from repo root with the server environment installed:
    python scripts/evaluate_sa11.py path/to/independent-cases.jsonl --implementer Taha
"""

from __future__ import annotations

import argparse
import json
import sys
from collections import Counter
from pathlib import Path
from typing import Any

SERVER = Path(__file__).resolve().parents[1] / "server"
sys.path.insert(0, str(SERVER))

from app.gate import bank_for  # noqa: E402
from app.phrase_detector import detect, detect_exact, supports  # noqa: E402


def read_cases(path: Path, implementer: str) -> list[dict[str, Any]]:
    cases = []
    seen: set[str] = set()
    for line_no, line in enumerate(path.read_text(encoding="utf-8").splitlines(), 1):
        if not line.strip():
            continue
        try:
            item = json.loads(line)
        except json.JSONDecodeError as exc:
            raise ValueError(f"line {line_no}: invalid JSON") from exc
        if not isinstance(item, dict) or set(item) != {"id", "region", "text", "expectedQuestionIds", "author"}:
            raise ValueError(f"line {line_no}: expected id, region, text, expectedQuestionIds and author")
        case_id, region, text, expected, author = (item[k] for k in
            ("id", "region", "text", "expectedQuestionIds", "author"))
        if (not isinstance(case_id, str) or not case_id.strip() or case_id in seen
                or not isinstance(region, str) or not supports(region)
                or not isinstance(text, str) or not text.strip() or len(text) > 2000
                or not isinstance(expected, list) or any(not isinstance(x, str) for x in expected)
                or len(set(expected)) != len(expected)
                or not isinstance(author, str) or not author.strip() or author.casefold() == implementer.casefold()):
            raise ValueError(f"line {line_no}: invalid case or author is the implementer")
        bank = bank_for(region)
        if bank is None or any(qid not in bank.by_id or expected_question_is_not_danger(bank.by_id[qid]) for qid in expected):
            raise ValueError(f"line {line_no}: expectedQuestionIds must be danger questions in that region")
        seen.add(case_id)
        cases.append(item)
    if not cases:
        raise ValueError("the independent case set is empty")
    return cases


def score(cases: list[dict[str, Any]], matcher) -> dict[str, Any]:
    totals = Counter()
    by_region: dict[str, Counter] = {}
    errors = []
    for case in cases:
        expected = set(case["expectedQuestionIds"])
        got = {hit.question_id for hit in matcher(case["text"], case["region"])}
        region = by_region.setdefault(case["region"], Counter())
        for bucket, counts in (("all", totals), (case["region"], region)):
            counts["cases"] += 1
            counts["tp"] += len(expected & got)
            counts["fn"] += len(expected - got)
            counts["fp"] += len(got - expected)
            counts["tn"] += int(not expected and not got)
            counts["danger_cases"] += int(bool(expected))
            counts["ordinary_cases"] += int(not expected)
            counts["ordinary_fp"] += int(not expected and bool(got))
        if expected != got:
            errors.append({"id": case["id"], "region": case["region"],
                           "expected": sorted(expected), "detected": sorted(got)})

    def rates(counts: Counter) -> dict[str, Any]:
        tp, fn, fp, tn = (counts[k] for k in ("tp", "fn", "fp", "tn"))
        return {"cases": counts["cases"], "dangerCases": counts["danger_cases"], "ordinaryCases": counts["ordinary_cases"],
                "truePositiveQuestions": tp, "missedQuestions": fn, "falseAlarmQuestions": fp,
                "trueNegativeCases": tn,
                "dangerQuestionRecall": round(tp / (tp + fn), 4) if tp + fn else None,
                "ordinaryCaseFalseAlarmRate": round(counts["ordinary_fp"] / counts["ordinary_cases"], 4)
                    if counts["ordinary_cases"] else None}

    return {"overall": rates(totals), "regions": {r: rates(c) for r, c in sorted(by_region.items())},
            "mismatches": errors}


def expected_question_is_not_danger(question: dict[str, Any]) -> bool:
    danger = question.get("dangerAnswers")
    return not isinstance(danger, list) or not danger or question.get("tier") != "hardStop"


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("cases", type=Path)
    parser.add_argument("--implementer", required=True, help="name used to reject self-authored sets")
    args = parser.parse_args()
    try:
        cases = read_cases(args.cases, args.implementer)
    except (OSError, ValueError) as exc:
        parser.error(str(exc))
    output = {"label": "draft, awaiting clinician review", "independentAuthor": cases[0]["author"],
              "caseCount": len(cases), "exactOnly": score(cases, detect_exact),
              "exactPlusSA11": score(cases, detect)}
    authors = {case["author"] for case in cases}
    output["independentAuthor"] = sorted(authors) if len(authors) > 1 else next(iter(authors))
    print(json.dumps(output, ensure_ascii=False, indent=2))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
