"""Build the two clinician-review PDFs from the shared safety banks and gate rules.

    pip install reportlab && python scripts/build_doctor_review_pdfs.py

Writes (git-ignored):
  docs/review/doctor-review-short.pdf     short review document (about 15 to 20 minutes)
  docs/review/doctor-review-appendix.pdf  every question as the patient sees it, region by region

Every question, rule, level, threshold and source shown is read from shared/questions_*.json,
shared/gate_rules*.json and shared/clinical_sources.json. Nothing clinical is typed here; the only
fixed text is the project context, the reading key and the layout. Read only: no shared file is changed.
Draft, awaiting clinician review.
"""
from __future__ import annotations

import json
import re
import subprocess
import sys
from collections import OrderedDict
from pathlib import Path

from reportlab.lib import colors
from reportlab.lib.pagesizes import A4, landscape
from reportlab.lib.styles import ParagraphStyle
from reportlab.lib.units import mm
from reportlab.pdfbase import pdfmetrics
from reportlab.pdfbase.ttfonts import TTFont
from reportlab.platypus import (
    BaseDocTemplate,
    CondPageBreak,
    Frame,
    KeepTogether,
    NextPageTemplate,
    PageBreak,
    PageTemplate,
    Paragraph,
    SimpleDocTemplate,
    Spacer,
    Table,
    TableStyle,
)

ROOT = Path(__file__).resolve().parents[1]
SH = ROOT / "shared"
OUT_DIR = ROOT / "docs" / "review"
SHORT_PDF = OUT_DIR / "doctor-review-short.pdf"
APPENDIX_PDF = OUT_DIR / "doctor-review-appendix.pdf"

# Display order and display names of the regions (keys are the registry keys).
REGIONS = [
    ("shoulder", "Shoulder"), ("neck", "Neck"), ("lumbar", "Lower back"), ("hip", "Hip and groin"),
    ("knee", "Knee"), ("ankle", "Ankle and foot"), ("calf", "Calf"), ("elbow", "Elbow"),
    ("forearm", "Forearm"), ("wrist", "Wrist and hand"), ("chest", "Chest wall"), ("abdomen", "Abdomen"),
    ("head", "Head and jaw"),
]
# Question ids shown once in the "Common questions" table instead of on every region page.
COMMON_IDS = ["chest", "breathing", "history_serious", "weight_loss", "night", "worsening", "pain_score"]
LEVEL_ORDER = ["EMERGENCY", "URGENT"]


# --------------------------------------------------------------------------- fonts and styles

def _find_font(names):
    dirs = [Path("C:/Windows/Fonts"), Path("/usr/share/fonts/truetype/dejavu"), Path("/usr/share/fonts/TTF"),
            Path("/Library/Fonts"), Path("/System/Library/Fonts/Supplemental")]
    for n in names:
        for d in dirs:
            if (d / n).exists():
                return str(d / n)
    return None


def _register_fonts():
    regular = _find_font(["arial.ttf", "Arial.ttf", "DejaVuSans.ttf"])
    bold = _find_font(["arialbd.ttf", "Arial Bold.ttf", "DejaVuSans-Bold.ttf"])
    italic = _find_font(["ariali.ttf", "Arial Italic.ttf", "DejaVuSans-Oblique.ttf"])
    sym = _find_font(["DejaVuSans.ttf", "seguisym.ttf"])
    if not (regular and bold and italic and sym):
        sys.exit("Fonts not found: needs Arial or DejaVu Sans (regular, bold, italic) and DejaVu Sans for tick boxes.")
    pdfmetrics.registerFont(TTFont("Body", regular))
    pdfmetrics.registerFont(TTFont("Body-B", bold))
    pdfmetrics.registerFont(TTFont("Body-I", italic))
    pdfmetrics.registerFont(TTFont("Sym", sym))
    pdfmetrics.registerFontFamily("Body", normal="Body", bold="Body-B", italic="Body-I", boldItalic="Body-B")


INK = colors.HexColor("#1F2933")
GREY = colors.HexColor("#5F6B7A")
LINE = colors.HexColor("#C9D1DA")
HEAD_BG = colors.HexColor("#E8EDF2")
RED = colors.HexColor("#B42318")
ORANGE = colors.HexColor("#C4320A")
AMBER = colors.HexColor("#B54708")
AMBER_BG = colors.HexColor("#FEF6E7")
ZEBRA = colors.HexColor("#F7F9FB")
LEVEL_COLOR = {"EMERGENCY": RED, "URGENT": ORANGE}


def hexc(c):
    return "#" + c.hexval()[2:]


def _styles():
    def ps(name, font="Body", size=8.3, lead=10.4, color=INK, **kw):
        return ParagraphStyle(name, fontName=font, fontSize=size, leading=lead, textColor=color, **kw)
    return {
        "title": ps("title", "Body-B", 16, 20),
        "sub": ps("sub", size=8.6, lead=11.5, color=GREY),
        "h1": ps("h1", "Body-B", 12.5, 16, spaceBefore=2, spaceAfter=2),
        "h2": ps("h2", "Body-B", 9.8, 13, spaceBefore=5, spaceAfter=3),
        "body": ps("body", size=8.8, lead=12),
        "cell": ps("cell"),
        "cellb": ps("cellb", "Body-B"),
        "hdr": ps("hdr", "Body-B", 7.8, 9.8),
        "small": ps("small", size=7.2, lead=9, color=GREY),
        "tight": ps("tight", size=7.8, lead=9.4),
    }


S: dict = {}


def p(text, style="cell"):
    return Paragraph(text, S[style])


def esc(t):
    return str(t).replace("&", "&amp;").replace("<", "&lt;").replace(">", "&gt;")


BOX = '<font name="Sym">☐</font>'


def grid_style(header_bg=HEAD_BG, pad=3):
    return [
        ("BACKGROUND", (0, 0), (-1, 0), header_bg),
        ("GRID", (0, 0), (-1, -1), 0.4, LINE),
        ("VALIGN", (0, 0), (-1, -1), "TOP"),
        ("TOPPADDING", (0, 0), (-1, -1), pad), ("BOTTOMPADDING", (0, 0), (-1, -1), pad),
        ("LEFTPADDING", (0, 0), (-1, -1), 3), ("RIGHTPADDING", (0, 0), (-1, -1), 3),
    ]


# --------------------------------------------------------------------------- data

def load(name):
    return json.loads((SH / name).read_text(encoding="utf-8"))


SOURCE_TITLES = {s["url"]: s["title"] for s in load("clinical_sources.json")["sources"]}


def source_name(url):
    if not url:
        return "none"
    if url.startswith("docs/"):
        return "no published source (team draft)"
    if url in SOURCE_TITLES:
        return SOURCE_TITLES[url]
    m = re.search(r"nhs\.uk/(?:symptoms|conditions|tests-and-treatments)/(?:[^/]+/)*?([^/]+)/?$", url)
    if m and "leicspart" not in url:
        return "NHS: " + m.group(1).replace("-", " ")
    m = re.search(r"pubmed\.ncbi\.nlm\.nih\.gov/(\d+)", url)
    if m:
        return "PubMed " + m.group(1)
    m = re.search(r"(NBK\d+)", url)
    if m:
        return "NCBI Bookshelf " + m.group(1)
    m = re.search(r"https?://(?:www\.)?([^/]+)(/[^?#]*)?", url)
    if m:
        tail = (m.group(2) or "").strip("/").split("/")[-1]
        tail = re.sub(r"\.pdf$", "", tail)
        return m.group(1) + (": " + tail.replace("-", " ") if tail else "")
    return url


def is_unsourced(obj):
    return str(obj.get("source", "")).startswith("docs/")


def region_data(key):
    """The region's merged questions (universal block first, with the region's overrides) and rules."""
    bank = load(f"questions_{key}.json")
    rules = load("gate_rules.json" if key == "shoulder" else f"gate_rules_{key}.json")
    questions = []
    if "universal" in bank.get("includes", []):
        utext = bank.get("universalText", {})
        for q in load("questions_universal.json")["questions"]:
            q = dict(q)
            q.update(utext.get(q["questionId"], {}))
            questions.append(q)
    questions += bank["questions"]
    all_rules = []
    urtext = rules.get("universalRuleText", {})
    for r in load("gate_rules_universal.json")["rules"]:
        r = dict(r)
        r.update(urtext.get(r["ruleId"], {}))
        all_rules.append(r)
    all_rules += rules["rules"]
    return bank, rules, questions, all_rules


def answer_text(q, value):
    if q is None:
        return str(value)
    if q["type"] == "yesno":
        return "Yes" if value is True else "No" if value is False else str(value)
    for o in q.get("options", []):
        if o["value"] == value:
            return o["label"]
    return str(value)


def quote(q, label):
    return f"“{label}”" if q is not None and q["type"] == "choice" else label


def cond_text(c, qmap, num=None):
    q = qmap.get(c["questionId"])
    prefix = f"Q{num[c['questionId']]} is " if num else ""
    unit = (" " + q["unit"]) if q and q.get("unit") and q["unit"] not in ("days", "score") else ""
    if "atLeast" in c and "below" in c:
        return f"{prefix}{c['atLeast']} to {c['below'] - 1}{unit}"
    if "atLeast" in c:
        return f"{prefix}{c['atLeast']} or more{unit}"
    if "below" in c:
        return f"{prefix}below {c['below']}{unit}"
    if "in" in c:
        return prefix + " or ".join(quote(q, answer_text(q, v)) for v in c["in"])
    return prefix + quote(q, answer_text(q, c["equals"]))


def outcome(rule, short=False):
    if "level" in rule:
        return f'<font color="{hexc(LEVEL_COLOR.get(rule["level"], INK))}"><b>{rule["level"]}</b></font>'
    n = rule["points"]
    unit = "" if short else (" pt" if n == 1 else " pts")
    return f'<font color="{hexc(AMBER)}"><b>+{n}{unit}</b></font>'


def sign_text(rule):
    """The danger sign in plain words: the rule's own description without its trailing advice."""
    d = rule["description"].strip()
    if ": " in d:
        d = d.rsplit(": ", 1)[0]
    return d.rstrip(".")


def rule_is_provisional(rule, qmap):
    return bool(rule.get("provisional")) or is_unsourced(rule) or any(
        qmap.get(c["questionId"], {}).get("provisional") for c in rule["all"])


def provisional_note(rule):
    note = rule.get("provisional")
    return note if isinstance(note, str) else ""


# --------------------------------------------------------------------------- common questions

def common_question_rows():
    """Group each common question by (exact result, provisional status, source); list the regions in each group."""
    groups = OrderedDict()
    for qid in COMMON_IDS:
        for key, name in REGIONS:
            _, _, questions, all_rules = region_data(key)
            qmap = {q["questionId"]: q for q in questions}
            q = qmap.get(qid)
            if q is None:
                continue
            singles = [r for r in all_rules if len(r["all"]) == 1 and r["all"][0]["questionId"] == qid]
            if q["tier"] == "context":
                result = '<font color="#5F6B7A">recorded only, not used for safety</font>'
            elif singles:
                result = "<br/>".join(f"{esc(cond_text(r['all'][0], qmap))} → {outcome(r)}" for r in singles)
            else:
                result = '<font color="#5F6B7A">no direct result</font>'
            prov = bool(q.get("provisional")) or is_unsourced(q) or any(rule_is_provisional(r, qmap) for r in singles)
            srcs = OrderedDict.fromkeys(source_name(r["source"]) for r in singles) if singles else \
                OrderedDict.fromkeys([source_name(q.get("source"))])
            gk = (qid, result, prov, q["wording"])
            g = groups.setdefault(gk, {"qid": qid, "result": result, "prov": prov, "regions": [], "wordings": [],
                                       "sources": OrderedDict()})
            g["regions"].append(name)
            g["wordings"].append(q["wording"])
            for s in srcs:
                g["sources"][s] = None
    merged = []
    for g in groups.values():
        for m in merged:
            if (m["qid"], m["result"], m["prov"]) == (g["qid"], g["result"], g["prov"]) and \
                    not merged_wording(m["wordings"] + g["wordings"]).startswith("•"):
                m["regions"] += g["regions"]
                m["wordings"] += g["wordings"]
                m["sources"].update(g["sources"])
                break
        else:
            merged.append(g)
    return merged


def compact_sources(sources):
    names = list(sources)
    return "; ".join(names) if len(names) <= 2 else "varies by region (see appendix)"


def merged_wording(wordings):
    """One wording, or the shared start and end with the differing middle in brackets (all generated)."""
    uniq = list(OrderedDict.fromkeys(wordings))
    if len(uniq) == 1:
        return esc(uniq[0])
    split = [w.split(" ") for w in uniq]
    pre = 0
    while all(len(s) > pre for s in split) and len({s[pre] for s in split}) == 1:
        pre += 1
    suf = 0
    while all(len(s) > pre + suf for s in split) and len({s[-1 - suf] for s in split}) == 1:
        suf += 1
    middles = [" ".join(s[pre:len(s) - suf]) for s in split]
    if pre + suf >= 3 and all(0 < len(m) <= 30 for m in middles):
        head = " ".join(split[0][:pre])
        tail = " ".join(split[0][len(split[0]) - suf:]) if suf else ""
        mid = " / ".join(OrderedDict.fromkeys(middles))
        return f"{esc(head)} [{esc(mid)}] {esc(tail)}".strip()
    return "<br/>".join(f"• {esc(w)}" for w in uniq)


# --------------------------------------------------------------------------- short document

def short_story(sha):
    story = []

    # Page 1: context and decisions
    story.append(p("ShifaKinetix: clinician review of the safety questions and rules", "title"))
    story.append(p("Draft, awaiting clinician review &nbsp;·&nbsp; demo only, not used on real patients", "sub"))
    story.append(Spacer(1, 6))
    story.append(p("About the project", "h2"))
    for line in [
        ("ShifaKinetix is a final-year project from FAST School of Computing, Islamabad. A patient with muscle or "
        "joint pain taps the painful area on a 3D body and answers a fixed set of safety questions. The app then "
        "gives one of four care levels: <b>Emergency</b>, <b>Urgent</b>, <b>Soon</b> or <b>Routine</b>."),
        ("The care level comes from fixed rules, not from AI, and the AI never decides safety. "
        "<b>“Not sure” is never treated as “No”.</b> This is a demo and has not been used on real patients."),
        ("We are <b>not</b> asking you to approve the app. We are asking you to check that the questions are clear, "
        "that the rules give a safe level, and that no important danger sign is missing. Everything is labelled "
        "“draft, awaiting clinician review”."),
        ("<b>Time needed: about 15 to 20 minutes.</b> If you only have 5 minutes, please review page 2 "
        "(the items the team chose without a published source)."),
    ]:
        story.append(p(line, "body"))
        story.append(Spacer(1, 3))

    lv = [[p("Level", "hdr"), p("When", "hdr"), p("What the patient is told", "hdr")],
          [p(outcome({"level": "EMERGENCY"})), p("Any Emergency rule"), p("Call emergency help now (Rescue 1122)")],
          [p(outcome({"level": "URGENT"})), p("Any Urgent rule, or 4 or more points"),
           p("See a doctor now; connect to a doctor or call 1122")],
          [p("<b>SOON</b>"), p("2 or 3 points"), p("See a doctor in the next few days")],
          [p("<b>ROUTINE</b>"), p("0 or 1 point, nothing left unclear"), p("No urgent warning signs found")]]
    t = Table(lv, colWidths=[24 * mm, 62 * mm, 100 * mm])
    t.setStyle(TableStyle(grid_style(pad=2.5)))
    story.append(t)
    story.append(Spacer(1, 4))
    story.append(p("<b>How to mark:</b> tick OK, or tick Change and write the change (new wording, new level, "
                   "“points only”, “remove”). Each region ends with a box for changes and missing danger signs, "
                   "and a sign-off.", "body"))

    story.append(p("Decisions we need from you", "h1"))
    dec = [
        ("Points total for <b>Soon</b>: 2 or more", None),
        ("Points total for <b>Urgent</b>: 4 or more", None),
        ("“Not sure” on a points question counts <b>half</b> its points", None),
        (("“Not sure” twice on a stop question gives “<b>talk to a doctor</b>” "
         "(the question is first asked again once with a short explanation)"), None),
    ]
    levels = load("gate_rules.json")["levels"]
    for key, _ in REGIONS[1:]:
        lv_r = load(f"gate_rules_{key}.json").get("levels")
        if lv_r != levels:
            sys.exit(f"Region {key} has different thresholds {lv_r}; the decisions table assumes one setting.")
    if levels != {"SOON": 2, "URGENT": 4}:
        sys.exit(f"Thresholds changed to {levels}: update the decisions wording.")
    rows = [[p("#", "hdr"), p("Setting used today", "hdr"), p("OK", "hdr"), p("Change", "hdr"),
             p("Your change", "hdr")]]
    for i, (txt, _) in enumerate(dec):
        rows.append([p(f"D{i + 1}", "cellb"), p(txt), p(BOX), p(BOX), ""])
    t = Table(rows, colWidths=[9 * mm, 98 * mm, 10 * mm, 13 * mm, 56 * mm])
    t.setStyle(TableStyle(grid_style(pad=6)))
    story.append(t)

    rv = Table([[p("<b>Reviewer</b>"), "", p("<b>Qualification</b>"), "", p("<b>Date</b>"), ""]],
               colWidths=[20 * mm, 48 * mm, 26 * mm, 44 * mm, 12 * mm, 36 * mm], rowHeights=[22])
    rv.setStyle(TableStyle([("LINEBELOW", (1, 0), (1, 0), 0.5, INK), ("LINEBELOW", (3, 0), (3, 0), 0.5, INK),
                            ("LINEBELOW", (5, 0), (5, 0), 0.5, INK), ("VALIGN", (0, 0), (-1, -1), "BOTTOM")]))
    story.append(Spacer(1, 6))
    story.append(rv)
    story.append(PageBreak())

    # Page 2: every provisional item
    commons = common_question_rows()
    regions = [(key, name, *region_data(key)) for key, name in REGIONS]
    story.append(p("Please check these closely: every item the team chose without a published source", "h1"))
    story.append(p("If you only have 5 minutes, this page is enough. These items are marked “provisional” or have "
                   "no published source. A tick here counts; you do not need to tick them again on the region "
                   "pages.", "sub"))
    story.append(Spacer(1, 4))
    rows = [[p("Item (region · danger sign or question)", "hdr"), p("Result", "hdr"), p("OK", "hdr"),
             p("Change / comment", "hdr")]]
    for g in commons:
        if g["prov"]:
            rows.append([p(f"<b>Common question</b> · {merged_wording(g['wordings'])}<br/>"
                           f"<font size='7' color='#5F6B7A'>in {esc(', '.join(g['regions']))}</font>", "tight"),
                         p(g["result"], "tight"), "", ""])
    for key, name, bank, rules, questions, all_rules in regions:
        qmap = {q["questionId"]: q for q in questions}
        for r in region_only_rules(all_rules):
            if rule_is_provisional(r, qmap):
                two = " (two answers together)" if len(r["all"]) > 1 else ""
                rows.append([p(f"<b>{esc(name)}</b> · {esc(sign_text(r))}{two}", "tight"), p(outcome(r), "tight"),
                             "", ""])
        for q in unruled_provisional_questions(questions, all_rules):
            rows.append([p(f"<b>{esc(name)}</b> · {esc(q['wording'])}", "tight"),
                         p('<font color="#5F6B7A">no direct result</font>', "tight"), "", ""])
    t = Table(rows, colWidths=[112 * mm, 30 * mm, 9 * mm, 35 * mm], repeatRows=1)
    st = grid_style(header_bg=AMBER_BG, pad=1.6)
    st += [("BACKGROUND", (0, i), (1, i), ZEBRA) for i in range(2, len(rows), 2)]
    t.setStyle(TableStyle(st))
    story.append(t)
    story.append(PageBreak())

    # Page 3: common questions
    story.append(p("Common questions (shown once)", "h1"))
    story.append(p("These questions appear in many regions. Each row is one version: the exact wording, its "
                   "result and the regions that use it. Where a region words it differently or gives a different "
                   "result, that version has its own row. Brackets show the part of the wording that names the "
                   "body area. <font color='#B54708'><b>*</b></font> = provisional (also listed on page 2).", "sub"))
    story.append(Spacer(1, 4))
    rows = [[p("Question (exact wording)", "hdr"), p("Result", "hdr"), p("Used in", "hdr"), p("Source", "hdr"),
             p("OK", "hdr"), p("Change", "hdr")]]
    group_breaks = []
    last = None
    for g in commons:
        if g["qid"] != last and last is not None:
            group_breaks.append(len(rows))
        last = g["qid"]
        star = f" <font color='{hexc(AMBER)}'><b>*</b></font>" if g["prov"] else ""
        rows.append([p(merged_wording(g["wordings"]) + star), p(g["result"]),
                     p(esc(", ".join(g["regions"])), "small"), p(esc(compact_sources(g["sources"])), "small"), "", ""])
    t = Table(rows, colWidths=[64 * mm, 34 * mm, 36 * mm, 25 * mm, 9 * mm, 18 * mm], repeatRows=1)
    st = grid_style(pad=2.2)
    st += [("LINEABOVE", (0, i), (-1, i), 1.2, INK) for i in group_breaks]
    t.setStyle(TableStyle(st))
    story.append(t)
    story.append(NextPageTemplate("two"))
    story.append(PageBreak())

    # Region pages, two columns
    story.append(p("Region by region", "h1"))
    story.append(p("Only what differs from the common questions. Each danger sign is the rule's own description. "
                   "Tick <b>OK</b> or <b>Chg</b> (change), and write the change with its item number in the "
                   "region's box. Exact patient wording: appendix file.", "small"))
    story.append(Spacer(1, 4))
    for key, name, bank, rules, questions, all_rules in regions:
        story.extend(region_block(name, questions, all_rules))
    return story


def region_only_rules(all_rules):
    return [r for r in all_rules if not (len(r["all"]) == 1 and r["all"][0]["questionId"] in COMMON_IDS)]


def unruled_provisional_questions(questions, all_rules):
    used = {c["questionId"] for r in all_rules for c in r["all"]}
    return [q for q in questions if q["tier"] != "context" and q["questionId"] not in COMMON_IDS
            and q["questionId"] not in used and (q.get("provisional") or is_unsourced(q))]


COL_W = 90 * mm  # width of one region column


def region_block(name, questions, all_rules):
    """One region in a half-page column: bands Check closely / Emergency / Urgent / Points, tick boxes, notes box."""
    qmap = {q["questionId"]: q for q in questions}
    rules = region_only_rules(all_rules)
    prov = [r for r in rules if rule_is_provisional(r, qmap)]
    prov_q = unruled_provisional_questions(questions, all_rules)
    rest = [r for r in rules if r not in prov]
    counts = {}
    for r in rest:
        counts[source_name(r["source"])] = counts.get(source_name(r["source"]), 0) + 1
    default_src = max(counts, key=counts.get) if counts else ""

    widths = [6 * mm, COL_W - 6 * mm - 2 * 8 * mm, 8 * mm, 8 * mm]
    rows = [[p("#", "hdr"), p("Danger sign", "hdr"), p("OK", "hdr"), p("Chg", "hdr")]]
    st = grid_style(pad=1.4)
    n = 0

    def band(label, color, bg):
        rows.append([p(f'<font color="{hexc(color)}"><b>{label}</b></font>', "tight"), "", "", ""])
        i = len(rows) - 1
        st.extend([("SPAN", (0, i), (-1, i)), ("BACKGROUND", (0, i), (-1, i), bg)])

    def item(text):
        nonlocal n
        n += 1
        rows.append([p(str(n), "tight"), p(text, "tight"), p(BOX, "tight"), p(BOX, "tight")])

    def rule_text(r, show_level, mark_source):
        extra = []
        if len(r["all"]) > 1:
            extra.append("two answers together")
        src = source_name(r["source"])
        if mark_source and src != default_src:
            extra.append("source: " + short_title(src))
        lead = ""
        if show_level or "points" in r:
            lead = outcome(r, short=True) + " · "
        note = f" <font size='6.8' color='#5F6B7A'>({esc('; '.join(extra))})</font>" if extra else ""
        return lead + esc(sign_text(r)) + note

    if prov or prov_q:
        band("Please check these closely (no published source)", AMBER, AMBER_BG)
        for r in prov:
            item(rule_text(r, True, False))
        for q in prov_q:
            item(esc(q["wording"]) + " <font size='6.8' color='#5F6B7A'>(no direct result)</font>")
    for lvl, color in (("EMERGENCY", RED), ("URGENT", ORANGE)):
        group = [r for r in rest if r.get("level") == lvl]
        if group:
            band(lvl.capitalize(), color, HEAD_BG)
            for r in group:
                item(rule_text(r, False, True))
    other = [r for r in rest if "level" in r and r["level"] not in LEVEL_ORDER]
    for r in other:
        item(rule_text(r, True, True))
    pts = [r for r in rest if "points" in r]
    if pts:
        band("Points (added together)", AMBER, HEAD_BG)
        for r in pts:
            item(rule_text(r, False, True))
    t = Table(rows, colWidths=widths, repeatRows=1)
    t.setStyle(TableStyle(st))

    box = Table([
        [p("<b>Changes</b> (item number and what to change) <b>and missing danger signs:</b>", "tight")],
        [""], [""], [""],
        [p(f"{BOX} Approved as is &nbsp; {BOX} With changes &nbsp; {BOX} Not approved &nbsp; Initials: ______",
           "tight")],
    ], colWidths=[COL_W], rowHeights=[None, 12, 12, 12, None])
    box.setStyle(TableStyle([("BOX", (0, 0), (-1, -1), 0.6, INK), ("LINEBELOW", (0, 1), (0, 3), 0.3, LINE),
                             ("TOPPADDING", (0, 0), (-1, -1), 2.5), ("BOTTOMPADDING", (0, 0), (-1, -1), 2.5),
                             ("LEFTPADDING", (0, 0), (-1, -1), 3)]))
    head = [p(esc(name), "h2"),
            p(f"Source unless stated: {esc(short_title(default_src))}", "small"), Spacer(1, 1.5)]
    return [CondPageBreak(40 * mm), *head, t, Spacer(1, 2), KeepTogether([box]), Spacer(1, 6)]


def short_title(title, limit=48):
    """Shorten a long source title for display (the appendix keeps it whole)."""
    if len(title) <= limit:
        return title
    cut = title[:limit].rsplit(" ", 1)[0].rstrip(",;:")
    return cut + "…"


# --------------------------------------------------------------------------- appendix (full tables)

TIER_LABEL = {"hardStop": "Stop", "weighted": "Points", "gateway": "Opener"}


def appendix_story():
    story = [p("Appendix: every safety question as the patient sees it", "title"),
             p("Companion to the short review document. Draft, awaiting clinician review. Demo only, not used on "
               "real patients. The short document is where to sign; this file is for reference and for wording "
               "changes.", "sub"), Spacer(1, 6)]
    for line in [
        ("<b>Type:</b> Stop = can stop the app on its own; Points = adds to the points total; Opener = a "
        "screening question whose Yes or Not sure opens the detail questions listed."),
        "<b>Asked:</b> “Always”, or only after an earlier answer (Q numbers refer to the same region's table).",
        ("<b>Not sure</b> is offered on every question and there is no Skip. On a Stop question it is asked again "
        "once with the grey explanation; a second Not sure gives “talk to a doctor”. On a Points question it "
        "counts half the points."),
        f"<font color='{hexc(AMBER)}'><b>* provisional</b></font> = a team choice without a published source.",
    ]:
        story.append(p("•&nbsp; " + line, "body"))
        story.append(Spacer(1, 1.5))
    story.append(PageBreak())
    for i, (key, name) in enumerate(REGIONS):
        appendix_region(key, name, story)
        if i < len(REGIONS) - 1:
            story.append(PageBreak())
    return story


def appendix_region(key, name, story):
    bank, rules, questions, all_rules = region_data(key)
    context = [q for q in questions if q["tier"] == "context"]
    asked = [q for q in questions if q["tier"] != "context"]
    qmap = {q["questionId"]: q for q in questions}
    num = {q["questionId"]: i + 1 for i, q in enumerate(asked)}
    single, combos, combo_ids, children = {}, [], {}, {}
    for r in all_rules:
        if len(r["all"]) == 1:
            single.setdefault(r["all"][0]["questionId"], []).append(r)
        else:
            combos.append(r)
    for i, r in enumerate(combos):
        for c in r["all"]:
            combo_ids.setdefault(c["questionId"], []).append(f"C{i + 1}")
    for q in asked:
        for c in q.get("askWhen", []):
            children.setdefault(c["questionId"], []).append(q["questionId"])

    n_stop = sum(1 for r in all_rules if "level" in r)
    story.append(p(esc(name), "h1"))
    story.append(p(f"{len(asked)} questions · {n_stop} hard-stop rules · {len(all_rules) - n_stop} points rules · "
                   f"bank {esc(bank['contentVersion'])}, rules {esc(rules['contentVersion'])}", "sub"))
    story.append(Spacer(1, 4))
    rows = [[p("#", "hdr"), p("Question shown to the patient (answer choices)", "hdr"), p("Asked", "hdr"),
             p("Type", "hdr"), p("Answer → result", "hdr"), p("OK", "hdr"), p("Change / remove / comment", "hdr")]]
    for q in asked:
        qid = q["questionId"]
        txt = f"<b>{esc(q['wording'])}</b>"
        if q["type"] == "choice":
            txt += '<br/><font color="#5F6B7A">' + " &nbsp;|&nbsp; ".join(esc(o["label"]) for o in q["options"]) \
                + "</font>"
        elif q["type"] == "yesno":
            txt += '<br/><font color="#5F6B7A">Yes &nbsp;|&nbsp; No</font>'
        elif q["type"] in ("number", "duration"):
            txt += f'<br/><font color="#5F6B7A">Number {q.get("min")} to {q.get("max")} ' \
                   f'{esc(q.get("unit", ""))}</font>'
        if q["tier"] == "hardStop" and q.get("clarification"):
            txt += f'<br/><font size="7.2" color="#5F6B7A"><i>If Not sure, asked again with: ' \
                   f'{esc(q["clarification"])}</i></font>'
        src = source_name(q.get("source"))
        prov = q.get("provisional") or is_unsourced(q) or any(rule_is_provisional(r, qmap) for r in single.get(qid, []))
        flag = f' &nbsp;<font color="{hexc(AMBER)}"><b>* provisional</b></font>' if prov else ""
        txt += f'<br/><font size="7.2" color="#5F6B7A">Source: {esc(src)}</font>{flag}'
        if q.get("required"):
            when = "Always"
        elif q.get("askWhen"):
            parts = [cond_text(c, qmap, num) + (" or Not sure" if c.get("orUnknown") else "") for c in q["askWhen"]]
            when = "If " + "<br/>or ".join(esc(x) for x in parts)
        else:
            when = "Optional"
        res = [f"{esc(cond_text(r['all'][0], qmap))} → {outcome(r)}" for r in single.get(qid, [])]
        if qid in combo_ids:
            res.append("Combined: " + ", ".join(combo_ids[qid]) + " (below)")
        if children.get(qid):
            res.append("Opens " + ", ".join(f"Q{num[c]}" for c in children[qid]))
        if not res:
            res.append('<font color="#5F6B7A">no direct result</font>')
        rows.append([p(str(num[qid]), "cellb"), p(txt), p(when), p(TIER_LABEL.get(q["tier"], q["tier"])),
                     p("<br/>".join(res)), "", ""])
    t = Table(rows, colWidths=[8 * mm, 96 * mm, 35 * mm, 14 * mm, 50 * mm, 11 * mm, 59 * mm], repeatRows=1)
    st = grid_style()
    st += [("BACKGROUND", (0, i), (4, i), ZEBRA) for i in range(2, len(rows), 2)]
    t.setStyle(TableStyle(st))
    story.append(t)
    if combos:
        crow = [[p("#", "hdr"), p("Combination of answers", "hdr"), p("Result", "hdr"), p("Source", "hdr"),
                 p("OK", "hdr"), p("Change / comment", "hdr")]]
        for i, r in enumerate(combos):
            conds = " <b>and</b> ".join(esc(cond_text(c, qmap, num)) for c in r["all"])
            src = esc(source_name(r.get("source")))
            if rule_is_provisional(r, qmap):
                src += f' <font color="{hexc(AMBER)}"><b>* provisional</b></font>'
            crow.append([p(f"C{i + 1}", "cellb"),
                         p(f"{conds}<br/><font size='7.2' color='#5F6B7A'>{esc(r['description'])}</font>"),
                         p(outcome(r)), p(src), "", ""])
        ct = Table(crow, colWidths=[10 * mm, 112 * mm, 24 * mm, 41 * mm, 11 * mm, 75 * mm], repeatRows=1)
        ct.setStyle(TableStyle(grid_style()))
        story.append(KeepTogether([p("Rules that need two answers together", "h2"), ct]))
    if context:
        story.append(Spacer(1, 4))
        story.append(p("Also recorded but never used for safety: " +
                       " · ".join(esc(q["wording"]) for q in context), "small"))


# --------------------------------------------------------------------------- build

def git_sha():
    try:
        return subprocess.run(["git", "rev-parse", "--short", "HEAD"], cwd=ROOT, capture_output=True, text=True,
                              check=True).stdout.strip()
    except (OSError, subprocess.CalledProcessError):
        return "unknown"


def footer(label, sha, pagesize):
    def draw(canvas, doc):
        canvas.saveState()
        canvas.setFont("Body", 7)
        canvas.setFillColor(GREY)
        w, _ = pagesize
        canvas.drawString(12 * mm, 7 * mm, f"ShifaKinetix {label} · draft, awaiting clinician review · "
                                           f"generated from shared/ at commit {sha}")
        canvas.drawRightString(w - 12 * mm, 7 * mm, f"Page {doc.page}")
        canvas.restoreState()
    return draw


def main():
    global S
    _register_fonts()
    S = _styles()
    sha = git_sha()
    OUT_DIR.mkdir(parents=True, exist_ok=True)

    size = A4
    doc = BaseDocTemplate(str(SHORT_PDF), pagesize=size, leftMargin=12 * mm, rightMargin=12 * mm,
                          topMargin=11 * mm, bottomMargin=13 * mm,
                          title="ShifaKinetix: clinician review of the safety questions and rules",
                          author="ShifaKinetix team", subject="Draft, awaiting clinician review")
    f = footer("clinician review", sha, size)
    x, y, w, h = doc.leftMargin, doc.bottomMargin, doc.width, doc.height
    gap = w - 2 * COL_W
    doc.addPageTemplates([
        PageTemplate("one", frames=[Frame(x, y, w, h, id="full")], onPage=f),
        PageTemplate("two", frames=[Frame(x, y, COL_W, h, id="left", leftPadding=0, rightPadding=0),
                                    Frame(x + COL_W + gap, y, COL_W, h, id="right", leftPadding=0,
                                          rightPadding=0)], onPage=f),
    ])
    doc.build(short_story(sha))

    size = landscape(A4)
    doc = SimpleDocTemplate(str(APPENDIX_PDF), pagesize=size, leftMargin=12 * mm, rightMargin=12 * mm,
                            topMargin=11 * mm, bottomMargin=13 * mm,
                            title="ShifaKinetix: appendix, every safety question",
                            author="ShifaKinetix team", subject="Draft, awaiting clinician review")
    f = footer("clinician review appendix", sha, size)
    doc.build(appendix_story(), onFirstPage=f, onLaterPages=f)
    print(f"Wrote {SHORT_PDF.relative_to(ROOT)} and {APPENDIX_PDF.relative_to(ROOT)} (commit {sha})")


if __name__ == "__main__":
    main()
