# Knee: one-page review brief

**Draft, awaiting clinician review. Demo only, not for real patients. Nothing here is approved.**
Content version: `knee-1`. Review date, reviewer and decisions: **pending** (see `review-log.csv`, region `knee`).

## What this region contains
- **Red-flag questions:** 21 (2 context, 1 gateway, 15 hardStop, 3 weighted). Fixed wording, never skippable, "Not sure" never counts as safe.
- **Gate rules:** 22: 4 emergency (call emergency help), 11 urgent (see a doctor today), 7 points-based (2 points = soon, 4 points = urgent).
- **Muscle narrowing:** 12 muscles, 6 movements, 2 cluster(s), 12 location and pattern questions.

## Sources
- 63 cited, 12 cited (action) / unsourced (zones) (item counts).
- `cited` means a source is recorded, not that the source was checked by a clinician. `unsourced` and `to verify` items need a source or a decision.

## Region note from the author
Knee safety questions (gate contract v2, same tiers and fields as questions_shoulder.json). Built from the NHS knee-pain urgent list, the NHS DVT page and the Ottawa Knee Rule (Stiell et al. 1995, validated 1996, https://pubmed.ncbi.nlm.nih.gov/8594242/). The Ottawa tenderness items are examiner findings adapted to self-pressing and are not validated as self-assessment. After an injury the NHS sprains page (999: numbness or tingling, blue, grey or cold skin) is also asked, because that page applies to any injured body part. Weakness or foot drop has no recorded source and is not asked.

## Items that need your attention

| Kind | Ids | Why |
|---|---|---|
| gate question (1) | `onset` | Asks whether the pain followed an injury, which decides whether the Ottawa Knee Rule questions apply. Carries no points on its own. Draft, requires clinician review. |
| gate question (1) | `mechanical` | NHS: 'your knee locks, gives way or painfully clicks – painless clicking is normal'. Choose the most serious one that applies. Graded draft adaptation, requires clinician review. |
| gate question (1) | `swelling` | Graded answer; only bad swelling is an urgent sign ('your knee is badly swollen'). Draft adaptation, requires clinician review. |
| gate question (1) | `pain_score` | NHS: 'your knee is very painful'. Graded score filled from the basics pain score; thresholds are draft software weighting, not validated cutoffs. |
| gate question (1) | `side` | Context capture only. Not asked by the safety check. |
| movement (6) | `seated_knee_straighten`, `seated_heel_pull`, `sit_to_stand`, `calf_raise`, `seated_turn_in`, `seated_turn_out` | Zones, self-perform proposal and safety note are unsourced proposals. |
| muscle (12) | `rectus_femoris`, `vastus_lateralis`, `vastus_medialis`, `vastus_intermedius`, `biceps_femoris`, `semitendinosus`, `semimembranosus`, `sartorius`, `gracilis`, `gastrocnemius`, `popliteus`, `tensor_fasciae_latae` | Referral zone not entered. Expected pain zones are an unsourced proposal. |

## Please decide
1. Are any danger signs missing for this region (omissions are the worst error)?
2. Is each emergency, urgent and points level right? Is any rule too cautious or not cautious enough?
3. Is each question's wording clear and safe for a patient? Urdu and Roman Urdu are reviewed separately.
4. Are the muscle lists, movements and clusters reasonable, and the routed muscles right?
5. For every `unsourced` or `to verify` item: give a source, change it, or remove it.

Record each decision in `review-log.csv` (columns: Keep / Change / Remove / Needs source (written by the named clinician only)). A clinician's name and role go in the reviewer column. No item is called approved or validated until that is filled in.
