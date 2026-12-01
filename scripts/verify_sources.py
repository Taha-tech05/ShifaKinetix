"""Source re-verification: checks that every cited page still loads and still says what we quote from it.

For every region it reads shared/*.json, downloads each cited page once (curl; PubMed through the official NCBI
E-utilities interface, because PubMed blocks plain downloads), and checks three kinds of quoted text:
  - sourceSection  (the heading we say the item comes from)
  - adaptation     (text in quotation marks inside an adaptation note)
  - action         (the muscle action text taken from OpenStax / Elsevier)
Each check is "found" (verbatim, after ignoring case and punctuation), "close" (80% or more of the word groups appear:
a paraphrase or a table cell split) or "not found". Nothing is changed in shared/*.json. The output is a CSV for a person
to read: a "not found" row is a question, not an error. Needs network access, so it is not part of the test suite.

Run from the repository root:  python scripts/verify_sources.py <empty work folder> [output.csv]
Downloaded pages are untrusted data: they are only read as text, never run.
"""

import csv
import html
import json
import re
import subprocess
import sys
import urllib.request
import xml.etree.ElementTree as ET
from pathlib import Path

import bs4
import pypdf

sys.path.insert(0, str(Path(__file__).resolve().parent))
from bank_files import merged  # noqa: E402

ROOT = Path(__file__).resolve().parent.parent
SHARED = ROOT / "shared"
REGIONS = ("shoulder", "knee", "lumbar", "ankle", "neck", "hip", "elbow", "wrist", "chest", "abdomen", "calf", "forearm", "head")
URL = re.compile(r"https?://[^\s;,)\]]+")
LABEL = re.compile(r"^(movement|target motion direction|figure \d+\.\d+ image description|table|results|main results|patients|participants|"
                   r"conclusion|methods|outcome measures|setting|design)\s*[:\-]?\s*", re.I)


def files(region):
    if region == "shoulder":
        return "questions_shoulder.json", "gate_rules.json", "narrowing_shoulder.json"
    return f"questions_{region}.json", f"gate_rules_{region}.json", f"narrowing_{region}.json"


def norm(text):
    text = text.lower().replace("’", "'").replace("‘", "'").replace("–", "-").replace("—", "-").replace("\xa0", " ")
    return re.sub(r"\s+", " ", re.sub(r"[^a-z0-9 ]+", " ", text)).strip()


def urls_in(text):
    return [u.rstrip(".") for u in URL.findall(text or "")]


def load(name):
    return json.loads((SHARED / name).read_text(encoding="utf-8"))


def collect():
    """All checks to run: (region, kind, id, what, text, urls)."""
    checks = []
    for region in REGIONS:
        qf, rf, nf = files(region)
        questions, rules = merged(region)  # includes the shared universal questions a bank takes
        for q in questions["questions"]:
            us = urls_in(" ".join([q.get("source", ""), *q.get("additionalSources", [])]))
            if q.get("sourceSection"):
                checks.append((region, "gate question", q["questionId"], "sourceSection", q["sourceSection"], us))
            for f in quotes(q.get("adaptation", "")):
                checks.append((region, "gate question", q["questionId"], "adaptation quote", f, us))
        for r in rules["rules"]:
            for f in quotes(r.get("description", "")):
                checks.append((region, "gate rule", r["ruleId"], "description quote", f, urls_in(r.get("source"))))
        nar = load(nf)
        for m in nar["muscles"]:
            act = m.get("action", "")
            body = act.split("Body text:")[-1] if "Body text:" in act else act
            if body.startswith("Table") and ":" in body:
                body = body.split(":", 1)[1]
            for seg in re.split(r"(?<=[.;])\s+", body):
                seg = seg.strip().rstrip(".;")
                if len(norm(seg)) >= 20:
                    checks.append((region, "muscle", m["id"], "action text", seg, urls_in(m.get("actionSource") or m.get("source"))))
        for mv in nar["movements"]:
            for f in quotes(mv.get("adaptation", "")):
                checks.append((region, "movement", mv["id"], "adaptation quote", f, urls_in(mv.get("source"))))
    return checks


def quotes(text):
    return re.findall(r"'([^']{12,})'", text) + re.findall(r'"([^"]{12,})"', text) + re.findall(r"“([^”]{12,})”", text)


def fetch(urls, work):
    work.mkdir(parents=True, exist_ok=True)
    pages, status = {}, {}
    pubmed = {u.rstrip("/").split("/")[-1]: u for u in urls if "pubmed.ncbi.nlm.nih.gov" in u}
    if pubmed:
        api = "https://eutils.ncbi.nlm.nih.gov/entrez/eutils/efetch.fcgi?db=pubmed&retmode=xml&id=" + ",".join(pubmed)
        root = ET.fromstring(urllib.request.urlopen(urllib.request.Request(api, headers={"User-Agent": "source-check/1.0"}), timeout=60).read())
        for art in root.findall(".//PubmedArticle"):
            pid = art.findtext(".//PMID")
            text = "".join(art.find(".//ArticleTitle").itertext()) + " " + " ".join("".join(t.itertext()) for t in art.findall(".//AbstractText"))
            if pid in pubmed:
                pages[pubmed[pid]], status[pubmed[pid]] = norm(text), "200 (abstract via NCBI)"
    for i, u in enumerate(sorted(set(urls) - set(pubmed.values()))):
        path = work / f"page{i}.bin"
        r = subprocess.run(["curl", "-sL", "-m", "40", "-A", "Mozilla/5.0 (source check)", "-o", str(path), "-w", "%{http_code}", u],
                           capture_output=True, text=True)
        status[u] = r.stdout.strip() or "error"
        raw = path.read_bytes() if path.exists() else b""
        try:
            if raw[:4] == b"%PDF":
                text = " ".join((p.extract_text() or "") for p in pypdf.PdfReader(str(path)).pages)
            else:
                soup = bs4.BeautifulSoup(raw, "html.parser")
                for tag in soup(["style"]):
                    tag.decompose()
                # Some pages (OpenStax) hold the article inside script/noscript blocks, so the raw text is searched as well.
                text = soup.get_text(" ") + " " + html.unescape(raw.decode("utf-8", "replace"))
        except Exception:
            text = ""
        pages[u] = norm(text)
    return pages, status


def shingles(text, k=3):
    words = text.split()
    return {" ".join(words[i:i + k]) for i in range(max(1, len(words) - k + 1))}


def judge(text, urls, pages):
    n = norm(text)
    if len(n) < 8 or not urls:
        return "skipped", 0.0
    if any(n in pages.get(u, "") for u in urls):
        return "found", 1.0
    best = 0.0
    pieces = [p for p in re.split(r"[;:/()…]|\.\.\.", text) if len(norm(p)) >= 8] or [text]
    for u in urls:
        page = pages.get(u, "")
        total = hit = 0
        for p in pieces:
            g = shingles(norm(LABEL.sub("", p.strip())))
            total += len(g)
            hit += sum(1 for s in g if s in page)
        if total:
            best = max(best, hit / total)
    return ("close" if best >= 0.8 else "not found"), round(best, 2)


def main():
    work = Path(sys.argv[1])
    if work.exists() and any(work.iterdir()):
        sys.exit("The work folder must be new or empty.")
    out = Path(sys.argv[2]) if len(sys.argv) > 2 else ROOT / "docs" / "source-verification-checks.csv"
    checks = collect()
    urls = sorted({u for c in checks for u in c[5]})
    pages, status = fetch(urls, work)
    rows = []
    for region, kind, iid, what, text, us in checks:
        result, score = judge(text, us, pages)
        also = [u for u, p in pages.items() if u not in us and norm(text) in p] if result != "found" and len(norm(text)) >= 8 else []
        rows.append({"region": region, "kind": kind, "id": iid, "checked": what, "text": re.sub(r"\s+", " ", text)[:200], "cited_source": " ".join(us),
                     "result": result, "overlap": score, "found_on_other_page": " ".join(also)})
    with open(out, "w", encoding="utf-8-sig", newline="") as f:
        w = csv.DictWriter(f, fieldnames=list(rows[0]), lineterminator="\n")
        w.writeheader()
        w.writerows(rows)
    print("pages:", len(urls), "| not 200:", {u: s for u, s in status.items() if not s.startswith("200")})
    counts = {}
    for r in rows:
        counts[(r["checked"], r["result"])] = counts.get((r["checked"], r["result"]), 0) + 1
    for k, v in sorted(counts.items()):
        print(k, v)
    print("wrote", out)


if __name__ == "__main__":
    main()
