# Lower back (lumbar): one-page review brief

**Draft, awaiting clinician review. Demo only, not for real patients. Nothing here is approved.**
Content version: `lumbar-1`. Review date, reviewer and decisions: **pending** (see `review-log.csv`, region `lumbar`).

## What this region contains
- **Red-flag questions:** 22 (1 context, 3 gateway, 8 hardStop, 10 weighted). Fixed wording, never skippable, "Not sure" never counts as safe.
- **Gate rules:** 19: 8 emergency (call emergency help), 0 urgent (see a doctor today), 11 points-based (2 points = soon, 4 points = urgent).
- **Muscle narrowing:** 9 muscles, 6 movements, 2 cluster(s), 10 location and pattern questions.

## Sources
- 60 cited, 9 cited (action) / unsourced (zones) (item counts).
- `cited` means a source is recorded, not that the source was checked by a clinician. `unsourced` and `to verify` items need a source or a decision.

## Region note from the author
Lumbar spine safety questions (gate contract v2). Built from the NHS back-pain page (999, urgent 111 and see-a-GP lists, page last reviewed 5 March 2026); the Finucane et al. (2020) framework https://pubmed.ncbi.nlm.nih.gov/32438853/ is background for the serious-pathology signs. The 999 list (cauda equina signs, chest pain, serious accident) are hard stops at EMERGENCY. The Leicestershire Partnership NHS Trust low back pain leaflet (April 2026) adds severe leg weakness (A&E now) and, as urgent GP or 111 signs, a history of cancer, HIV, TB or inflammatory arthritis and night sweats or loss of appetite. That leaflet also lists unexplained weight loss as urgent while the NHS page says see a GP; weight loss is kept at 1 point and flagged for the doctor.

## Items that need your attention

| Kind | Ids | Why |
|---|---|---|
| gate question (1) | `onset` | NHS lists back pain that 'started after a serious accident, such as a car accident' as a 999 sign; a minor strain is not. Carries no points on its own otherwise. Draft, requires clinician review. |
| gate question (1) | `location` | NHS see-a-GP sign: pain 'coming from the top of your back (between your shoulders), rather than your lower back'. Draft, requires clinician review. |
| gate question (1) | `pain_score` | NHS: 'it's severe pain'. Graded score filled from the basics pain score; thresholds are draft software weighting, not validated cutoffs. |
| movement (6) | `standing_back_arch`, `standing_side_bend`, `seated_knee_lift`, `bridge`, `side_lying_leg_lift`, `seated_leg_turn_out` | Zones, self-perform proposal and safety note are unsourced proposals. |
| nerve test (1) | `straight_leg_raise` | Recorded as a nerve test, not offered as a self-test. |
| muscle (9) | `multifidus`, `iliocostalis_lumborum`, `longissimus_thoracis`, `quadratus_lumborum`, `psoas_major`, `iliacus`, `gluteus_maximus`, `gluteus_medius`, `piriformis` | Referral zone not entered. Expected pain zones are an unsourced proposal. |

## Please decide
1. Are any danger signs missing for this region (omissions are the worst error)?
2. Is each emergency, urgent and points level right? Is any rule too cautious or not cautious enough?
3. Is each question's wording clear and safe for a patient? Urdu and Roman Urdu are reviewed separately.
4. Are the muscle lists, movements and clusters reasonable, and the routed muscles right?
5. For every `unsourced` or `to verify` item: give a source, change it, or remove it.

Record each decision in `review-log.csv` (columns: Keep / Change / Remove / Needs source (written by the named clinician only)). A clinician's name and role go in the reviewer column. No item is called approved or validated until that is filled in.
