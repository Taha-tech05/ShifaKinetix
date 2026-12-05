# Neck: one-page review brief

**Draft, awaiting clinician review. Demo only, not for real patients. Nothing here is approved.**
Content version: `neck-4-universal`. Review date, reviewer and decisions: **pending** (see `review-log.csv`, region `neck`).

## What this region contains
- **Red-flag questions:** 25 (2 context, 1 gateway, 14 hardStop, 8 weighted). Fixed wording, never skippable, "Not sure" never counts as safe.
- **Gate rules:** 22: 7 emergency (call emergency help), 7 urgent (see a doctor today), 8 points-based (2 points = soon, 4 points = urgent).
- **Muscle narrowing:** 5 muscles, 6 movements, 1 cluster(s), 10 location and pattern questions.

## Sources
- 69 cited (item counts).
- `cited` means a source is recorded, not that the source was checked by a clinician. `unsourced` and `to verify` items need a source or a decision.

## Region note from the author
Neck safety questions (gate contract v2). Built from the Canadian C-Spine Rule (Stiell et al. 2001, https://pubmed.ncbi.nlm.nih.gov/11597285/) for neck injuries, the NHS meningitis page (999 list, last reviewed 12 June 2026) and the NHS neck-pain page (see-a-GP list only, last reviewed 27 April 2023, past its stated review date). The low-risk factors of the rule are not used; the rotation step is asked after any injury, which is more cautious. The pain score carries no points because no neck source gives one.

## Items that need your attention

| Kind | Ids | Why |
|---|---|---|
| gate question (1) | `onset` | Asks whether the pain followed an injury, which decides whether the Canadian C-Spine Rule questions apply. Carries no points on its own. Draft, requires clinician review. |
| gate question (1) | `cannot_turn` | The Canadian C-Spine Rule's last step ('actively rotate neck 45 degrees to the left and right') is an examiner's test. Provisional change (D3): the patient reports what they have already noticed and is told not to try it, so the app never asks someone with a possible neck injury to move the neck. Asked after any injury, which is more cautious. Not validated as self-assessment. Draft, requires clinician review. |
| muscle (5) | `sternocleidomastoid`, `scalenes`, `splenius_capitis`, `longissimus_capitis`, `trapezius_upper` | Referral zone not entered. |

## Please decide
1. Are any danger signs missing for this region (omissions are the worst error)?
2. Is each emergency, urgent and points level right? Is any rule too cautious or not cautious enough?
3. Is each question's wording clear and safe for a patient? Urdu and Roman Urdu are reviewed separately.
4. Are the muscle lists, movements and clusters reasonable, and the routed muscles right?
5. For every `unsourced` or `to verify` item: give a source, change it, or remove it.

Record each decision in `review-log.csv` (columns: Keep / Change / Remove / Needs source (written by the named clinician only)). A clinician's name and role go in the reviewer column. No item is called approved or validated until that is filled in.
