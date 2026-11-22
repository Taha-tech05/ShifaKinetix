"""Checks the clinician review pack (docs/clinician-review/).

Draft by Person A, awaiting clinician review. The pack is generated from shared/*.json and must never
carry a decision, a reviewer name or a date: those stay blank until a named clinician fills them in.
"""

import csv
import importlib.util
import json
import re
from pathlib import Path

from app.gate import SHARED_DIR

ROOT = SHARED_DIR.parent
PACK = ROOT / "docs" / "clinician-review"
_spec = importlib.util.spec_from_file_location("build_review_log", ROOT / "scripts" / "build_review_log.py")
build_review_log = importlib.util.module_from_spec(_spec)
_spec.loader.exec_module(build_review_log)

FORBIDDEN = ("doctor-validated", "clinician approved", "clinician-approved", "doctor approved")


def _rows():
    with open(PACK / "review-log.csv", encoding="utf-8-sig", newline="") as f:
        return list(csv.DictReader(f))


def test_the_pack_is_up_to_date_with_the_data_files():
    """If this fails, run: python scripts/build_review_log.py and commit the result."""
    for name, text in build_review_log.build().items():
        enc = "utf-8-sig" if name.endswith(".csv") else "utf-8"
        on_disk = (PACK / name).read_bytes().decode(enc).replace("\r\n", "\n")
        assert on_disk == text, name


def test_every_region_has_a_brief_and_rows():
    regions = {r["region"] for r in _rows()}
    assert regions == set(build_review_log.REGIONS)
    for region in build_review_log.REGIONS:
        assert (PACK / f"{region}.md").exists(), region


def test_decision_reviewer_date_and_comment_columns_are_blank():
    for r in _rows():
        assert r["decision"] == "" and r["reviewer_name_and_role"] == "" and r["date"] == "" and r["comments"] == "", r["id"]


def test_every_gate_question_and_rule_in_the_data_is_in_the_log():
    in_log = {(r["region"], r["kind"], r["id"]) for r in _rows()}
    for region in build_review_log.REGIONS:
        qfile, rfile, nfile = build_review_log.files(region)
        for q in json.loads((SHARED_DIR / qfile).read_text(encoding="utf-8"))["questions"]:
            assert (region, "gate question", q["questionId"]) in in_log, (region, q["questionId"])
        for rule in json.loads((SHARED_DIR / rfile).read_text(encoding="utf-8"))["rules"]:
            assert (region, "gate rule", rule["ruleId"]) in in_log, (region, rule["ruleId"])
        for m in json.loads((SHARED_DIR / nfile).read_text(encoding="utf-8"))["muscles"]:
            assert (region, "muscle", m["id"]) in in_log, (region, m["id"])


def test_every_row_names_a_source_status_and_a_source_unless_missing():
    for r in _rows():
        assert r["source_status"] in {"cited", "to verify", "unsourced", "missing", "cited (action) / unsourced (zones)"}, r["id"]
        if r["source_status"] == "cited":
            assert r["source"].strip(), (r["region"], r["id"])


def test_nothing_in_the_pack_claims_approval():
    text = "\n".join(p.read_text(encoding="utf-8-sig").lower() for p in PACK.iterdir())
    for word in FORBIDDEN:
        assert word not in text, word
    for p in PACK.glob("*.md"):
        assert "draft, awaiting clinician review" in p.read_text(encoding="utf-8").lower(), p.name


def test_briefs_have_no_numbers_that_disagree_with_the_data():
    for region in build_review_log.REGIONS:
        qfile, rfile, _ = build_review_log.files(region)
        nq = len(json.loads((SHARED_DIR / qfile).read_text(encoding="utf-8"))["questions"])
        nr = len(json.loads((SHARED_DIR / rfile).read_text(encoding="utf-8"))["rules"])
        text = (PACK / f"{region}.md").read_text(encoding="utf-8")
        assert re.search(rf"Red-flag questions:\*\* {nq} ", text), region
        assert re.search(rf"Gate rules:\*\* {nr}:", text), region
