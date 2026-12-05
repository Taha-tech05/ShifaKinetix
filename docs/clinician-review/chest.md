# Chest wall: one-page review brief

**Draft, awaiting clinician review. Demo only, not for real patients. Nothing here is approved.**
Content version: `chest-4-universal`. Review date, reviewer and decisions: **pending** (see `review-log.csv`, region `chest`).

## What this region contains
- **Red-flag questions:** 22 (3 context, 12 hardStop, 7 weighted). Fixed wording, never skippable, "Not sure" never counts as safe.
- **Gate rules:** 19: 10 emergency (call emergency help), 2 urgent (see a doctor today), 7 points-based (2 points = soon, 4 points = urgent).
- **Muscle narrowing:** 8 muscles, 6 movements, 1 cluster(s), 10 location and pattern questions.
- **Routed to a doctor because they can mimic an organ problem:** diaphragm, external_intercostals, internal_intercostals, innermost_intercostals, pectoralis_major, pectoralis_minor.

## Sources
- 66 cited (item counts).
- `cited` means a source is recorded, not that the source was checked by a clinician. `unsourced` and `to verify` items need a source or a decision.

## Region note from the author
Chest wall safety questions (gate contract v2). Chest pain can come from the heart or lungs, so this bank is the strictest: the NHS chest-pain and costochondritis pages (999 lists; chest pain page last reviewed 8 August 2023, costochondritis 14 August 2026) make every 999 sign EMERGENCY. Even when no sign fires, the NHS says to get medical advice for unexplained chest pain, so every muscle in this region is flagged to route to a doctor (see narrowing_chest.json). The chest pain page is past its stated review date (8 August 2026). From version 4 the shared universal block (questions_universal.json) is merged in front: `chest` is asked here too, and `breathing` keeps this bank's wording and source. Draft, awaiting clinician review.

## Items that need your attention

| Kind | Ids | Why |
|---|---|---|
| gate question (1) | `side` | Context capture only. Not asked by the safety check. |
| muscle (6) | `diaphragm`, `external_intercostals`, `internal_intercostals`, `innermost_intercostals`, `pectoralis_major`, `pectoralis_minor` | Can mimic a problem in an organ: routed to a doctor. Referral zone not entered. |
| muscle (2) | `serratus_anterior`, `subclavius` | Referral zone not entered. |

## Please decide
1. Are any danger signs missing for this region (omissions are the worst error)?
2. Is each emergency, urgent and points level right? Is any rule too cautious or not cautious enough?
3. Is each question's wording clear and safe for a patient? Urdu and Roman Urdu are reviewed separately.
4. Are the muscle lists, movements and clusters reasonable, and the routed muscles right?
5. For every `unsourced` or `to verify` item: give a source, change it, or remove it.

Record each decision in `review-log.csv` (columns: Keep / Change / Remove / Needs source (written by the named clinician only)). A clinician's name and role go in the reviewer column. No item is called approved or validated until that is filled in.
