# Ankle and foot: one-page review brief

**Draft, awaiting clinician review. Demo only, not for real patients. Nothing here is approved.**
Content version: `ankle-1`. Review date, reviewer and decisions: **pending** (see `review-log.csv`, region `ankle`).

## What this region contains
- **Red-flag questions:** 18 (2 context, 11 hardStop, 5 weighted). Fixed wording, never skippable, "Not sure" never counts as safe.
- **Gate rules:** 19: 6 emergency (call emergency help), 6 urgent (see a doctor today), 7 points-based (2 points = soon, 4 points = urgent).
- **Muscle narrowing:** 10 muscles, 6 movements, 1 cluster(s), 12 location and pattern questions.

## Sources
- 56 cited, 10 cited (action) / unsourced (zones) (item counts).
- `cited` means a source is recorded, not that the source was checked by a clinician. `unsourced` and `to verify` items need a source or a decision.

## Region note from the author
Ankle and foot safety questions (gate contract v2). Built from the NHS ankle-pain page (111 and see-a-GP lists, last reviewed 20 November 2025), the NHS sprains and strains page (999 and 111 lists after an injury, last reviewed 23 April 2024), the NHS DVT page and the Ottawa Ankle Rule (Stiell et al. 1992, refined and validated 1993, https://pubmed.ncbi.nlm.nih.gov/8433468/). The Ottawa tenderness items are examiner findings adapted to self-pressing and are not validated as self-assessment.

## Items that need your attention

| Kind | Ids | Why |
|---|---|---|
| gate question (1) | `onset` | Asks whether the pain followed an injury, which decides whether the Ottawa Ankle Rule and the NHS injury questions apply. Carries no points on its own. Draft, requires clinician review. |
| gate question (1) | `pain_score` | NHS: 'you have severe ankle pain'. Graded score filled from the basics pain score; thresholds are draft software weighting, not validated cutoffs. |
| gate question (1) | `side` | Context capture only. Not asked by the safety check. |
| movement (6) | `heel_walk`, `standing_calf_raise`, `seated_calf_raise`, `sole_out_against_hand`, `sole_in_against_hand`, `toe_curl` | Zones, self-perform proposal and safety note are unsourced proposals. |
| muscle (10) | `tibialis_anterior`, `extensor_digitorum_longus`, `extensor_hallucis_longus`, `tibialis_posterior`, `flexor_digitorum_longus`, `flexor_hallucis_longus`, `fibularis_longus`, `fibularis_brevis`, `gastrocnemius`, `soleus` | Referral zone not entered. Expected pain zones are an unsourced proposal. |

## Please decide
1. Are any danger signs missing for this region (omissions are the worst error)?
2. Is each emergency, urgent and points level right? Is any rule too cautious or not cautious enough?
3. Is each question's wording clear and safe for a patient? Urdu and Roman Urdu are reviewed separately.
4. Are the muscle lists, movements and clusters reasonable, and the routed muscles right?
5. For every `unsourced` or `to verify` item: give a source, change it, or remove it.

Record each decision in `review-log.csv` (columns: Keep / Change / Remove / Needs source (written by the named clinician only)). A clinician's name and role go in the reviewer column. No item is called approved or validated until that is filled in.
