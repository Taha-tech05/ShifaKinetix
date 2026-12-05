# Head and jaw: one-page review brief

**Draft, awaiting clinician review. Demo only, not for real patients. Nothing here is approved.**
Content version: `head-3-universal`. Review date, reviewer and decisions: **pending** (see `review-log.csv`, region `head`).

## What this region contains
- **Red-flag questions:** 34 (3 context, 23 hardStop, 8 weighted). Fixed wording, never skippable, "Not sure" never counts as safe.
- **Gate rules:** 30: 16 emergency (call emergency help), 6 urgent (see a doctor today), 8 points-based (2 points = soon, 4 points = urgent).
- **Muscle narrowing:** 12 muscles, 6 movements, 1 cluster(s), 12 location and pattern questions.
- **Routed to a doctor because they can mimic an organ problem:** temporalis, frontalis, corrugator_supercilii, orbicularis_oculi, occipitalis.

## Sources
- 95 cited (item counts).
- `cited` means a source is recorded, not that the source was checked by a clinician. `unsourced` and `to verify` items need a source or a decision.

## Region note from the author
Head and jaw safety questions (gate contract v2), from the NHS headaches page (last reviewed 17 April 2024), the head injury and concussion page (29 May 2025), the temporomandibular disorder page (20 June 2023), the stroke symptoms page (12 September 2024) and the meningitis page (12 June 2026). Every NHS 999 or A&E sign is an EMERGENCY hard stop because a headache can come from the brain or its blood vessels; NHS 111 and urgent-GP signs are URGENT. The TMD page lists ordinary jaw symptoms under 'urgent GP appointment', so those are weighted signs here and flagged for the clinician.

## Items that need your attention

| Kind | Ids | Why |
|---|---|---|
| gate question (1) | `onset` | Asks whether the pain followed a blow to the head or face, which decides whether the head-injury questions apply. Carries no points on its own. Draft, requires clinician review. |
| gate question (1) | `side` | Context capture only. Not asked by the safety check. |
| muscle (7) | `masseter`, `medial_pterygoid`, `lateral_pterygoid`, `digastric`, `geniohyoid`, `mylohyoid`, `stylohyoid` | Referral zone not entered. |
| muscle (5) | `temporalis`, `frontalis`, `corrugator_supercilii`, `orbicularis_oculi`, `occipitalis` | Can mimic a problem in an organ: routed to a doctor. Referral zone not entered. |

## Please decide
1. Are any danger signs missing for this region (omissions are the worst error)?
2. Is each emergency, urgent and points level right? Is any rule too cautious or not cautious enough?
3. Is each question's wording clear and safe for a patient? Urdu and Roman Urdu are reviewed separately.
4. Are the muscle lists, movements and clusters reasonable, and the routed muscles right?
5. For every `unsourced` or `to verify` item: give a source, change it, or remove it.

Record each decision in `review-log.csv` (columns: Keep / Change / Remove / Needs source (written by the named clinician only)). A clinician's name and role go in the reviewer column. No item is called approved or validated until that is filled in.
