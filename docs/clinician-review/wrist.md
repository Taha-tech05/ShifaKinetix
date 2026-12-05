# Wrist and hand: one-page review brief

**Draft, awaiting clinician review. Demo only, not for real patients. Nothing here is approved.**
Content version: `wrist-3-universal`. Review date, reviewer and decisions: **pending** (see `review-log.csv`, region `wrist`).

## What this region contains
- **Red-flag questions:** 28 (3 context, 1 gateway, 13 hardStop, 11 weighted). Fixed wording, never skippable, "Not sure" never counts as safe.
- **Gate rules:** 23: 2 emergency (call emergency help), 10 urgent (see a doctor today), 11 points-based (2 points = soon, 4 points = urgent).
- **Muscle narrowing:** 16 muscles, 6 movements, 2 cluster(s), 12 location and pattern questions.

## Sources
- 87 cited (item counts).
- `cited` means a source is recorded, not that the source was checked by a clinician. `unsourced` and `to verify` items need a source or a decision.

## Region note from the author
Wrist and hand safety questions (gate contract v2), from the NHS wrist-pain page (last reviewed 5 November 2025) with the NHS back-of-hand and palm pages (5 November and 16 December 2025) for hand signs, and the Leicestershire Partnership NHS Trust wrist and hand leaflet (April 2026) for the A&E list and the urgent GP or 111 signs. The NHS pages have a 111 list but no 999 list, so only the universal chest and breathing signs are EMERGENCY; NHS 111 and A&E or urgent-treatment-centre signs are URGENT.

## Items that need your attention

| Kind | Ids | Why |
|---|---|---|
| gate question (1) | `onset` | Asks whether the pain followed a fall or injury, which decides whether the injury questions apply. Carries no points on its own. Draft, requires clinician review. |
| gate question (1) | `side` | Context capture only. Not asked by the safety check. |
| muscle (16) | `flexor_carpi_radialis`, `flexor_carpi_ulnaris`, `palmaris_longus`, `extensor_carpi_radialis_longus`, `extensor_carpi_radialis_brevis`, `extensor_carpi_ulnaris`, `extensor_digitorum`, `flexor_digitorum_superficialis`, `flexor_digitorum_profundus`, `flexor_pollicis_longus`, `extensor_pollicis_longus`, `extensor_pollicis_brevis`, `thenar_muscles`, `hypothenar_muscles`, `lumbricals`, `interossei` | Referral zone not entered. |

## Please decide
1. Are any danger signs missing for this region (omissions are the worst error)?
2. Is each emergency, urgent and points level right? Is any rule too cautious or not cautious enough?
3. Is each question's wording clear and safe for a patient? Urdu and Roman Urdu are reviewed separately.
4. Are the muscle lists, movements and clusters reasonable, and the routed muscles right?
5. For every `unsourced` or `to verify` item: give a source, change it, or remove it.

Record each decision in `review-log.csv` (columns: Keep / Change / Remove / Needs source (written by the named clinician only)). A clinician's name and role go in the reviewer column. No item is called approved or validated until that is filled in.
