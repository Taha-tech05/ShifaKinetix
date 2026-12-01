# Source re-verification pass (all 13 regions)

Draft, awaiting clinician review. Demo only, not for real patients. This is a check of whether our cited pages still say what we quote from them. It is not clinical review, and it approves nothing.

Run on 2026-11-22 with `scripts/verify_sources.py`. Row-by-row results: `source-verification-checks.csv`. No data file was changed by this pass.

## What was checked

1. **Every cited page loads.** 35 distinct pages (NHS, Leicestershire NHS Trust leaflets, OpenStax, Elsevier, StatPearls, 4 PubMed papers). All 35 loaded. PubMed blocks plain downloads, so the 4 papers were read through the official NCBI interface (title and abstract).
2. **Quoted text still appears on the page.** Three kinds: the heading we name (`sourceSection`), words in quotation marks inside an adaptation note, and the muscle action text.
3. **Every emergency rule against the page's emergency list.** Done by reading, for all 15 pages that back an EMERGENCY rule.
4. **The two journal citations without a link** (Michener 2009, Hegedus 2012), looked up in PubMed.

## Results

| Check | Verbatim | Close (paraphrase or table cell) | Not found | Skipped |
|---|---|---|---|---|
| Muscle action text (212) | 174 | 27 | 11 | 0 |
| Quotes in adaptation notes (179) | 154 | 1 | 24 | 0 |
| Headings named as `sourceSection` (260) | 138 | 71 | 22 | 29 (a label such as "Context", no heading) |

- **Emergency rules: all match.** Every EMERGENCY rule corresponds to an item the cited NHS page lists under "Call 999 or go to A&E": heart attack, DVT, sprains and strains, back pain, meningitis, hip pain, testicle pain, elbow and arm pain, chest pain, costochondritis, stomach ache, headaches, head injury. Two rules come from the Leicestershire leaflets (see finding 5).
- **Citations verified:** Hegedus 2012, Br J Sports Med 46(14):964-978; Michener 2009, Arch Phys Med Rehabil 90(11):1898-1903. The PubMed abstracts for the Ottawa knee rule (1995), the Ottawa ankle rule paper (1992), the Canadian C-spine rule (2001) and the seated straight leg raise paper (2007) contain the terms we rely on (age 55, fibula, patella, 90 degrees, malleolus, navicular, paraesthesia, 45 degrees, seated versus supine).
- Most "not found" rows are not errors. They are paraphrases, quotes that come from a second page, or our own labels. The findings below are the ones that need a decision.

## Findings that need a decision

1. **Forearm bank: altered words inside quotation marks (6 places).** The adaptation notes put "forearm" into text quoted from pages that say "arm" or "elbow" (for example `'your forearm tingles or feels numb'`, where NHS says "your arm tingles or feels numb"). The notes do say the source was applied from the arm and elbow pages, but the quotation marks make it look verbatim. Questions: `numb_arm`, `snap_shape` (2), `swelling_fever`, `severe_move`, `history_serious`. Fix: take the quotation marks off the altered words, or quote the original wording and say "applied to the forearm".
2. **A second source is named only in the note, not in the `source` field (10 questions).** Abdomen `sudden_severe` and `sepsis_signs` also rely on the NHS appendicitis page. Elbow, forearm and wrist rely on the Leicestershire PDFs. Head `vision_problems` and `jaw_eating_scalp` rely on the NHS TMD page. The quotes are real on those pages, but the review log and the source test only see the first URL. Fix: list both URLs, if the source test and loaders accept it (Saud to confirm).
3. **Shoulder headings are our own labels (17 rows).** `sourceSection` says "Urgent advice / symptom history" and "When to seek medical attention". The NHS page uses "Immediate action required" and "Urgent advice"; the Leicestershire page says "When should I seek urgent medical advice?". Harmless to patients; fix the labels so a reviewer can find the section.
4. **Calf leaflet heading has a typo in the source.** The leaflet says "urgent medial advice". Our label spells it correctly. No action.
5. **Severity wording differs between sources and rules. This is for the doctor.**
   - The Leicestershire calf leaflet says go to **A&E straight away** for sudden swelling, redness and heat in the calf, severe pain after an injury, and being unable to put weight on the leg. Our calf rules for these are URGENT ("see a doctor today"), following the project convention that A&E and 111 lists map to URGENT. The NHS DVT page, by contrast, says "urgent GP appointment or NHS 111" for calf symptoms on their own.
   - The same leaflet (calf) and the Leicestershire back pain leaflet (lumbar) put some A&E-only items, bladder or bowel changes and severe leg weakness, at EMERGENCY. So A&E-only lists are not treated alike across rules. That direction is the cautious one, but it is inconsistent.
   - The leaflets say "contact your GP or call 111 **urgently**" for a history of cancer, HIV, TB or inflammatory arthritis, feeling unwell, and worsening leg weakness. The lumbar and calf rules give these 2 points, which is SOON, not URGENT. This matches the project's "ordinary symptoms" convention but not the word "urgently".
   - Please ask the doctor which level each of these should have.
6. **Ankle "4 steps".** The ankle weight-bearing question cites NHS ("you are not able to walk") and says the 4-step wording follows the Ottawa Ankle Rule. The cited 1992 abstract only says "unable to bear weight both immediately after the injury and in the ED". The number 4 is not in anything we cite. A source for it is needed, or the wording should say "take steps" without the number. I have not confirmed the number myself.
7. **Shoulder movement sources marked "TO VERIFY" (7 items), including Physiopedia pages.** The project rule is no scraping of Physiopedia. Citing is not scraping, but these pages were never opened and cannot be checked. Michener 2009 and Hegedus 2012 are real and still cited next to them. Fix: drop the Physiopedia mentions, or replace them with a citable source (done, see the end of this report).
8. **Muscle text notes.** Three notes are our own remarks and are not page text: hip `deep_lateral_rotators`, chest `innermost_intercostals` ("the page gives no movement of its own") and the supinator note about a figure description. Real text differences: head `temporalis`, `geniohyoid`, `frontalis`, `occipitalis` are paraphrases of table cells (the wording is in the page's table, split across cells).

## What this pass did not check

- Only the EMERGENCY rules were compared with their page's emergency list. URGENT and points rules were checked only for quoted words, not rule by rule against the page.
- `cited` in the review log still means a source is recorded, not that a clinician checked it.
- The four StatPearls and PubMed clinical claims were checked by keywords in the abstract, not by reading the full papers.
- Pages can change. Rerun `python scripts/verify_sources.py <empty folder>` before the doctor review, and after any region edit.

## Suggested order

1. Fix findings 1, 3 and 7 in the data files (wording and labels only, no gate change). The forearm change touches PR #26's branch, so it needs a decision on where it goes.
2. Ask Saud about finding 2.
3. Put findings 5 and 6 on the doctor's list.

## Fixes made after this pass (branch `feature/A-source-fixes`)

Wording and labels only. No rule, level, question wording shown to patients, or answer format changed.

| Finding | What was changed |
|---|---|
| 1. Altered quotes | `questions_forearm.json` (5 notes) and the elbow and forearm `pain_score` notes now quote the NHS and Leicestershire text as written ("arm", "elbow") and say it is applied to the forearm because no forearm page exists. The calf `pain_score` note quoted "severe after an injury"; the leaflet says "severe pain after an injury", so it now does too. |
| 3. Shoulder headings | `questions_shoulder.json`: `sourceSection` now holds the pages' real headings: "Urgent advice: Ask for an urgent GP appointment or get help from NHS 111 if:" (12 questions), "When should I seek urgent medical advice? (contact your GP or call 111 urgently)" (3) and "Context" for `duration` and `side`. `questions_shoulder.json` is frozen core, so Saud needs to approve this label change. |
| Physiopedia (finding 7 above) | `narrowing_shoulder.json`: the three Physiopedia mentions are gone. The three test descriptions that were never checked stay marked "TO VERIFY". Four other shoulder sources are still "TO VERIFY" (belly press, forward raise, teres minor, posterior cuff group). |

Rerun of `scripts/verify_sources.py` after the fixes: headings not found fell from 22 to 5 (all five are the calf leaflet's own typo "medial"); quotes not found fell from 24 to 18 (all 18 are quotes taken from a second page named in the note, or a shortened heading, as described in finding 2).

Not fixed here: findings 2, 4, 5 and 6 above (second source field, severity levels, the "4 steps" number). They need Saud or the doctor.

## Rerun on 2026-11-30 (ZD-7)

Draft, awaiting clinician review. This is a text check, not a clinical review.

- **The script had stopped working.** #100 (ZD-2) made it read the banks through `bank_files.merged` but left out the import, so it failed with `NameError` before checking anything. Fixed, with a test in `server/tests/test_bank_files.py` that builds the list of checks without the network (skipped where `bs4` or `pypdf` is not installed; they are not server requirements).
- **All 35 pages loaded.** `source-verification-checks.csv` is replaced with this run (699 rows). No check that was in the earlier file changed its result.

| Checked | Verbatim | Close | Not found | Skipped |
|---|---|---|---|---|
| Muscle action text | 174 | 27 | 11 | 0 |
| Quotes in adaptation notes | 161 | 1 | 18 | 0 |
| Headings named as `sourceSection` | 154 | 74 | 5 | 74 |

- The 5 headings not found are the calf leaflet's own typo (finding 4).
- Three quotes are newly listed as not found: forearm `snap_shape` and `swelling_fever` now quote the elbow wording as written, from the second page named in the note (finding 2); neck `cannot_turn` is a fragment the script cut out between two quote marks.

### State of the open findings

| Finding | State |
|---|---|
| 2. Second source named only in the note | **Open.** Provisional: the note stays as it is. Listing two URLs in `source` needs Saud to confirm the loaders and tests. |
| 5. Severity wording against the rules | **Open, on the doctor list** (`doctor-session.md` rows 8 and 10). No level changed. |
| 6. Ankle "4 steps" | **Open, on the doctor list** (row 10). No cited source for the number has been found or added. |
| Shoulder sources "TO VERIFY" | **Open, left marked.** Seven entries in `shared/narrowing_shoulder.json` and three in `server/data/conditions_shoulder.json`. They were not verified in this pass. |
| Pain referral zones | Empty, as before. Nothing added. |

## Finding 2 fixed (2026-12-01, ZD-7)

Draft, awaiting clinician review. This is a text check, not a clinical review.

- A question that also relies on another page now lists it in a new field, `additionalSources` (a list of links). `source` still holds one link. Suggested by Saud in a group message; agreed by Zaid. No GitHub review by Saud is recorded.
- Added to 13 questions: knee `bend`; elbow and forearm `snap_shape`, `numb_arm`, `swelling_fever`; wrist `lost_feeling`, `shape_colour`; abdomen `sudden_severe`, `sepsis_signs`; head `vision_problems`, `jaw_eating_scalp`. (The first pass counted 10: forearm quotes were fixed afterwards.) No question wording, rule, level or content version changed.
- `verify_sources.py` checks these pages too, and the review log lists them in its source column.
- Rerun the same day: 35 pages loaded. Quotes in adaptation notes: 174 verbatim, 1 close, 5 not found (before: 161 / 1 / 18). The 5 are the neck `cannot_turn` fragment (2 rows) and three head questions quoting a shortened heading. Headings: the 5 not found are still the calf leaflet's typo.
- Shoulder sources "TO VERIFY": **not checked in this step; they stay marked**, as ZD-7 allows.
