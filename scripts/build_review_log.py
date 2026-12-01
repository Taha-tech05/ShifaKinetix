"""Builds the clinician review pack for every region.

Writes, under docs/clinician-review/:
  - README.md              index, how to fill in the log, what a decision means
  - <region>.md            one-page summary per region (13 regions)
  - review-log.csv         one row per reviewable item, with blank decision columns

Only reads shared/*.json. Never writes a decision, a reviewer or a date: those columns stay
blank until a named clinician fills them in. Nothing here is approval.
Idempotent: run from the repository root with  python scripts/build_review_log.py
"""

import csv
import io
import json
import re
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
from bank_files import merged  # noqa: E402

ROOT = Path(__file__).resolve().parent.parent
SHARED = ROOT / "shared"
OUT = ROOT / "docs" / "clinician-review"
LABEL = "draft, awaiting clinician review"

REGIONS = ("shoulder", "knee", "lumbar", "ankle", "neck", "hip", "elbow", "wrist", "chest", "abdomen", "calf", "forearm", "head")
TITLES = {
    "shoulder": "Shoulder", "knee": "Knee", "lumbar": "Lower back (lumbar)", "ankle": "Ankle and foot", "neck": "Neck",
    "hip": "Hip and groin", "elbow": "Elbow", "wrist": "Wrist and hand", "chest": "Chest wall", "abdomen": "Abdominal wall",
    "calf": "Calf", "forearm": "Forearm", "head": "Head and jaw",
}
COLUMNS = ["region", "kind", "id", "level_or_tier", "item", "source", "source_status", "flag_for_clinician",
           "decision", "reviewer_name_and_role", "date", "comments"]
DECISIONS = "Keep / Change / Remove / Needs source (written by the named clinician only)"

UNSOURCED_WORDS = ("unsourced", "doctor to confirm", "no recorded source", "to be entered")
VERIFY_WORDS = ("to verify", "placeholder")


def load(name: str) -> dict:
    return json.loads((SHARED / name).read_text(encoding="utf-8"))


def files(region: str) -> tuple[str, str, str]:
    if region == "shoulder":
        return "questions_shoulder.json", "gate_rules.json", "narrowing_shoulder.json"
    return f"questions_{region}.json", f"gate_rules_{region}.json", f"narrowing_{region}.json"


def source_status(*sources: object) -> str:
    text = " ".join(str(s) for s in sources if s).strip()
    low = text.lower()
    if not text:
        return "missing"
    if any(w in low for w in VERIFY_WORDS):
        return "to verify"
    if any(w in low for w in UNSOURCED_WORDS):
        return "unsourced"
    return "cited"


def clean(text: object) -> str:
    return re.sub(r"\s+", " ", str(text)).strip()


def condition_text(rule: dict) -> str:
    parts = []
    for c in rule["all"]:
        if "equals" in c:
            parts.append(f"{c['questionId']} = {c['equals']}")
        else:
            parts.append(f"{c['questionId']} {', '.join(k for k in c if k != 'questionId')}")
    return " AND ".join(parts)


def rows_for(region: str) -> tuple[list[dict], dict]:
    qfile, rfile, nfile = files(region)
    (questions, rules), narrowing = merged(region), load(nfile)
    rows: list[dict] = []

    def add(kind, item_id, level, item, source, status, flag):
        rows.append({
            "region": region, "kind": kind, "id": item_id, "level_or_tier": level, "item": clean(item),
            "source": clean(source), "source_status": status, "flag_for_clinician": clean(flag),
            "decision": "", "reviewer_name_and_role": "", "date": "", "comments": "",
        })

    for q in questions["questions"]:
        flag = ""
        adaptation = q.get("adaptation", "")
        if adaptation and (q["type"] == "choice" or any(w in adaptation.lower() for w in ("graded", "adapted", "replaces", "asked after"))):
            flag = adaptation
        sources = " ; ".join([q["source"], *q.get("additionalSources", [])])
        add("gate question", q["questionId"], q["tier"], q["wording"], sources, source_status(q["source"]), flag)
    for r in rules["rules"]:
        level = r.get("level") or f"{r['points']} point(s)"
        add("gate rule", r["ruleId"], level, f"{r['description']}  [fires when: {condition_text(r)}]", r["source"], source_status(r["source"]), "")
    for q in narrowing.get("questions", []):
        add("narrowing question", q["questionId"], "context", q["text"]["en"], q.get("source", ""), source_status(q.get("source")), "")
    for m in narrowing["movements"]:
        zones = m.get("painZones")
        extra = f" Pain zones offered: {len(zones)}." if zones else ""
        sp = m.get("selfPerform")
        if sp:
            extra += f" Self-perform proposal: {sp['proposal']}."
        flag = "Zones, self-perform proposal and safety note are unsourced proposals." if zones else ""
        add("movement", m["id"], "movement", m["description"] + extra, m.get("source", ""), source_status(m.get("source")), flag)
    for t in narrowing.get("nerveTests", []):
        add("nerve test", t["id"], "doctor-performed", t.get("description", t["id"]), t.get("source", ""), source_status(t.get("source")),
            "Recorded as a nerve test, not offered as a self-test.")
    for m in narrowing["muscles"]:
        action = m.get("action") or m.get("description") or ""
        flags = []
        if m.get("visceralMimic"):
            flags.append("Can mimic a problem in an organ: routed to a doctor.")
        if "referralZoneSource" in m and m.get("referralZone") is None:
            flags.append("Referral zone not entered.")
        if m.get("expectedZonesSource"):
            flags.append("Expected pain zones are an unsourced proposal.")
        src = m.get("actionSource") or m.get("source", "")
        status = source_status(src)
        if status == "cited" and any("unsourced" in f.lower() for f in flags):
            status = "cited (action) / unsourced (zones)"
        add("muscle", m["id"], "narrowing", f"{m.get('name', m['id'])}. {action}", src, status, " ".join(flags))
    for c in narrowing["clusters"]:
        add("cluster", c["id"], "narrowing", f"Muscles shown together: {', '.join(c['members'])}. {c.get('reason', '')}", c.get("source", ""),
            source_status(c.get("source")), "")
    return rows, {"questions": questions, "rules": rules, "narrowing": narrowing}


def summary(region: str, rows: list[dict], data: dict) -> str:
    qs, rules, nar = data["questions"]["questions"], data["rules"]["rules"], data["narrowing"]
    tiers = {}
    for q in qs:
        tiers[q["tier"]] = tiers.get(q["tier"], 0) + 1
    emergency = sum(1 for r in rules if r.get("level") == "EMERGENCY")
    urgent = sum(1 for r in rules if r.get("level") == "URGENT")
    points = sum(1 for r in rules if "points" in r)
    mimics = [m["id"] for m in nar["muscles"] if m.get("visceralMimic")]
    status_count = {}
    for r in rows:
        status_count[r["source_status"]] = status_count.get(r["source_status"], 0) + 1
    flagged = [r for r in rows if r["source_status"] != "cited" or r["flag_for_clinician"]]
    version = data["questions"].get("contentVersion", "")
    lines = [
        f"# {TITLES[region]}: one-page review brief",
        "",
        f"**{LABEL.capitalize()}. Demo only, not for real patients. Nothing here is approved.**",
        f"Content version: `{version}`. Review date, reviewer and decisions: **pending** (see `review-log.csv`, region `{region}`).",
        "",
        "## What this region contains",
        f"- **Red-flag questions:** {len(qs)} (" + ", ".join(f"{n} {t}" for t, n in sorted(tiers.items())) + "). Fixed wording, never skippable, \"Not sure\" never counts as safe.",
        f"- **Gate rules:** {len(rules)}: {emergency} emergency (call emergency help), {urgent} urgent (see a doctor today), {points} points-based (2 points = soon, 4 points = urgent).",
        f"- **Muscle narrowing:** {len(nar['muscles'])} muscles, {len(nar['movements'])} movements, {len(nar['clusters'])} cluster(s)"
        + (f", {len(nar['questions'])} location and pattern questions" if nar.get("questions") else "") + ".",
    ]
    if mimics:
        lines.append(f"- **Routed to a doctor because they can mimic an organ problem:** {', '.join(mimics)}.")
    lines += [
        "",
        "## Sources",
        "- " + ", ".join(f"{n} {s}" for s, n in sorted(status_count.items())) + " (item counts).",
        "- `cited` means a source is recorded, not that the source was checked by a clinician. `unsourced` and `to verify` items need a source or a decision.",
    ]
    note = data["questions"].get("note")
    if note:
        lines += ["", "## Region note from the author", clean(note)]
    lines += ["", "## Items that need your attention", ""]
    if flagged:
        groups: dict[tuple[str, str], list[str]] = {}
        for r in flagged:
            why = r["flag_for_clinician"] or f"Source status: {r['source_status']}"
            groups.setdefault((r["kind"], why), []).append(r["id"])
        lines += ["| Kind | Ids | Why |", "|---|---|---|"]
        for (kind, why), ids in groups.items():
            names = ", ".join(f"`{i}`" for i in ids)
            lines.append(f"| {kind} ({len(ids)}) | {names} | {why.replace('|', '/')} |")
    else:
        lines.append("None flagged by the generator. Please still review every item.")
    lines += [
        "",
        "## Please decide",
        "1. Are any danger signs missing for this region (omissions are the worst error)?",
        "2. Is each emergency, urgent and points level right? Is any rule too cautious or not cautious enough?",
        "3. Is each question's wording clear and safe for a patient? Urdu and Roman Urdu are reviewed separately.",
        "4. Are the muscle lists, movements and clusters reasonable, and the routed muscles right?",
        "5. For every `unsourced` or `to verify` item: give a source, change it, or remove it.",
        "",
        f"Record each decision in `review-log.csv` (columns: {DECISIONS}). A clinician's name and role go in the reviewer column. "
        "No item is called approved or validated until that is filled in.",
        "",
    ]
    return "\n".join(lines)


def readme(counts: dict[str, int]) -> str:
    table = ["| Region | Brief | Items |", "|---|---|---|"]
    for r in REGIONS:
        table.append(f"| {TITLES[r]} | [{r}.md]({r}.md) | {counts[r]} |")
    return "\n".join([
        "# Clinician review pack",
        "",
        f"**{LABEL.capitalize()}. Demo only, not for real patients.**",
        "",
        "This pack lets a doctor review every region without reading the raw JSON. It is generated by `scripts/build_review_log.py` from `shared/*.json` and holds no decisions of its own.",
        "",
        "## How to use it",
        "1. Read the one-page brief for a region (table below).",
        "2. Open `review-log.csv` in a spreadsheet and filter by region. Each row is one thing to review: a gate question, a gate rule, a narrowing question, a movement, a muscle or a cluster.",
        f"3. Fill in the last four columns: `decision` ({DECISIONS}), your name and role, the date, and any comment.",
        "4. Send the file back. Do not edit the other columns: they are rebuilt from the data files. Changes go in the data files by pull request.",
        "",
        "## Rules",
        "- Nothing is called approved or validated until a named clinician has filled in that row.",
        "- `cited` means a source is recorded, not that it was checked. `unsourced` and `to verify` rows need a source or a decision.",
        "- Never add a medical fact, threshold, drug or dose without a source. Give the source with your comment.",
        "",
        "## Regions",
        *table,
        "",
    ])


def build() -> dict[str, str]:
    out: dict[str, str] = {}
    all_rows: list[dict] = []
    counts: dict[str, int] = {}
    for region in REGIONS:
        rows, data = rows_for(region)
        all_rows += rows
        counts[region] = len(rows)
        out[f"{region}.md"] = summary(region, rows, data)
    buf = io.StringIO(newline="")
    writer = csv.DictWriter(buf, fieldnames=COLUMNS, lineterminator="\n")
    writer.writeheader()
    writer.writerows(all_rows)
    out["review-log.csv"] = buf.getvalue()
    out["README.md"] = readme(counts)
    return out


if __name__ == "__main__":
    OUT.mkdir(parents=True, exist_ok=True)
    for name, text in build().items():
        enc = "utf-8-sig" if name.endswith(".csv") else "utf-8"
        (OUT / name).write_text(text, encoding=enc, newline="\n")
    print(f"wrote {len(build())} files to {OUT}")
