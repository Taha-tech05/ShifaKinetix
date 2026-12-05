# Elbow: one-page review brief

**Draft, awaiting clinician review. Demo only, not for real patients. Nothing here is approved.**
Content version: `elbow-2-universal`. Review date, reviewer and decisions: **pending** (see `review-log.csv`, region `elbow`).

## What this region contains
- **Red-flag questions:** 19 (3 context, 1 gateway, 8 hardStop, 7 weighted). Fixed wording, never skippable, "Not sure" never counts as safe.
- **Gate rules:** 14: 2 emergency (call emergency help), 5 urgent (see a doctor today), 7 points-based (2 points = soon, 4 points = urgent).
- **Muscle narrowing:** 14 muscles, 6 movements, 2 cluster(s), 12 location and pattern questions.

## Sources
- 67 cited (item counts).
- `cited` means a source is recorded, not that the source was checked by a clinician. `unsourced` and `to verify` items need a source or a decision.

## Region note from the author
Elbow safety questions (gate contract v2). The NHS has no elbow-pain page; the NHS 'elbow and arm pain' page (999, 111 and urgent-treatment-centre or A&E lists, last reviewed 26 January 2024) is the main source, with the Leicestershire Partnership NHS Trust elbow pain leaflet (April 2026) for deformity, injury, fever with swelling and the urgent GP or 111 signs. The A&E or urgent-treatment-centre signs are URGENT (see a doctor today); only the chest sign is EMERGENCY because only it is a 999 sign. The NHS tennis elbow page gives only a see-a-GP sign and is not used for rules.

## Items that need your attention

| Kind | Ids | Why |
|---|---|---|
| gate question (1) | `onset` | Asks whether the pain followed an injury, which decides whether the injury questions apply. Carries no points on its own. Draft, requires clinician review. |
| gate question (1) | `side` | Context capture only. Not asked by the safety check. |
| muscle (14) | `biceps_brachii`, `brachialis`, `brachioradialis`, `triceps_brachii`, `anconeus`, `pronator_teres`, `supinator`, `extensor_carpi_radialis_longus`, `extensor_carpi_radialis_brevis`, `extensor_carpi_ulnaris`, `extensor_digitorum`, `flexor_carpi_radialis`, `flexor_carpi_ulnaris`, `palmaris_longus` | Referral zone not entered. |

## Please decide
1. Are any danger signs missing for this region (omissions are the worst error)?
2. Is each emergency, urgent and points level right? Is any rule too cautious or not cautious enough?
3. Is each question's wording clear and safe for a patient? Urdu and Roman Urdu are reviewed separately.
4. Are the muscle lists, movements and clusters reasonable, and the routed muscles right?
5. For every `unsourced` or `to verify` item: give a source, change it, or remove it.

Record each decision in `review-log.csv` (columns: Keep / Change / Remove / Needs source (written by the named clinician only)). A clinician's name and role go in the reviewer column. No item is called approved or validated until that is filled in.
