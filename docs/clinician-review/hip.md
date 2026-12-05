# Hip and groin: one-page review brief

**Draft, awaiting clinician review. Demo only, not for real patients. Nothing here is approved.**
Content version: `hip-2-universal`. Review date, reviewer and decisions: **pending** (see `review-log.csv`, region `hip`).

## What this region contains
- **Red-flag questions:** 26 (2 context, 3 gateway, 14 hardStop, 7 weighted). Fixed wording, never skippable, "Not sure" never counts as safe.
- **Gate rules:** 22: 8 emergency (call emergency help), 6 urgent (see a doctor today), 8 points-based (2 points = soon, 4 points = urgent).
- **Muscle narrowing:** 15 muscles, 6 movements, 3 cluster(s), 12 location and pattern questions.

## Sources
- 84 cited (item counts).
- `cited` means a source is recorded, not that the source was checked by a clinician. `unsourced` and `to verify` items need a source or a decision.

## Region note from the author
Hip and groin safety questions (gate contract v2), built from the NHS hip-pain page (999, urgent and see-a-GP lists, last reviewed 20 November 2025). There is no NHS groin-pain page, so the groin signs come from the NHS hernia page (urgent 111 list, last reviewed 19 May 2026) and the NHS testicle-pain page (999 and urgent lists, last reviewed 26 June 2025). Severe pain is a pain score of 8 or more (draft cutoff).

## Items that need your attention

| Kind | Ids | Why |
|---|---|---|
| gate question (1) | `onset` | Asks whether the pain followed a fall or injury, which the NHS 999 list depends on. Carries no points on its own. Draft, requires clinician review. |
| gate question (1) | `pain_score` | NHS: 'severe hip pain after a fall or injury' (999) and 'severe hip pain that started suddenly' without a fall (111). Graded score filled from the basics pain score; thresholds are draft software weighting, not validated cutoffs. |
| gate question (1) | `side` | Context capture only. Not asked by the safety check. |
| muscle (15) | `gluteus_maximus`, `gluteus_medius`, `gluteus_minimus`, `tensor_fasciae_latae`, `piriformis`, `deep_lateral_rotators`, `psoas_major`, `iliacus`, `rectus_femoris`, `sartorius`, `adductor_longus`, `adductor_brevis`, `adductor_magnus`, `pectineus`, `gracilis` | Referral zone not entered. |

## Please decide
1. Are any danger signs missing for this region (omissions are the worst error)?
2. Is each emergency, urgent and points level right? Is any rule too cautious or not cautious enough?
3. Is each question's wording clear and safe for a patient? Urdu and Roman Urdu are reviewed separately.
4. Are the muscle lists, movements and clusters reasonable, and the routed muscles right?
5. For every `unsourced` or `to verify` item: give a source, change it, or remove it.

Record each decision in `review-log.csv` (columns: Keep / Change / Remove / Needs source (written by the named clinician only)). A clinician's name and role go in the reviewer column. No item is called approved or validated until that is filled in.
