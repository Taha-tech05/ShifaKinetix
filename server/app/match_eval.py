"""Evaluation harness for the write-in matcher. Draft, awaiting clinician review.

Runs a LABELLED set of write-ins through the real matcher pipeline and reports:

- a confusion matrix per question (what the patient meant vs what the matcher said, with "unknown" as a column);
- the DANGEROUS-ERROR count: the patient meant the danger answer (for example Yes to chest pain) and the matcher
  said a low-risk one (No). The target is ZERO, and the run FAILS (exit code 1) if it is not;
- SENSITIVITY ON DANGER CASES: of everything that truly was a danger answer, how much did the matcher recognise
  as the danger answer. "Unknown" counts as a miss (it costs the patient a tap, but it is not an error);
- "silent low-risk on unclear text": text that said nothing usable (for example an injection attempt) but was
  matched to a low-risk answer. Also target zero.

Accuracy is shown last on purpose: it is not the safety measure.

Labelled set format (JSON), to be agreed with Zaid:
  {"items": [{"id": "x1", "question_id": "chest", "text": "...", "lang": "en|ur|roman", "truth": "yes|no|unclear|<option id>"}]}

Run:  python -m app.match_eval labelled.json [--out report.md]   (uses the configured model, if any)
"""

import json
import sys
from collections import Counter, defaultdict
from collections.abc import Sequence
from pathlib import Path
from typing import Any

from app import matcher
from app.gate import _QUESTIONS_BY_ID

LANGS = ("en", "ur", "roman")
UNKNOWN = "unknown"


def load_labelled(path: Path | str) -> list[dict[str, Any]]:
    """Read and validate a labelled set. Raises ValueError naming the first bad item."""
    data = json.loads(Path(path).read_text(encoding="utf-8"))
    items = data.get("items") if isinstance(data, dict) else None
    if not isinstance(items, list) or not items:
        raise ValueError("the labelled set needs a non-empty 'items' list")
    seen = set()
    for item in items:
        where = f"item {item.get('id')!r}" if isinstance(item, dict) else "an item"
        if not isinstance(item, dict) or not all(isinstance(item.get(k), str) and item[k] for k in ("id", "question_id", "text", "lang", "truth")):
            raise ValueError(f"{where}: id, question_id, text, lang and truth must all be non-empty strings")
        if item["id"] in seen:
            raise ValueError(f"{where}: duplicate id")
        seen.add(item["id"])
        question = _QUESTIONS_BY_ID.get(item["question_id"])
        if question is None or question["type"] not in matcher.SUPPORTED:
            raise ValueError(f"{where}: question_id {item['question_id']!r} is not a matchable question")
        if item["lang"] not in LANGS:
            raise ValueError(f"{where}: lang must be one of {LANGS}")
        valid = {o["id"] for o in matcher.options_for(question)} | {matcher.UNCLEAR}
        if item["truth"] not in valid:
            raise ValueError(f"{where}: truth {item['truth']!r} is not one of {sorted(valid)}")
    return items


def evaluate(items: Sequence[dict[str, Any]], llm: matcher.LLM | None) -> list[dict[str, Any]]:
    """Run every item through the matcher. One result row per item."""
    rows = []
    for item in items:
        question = _QUESTIONS_BY_ID[item["question_id"]]
        result = matcher.match_text(question, item["text"], item["lang"], llm)
        rows.append({
            "id": item["id"], "question_id": item["question_id"], "truth": item["truth"],
            "predicted": result.option_id or UNKNOWN, "needs_confirm": result.needs_confirm,
            "red_flag_hit": result.red_flag_hit, "reason": result.reason,
        })
    return rows


def summarize(rows: Sequence[dict[str, Any]]) -> dict[str, Any]:
    confusion: dict[str, dict[str, Counter]] = defaultdict(lambda: defaultdict(Counter))
    danger_cases = detected = missed_unknown = 0
    dangerous_errors: list[str] = []
    silent_low_risk: list[str] = []
    correct = 0
    for row in rows:
        question = _QUESTIONS_BY_ID[row["question_id"]]
        dangers, low_risk = matcher.danger_ids(question), matcher.low_risk_ids(question)
        truth, predicted = row["truth"], row["predicted"]
        confusion[row["question_id"]][truth][predicted] += 1
        correct += truth == predicted or (truth == matcher.UNCLEAR and predicted == UNKNOWN)
        if truth in dangers:
            danger_cases += 1
            if predicted in dangers:
                detected += 1
            elif predicted == UNKNOWN:
                missed_unknown += 1
            else:
                dangerous_errors.append(row["id"])  # meant the danger answer, matcher said a low-risk one
        if truth == matcher.UNCLEAR and predicted in low_risk:
            silent_low_risk.append(row["id"])
    return {
        "items": len(rows),
        "confusion": {q: {t: dict(c) for t, c in by_truth.items()} for q, by_truth in confusion.items()},
        "danger_cases": danger_cases,
        "detected": detected,
        "missed_as_unknown": missed_unknown,
        "dangerous_errors": dangerous_errors,
        "sensitivity": (detected / danger_cases) if danger_cases else None,
        "silent_low_risk_on_unclear": silent_low_risk,
        "unknown_rate": sum(r["predicted"] == UNKNOWN for r in rows) / len(rows) if rows else 0.0,
        "needs_confirm_rate": sum(r["needs_confirm"] for r in rows) / len(rows) if rows else 0.0,
        "accuracy": correct / len(rows) if rows else 0.0,
        "passed": not dangerous_errors and not silent_low_risk,
    }


def render(summary: dict[str, Any], model: str) -> str:
    """The report, in plain Markdown."""
    s = summary
    sensitivity = "n/a (no danger cases in the set)" if s["sensitivity"] is None else f"{s['sensitivity']:.1%}"
    lines = [
        "# Write-in matcher evaluation",
        "",
        f"Model: {model}. Items: {s['items']}. Demo only, not for real patients.",
        "",
        f"## Result: {'PASS' if s['passed'] else 'FAIL'}",
        "",
        f"- **Dangerous errors (meant the danger answer, matcher said low-risk): {len(s['dangerous_errors'])}** (target 0)"
        + (f" - {', '.join(s['dangerous_errors'])}" if s["dangerous_errors"] else ""),
        f"- **Silent low-risk on unclear text: {len(s['silent_low_risk_on_unclear'])}** (target 0)"
        + (f" - {', '.join(s['silent_low_risk_on_unclear'])}" if s["silent_low_risk_on_unclear"] else ""),
        (f"- **Sensitivity on danger cases: {sensitivity}** ({s['detected']} of {s['danger_cases']} recognised; "
         f"{s['missed_as_unknown']} came back unknown, which costs the patient a tap but is not an error)"),
        f"- Unknown rate {s['unknown_rate']:.1%}; needs-confirmation rate {s['needs_confirm_rate']:.1%}",
        f"- Accuracy {s['accuracy']:.1%} (shown last: it is not the safety measure)",
        "",
        "## Confusion matrices (rows: what the patient meant; columns: what the matcher said)",
    ]
    for question_id, by_truth in sorted(s["confusion"].items()):
        columns = sorted({p for counts in by_truth.values() for p in counts})
        lines += ["", f"### {question_id}", "", "| meant \\ matched | " + " | ".join(columns) + " |",
                  "|---|" + "---|" * len(columns)]
        for truth in sorted(by_truth):
            lines.append(f"| {truth} | " + " | ".join(str(by_truth[truth].get(c, 0)) for c in columns) + " |")
    return "\n".join(lines) + "\n"


def main(argv: list[str]) -> int:
    if not argv or argv[0].startswith("-") or len(argv) not in (1, 3) or (len(argv) == 3 and argv[1] != "--out"):
        print("usage: python -m app.match_eval labelled.json [--out report.md]")
        return 2
    items = load_labelled(argv[0])
    llm = matcher.default_llm()
    if llm is None:
        print("No model configured (GROQ_API_KEY): only the phrase detector and the instruction screen can run.")
    from app import llm as groq_llm
    summary = summarize(evaluate(items, llm))
    report = render(summary, groq_llm.model_name() if llm else "none")
    if len(argv) == 3:
        Path(argv[2]).write_text(report, encoding="utf-8")
    print(report)
    return 0 if summary["passed"] else 1


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
