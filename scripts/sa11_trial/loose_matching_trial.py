"""SA-11 evidence: would a looser, RULE-BASED matcher (no model, no outside service) catch more of the made-up danger sentences, and
how many more ordinary sentences would it wrongly flag?  Prototype in the scratchpad only: nothing in the repo changes.

Variants (each only decides whether a FIXED question is opened, as today):
  exact : today's matcher (whole phrase, words in order)
  loose : every meaningful word of a phrase appears in the text, in any order, within a window of W words, after a light stemming
Usage (from the repo root, with the server requirements installed): python scripts/sa11_trial/loose_matching_trial.py ."""

import json
import re
import sys
from pathlib import Path

repo = Path(sys.argv[1])
sys.path.insert(0, str(repo / "server"))
from app import phrase_detector  # noqa: E402
from app.gate import BANKS, SHARED_DIR  # noqa: E402

SETS = json.loads((Path(__file__).resolve().parent / "sentences.json").read_text(encoding="utf-8"))
DRAFT = json.loads((SHARED_DIR / "red_flag_phrases_draft_s10.json").read_text(encoding="utf-8"))["entries"]
STOP = set("i my me the a an is are was were am be been has have had to of in on at it its this that these those and or for with very really "
           "just even all so do does did am your you after since when while because but if then than as by from into up out".split())
WINDOW = 6


def stem(word):
    for suffix in ("ing", "ed", "es", "s"):
        if word.endswith(suffix) and len(word) - len(suffix) >= 3:
            return word[: -len(suffix)]
    return word


def tokens(text):
    return [stem(w) for w in phrase_detector.normalize(text).split() if w not in STOP]


def entries_for(region):
    have = {e["id"] for e in phrase_detector.ENTRIES}
    pool = [*phrase_detector.ENTRIES, *(e for e in DRAFT if e["id"] not in have and e["region"] == region)]
    return [e for e in pool if phrase_detector._serves(e, region)]


def loose_hits(text, entries):
    words = tokens(text)
    hits = set()
    for e in entries:
        if e["lang"] != "en" and not any(ord(c) > 127 for c in text) and e["lang"] == "ur":
            continue
        for phrase in e["phrases"]:
            need = set(tokens(phrase))
            if not need or len(need) < 2:  # a single word is matched exactly by today's matcher already
                continue
            positions = [i for i, w in enumerate(words) if w in need]
            if len({words[i] for i in positions}) < len(need):
                continue
            span = [i for i in positions]
            # smallest window containing every needed word
            ok = False
            for i in positions:
                window = {words[j] for j in positions if i <= j < i + WINDOW}
                if need <= window:
                    ok = True
                    break
            if ok:
                hits.add((e["questionId"], e["value"]))
                break
    return hits


rows = []
for region, sets in SETS.items():
    # the draft is loaded next to the live list for this run, as in measure_region.py
    pool = entries_for(region)
    phrase_detector._PATTERNS = phrase_detector._compile([*phrase_detector.ENTRIES, *(e for e in pool if e.get("region") == region and e not in phrase_detector.ENTRIES)])
    phrase_detector.READY_REGIONS = frozenset({*phrase_detector.READY_REGIONS, region})
    phrase_detector._patterns_for.cache_clear()
    entries = entries_for(region)

    def exact(t):
        return {(h.question_id, h.value) for h in phrase_detector.detect(t, region)}

    def either(t):
        return exact(t) | loose_hits(t, entries)

    danger, ordinary = sets["danger"], sets["ordinary"]
    e_c = sum(1 for t, _ in danger if exact(t))
    l_c = sum(1 for t, _ in danger if either(t))
    e_a = sum(1 for t in ordinary if exact(t))
    l_a = sum(1 for t in ordinary if either(t))
    wrong = sum(1 for t, q in danger if either(t) and q not in {x[0] for x in either(t)})
    rows.append((region, len(danger), e_c, l_c, len(ordinary), e_a, l_a, wrong))
    newly_alarms = [t for t in ordinary if either(t) and not exact(t)]
    if newly_alarms:
        print(f"  new false alarms in {region}:", newly_alarms)

print("\n| Region | Danger sentences | Exact catches | Looser catches | Ordinary sentences | Exact false alarms | Looser false alarms |")
print("|---|---|---|---|---|---|---|")
tot = [0] * 6
for region, n, ec, lc, m, ea, la, wrong in rows:
    print(f"| {region} | {n} | {ec} | {lc} | {m} | {ea} | {la} |")
    for i, v in enumerate((n, ec, lc, m, ea, la)):
        tot[i] += v
print(f"| **all** | {tot[0]} | {tot[1]} | {tot[2]} | {tot[3]} | {tot[4]} | {tot[5]} |")
