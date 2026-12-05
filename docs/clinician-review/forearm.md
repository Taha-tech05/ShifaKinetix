# Forearm: one-page review brief

**Draft, awaiting clinician review. Demo only, not for real patients. Nothing here is approved.**
Content version: `forearm-3-universal`. Review date, reviewer and decisions: **pending** (see `review-log.csv`, region `forearm`).

## What this region contains
- **Red-flag questions:** 18 (3 context, 1 gateway, 9 hardStop, 5 weighted). Fixed wording, never skippable, "Not sure" never counts as safe.
- **Gate rules:** 13: 3 emergency (call emergency help), 5 urgent (see a doctor today), 5 points-based (2 points = soon, 4 points = urgent).
- **Muscle narrowing:** 18 muscles, 6 movements, 5 cluster(s), 12 location and pattern questions.

## Sources
- 72 cited (item counts).
- `cited` means a source is recorded, not that the source was checked by a clinician. `unsourced` and `to verify` items need a source or a decision.

## Region note from the author
Forearm safety questions (gate contract v2). There is no NHS forearm page, so this bank applies the NHS elbow-and-arm pain page (arm pain: 999 chest sign, 111 and A&E signs) and the Leicestershire elbow leaflet urgent GP or 111 signs to the forearm. This is an adaptation for the clinician to confirm. Pain or difficulty moving after an injury and both-elbow stiffness are elbow-specific and were left out.

## Items that need your attention

| Kind | Ids | Why |
|---|---|---|
| gate question (1) | `onset` | Asks whether the pain followed an injury, which decides whether the injury questions apply. Carries no points on its own. Draft, requires clinician review. |
| gate question (1) | `side` | Context capture only. Not asked by the safety check. |
| muscle (18) | `pronator_teres`, `pronator_quadratus`, `supinator`, `brachioradialis`, `flexor_carpi_radialis`, `flexor_carpi_ulnaris`, `palmaris_longus`, `flexor_digitorum_superficialis`, `flexor_digitorum_profundus`, `flexor_pollicis_longus`, `extensor_carpi_radialis_longus`, `extensor_carpi_radialis_brevis`, `extensor_carpi_ulnaris`, `extensor_digitorum`, `extensor_digiti_minimi`, `extensor_indicis`, `extensor_pollicis_longus`, `extensor_pollicis_brevis` | Referral zone not entered. |

## Please decide
1. Are any danger signs missing for this region (omissions are the worst error)?
2. Is each emergency, urgent and points level right? Is any rule too cautious or not cautious enough?
3. Is each question's wording clear and safe for a patient? Urdu and Roman Urdu are reviewed separately.
4. Are the muscle lists, movements and clusters reasonable, and the routed muscles right?
5. For every `unsourced` or `to verify` item: give a source, change it, or remove it.

Record each decision in `review-log.csv` (columns: Keep / Change / Remove / Needs source (written by the named clinician only)). A clinician's name and role go in the reviewer column. No item is called approved or validated until that is filled in.
