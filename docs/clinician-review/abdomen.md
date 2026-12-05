# Abdominal wall: one-page review brief

**Draft, awaiting clinician review. Demo only, not for real patients. Nothing here is approved.**
Content version: `abdomen-4-universal`. Review date, reviewer and decisions: **pending** (see `review-log.csv`, region `abdomen`).

## What this region contains
- **Red-flag questions:** 30 (3 context, 4 gateway, 19 hardStop, 4 weighted). Fixed wording, never skippable, "Not sure" never counts as safe.
- **Gate rules:** 24: 10 emergency (call emergency help), 9 urgent (see a doctor today), 5 points-based (2 points = soon, 4 points = urgent).
- **Muscle narrowing:** 4 muscles, 5 movements, 1 cluster(s), 9 location and pattern questions.
- **Routed to a doctor because they can mimic an organ problem:** rectus_abdominis, external_oblique, internal_oblique, transversus_abdominis.

## Sources
- 73 cited (item counts).
- `cited` means a source is recorded, not that the source was checked by a clinician. `unsourced` and `to verify` items need a source or a decision.

## Region note from the author
Abdominal wall safety questions (gate contract v2), from the NHS stomach-ache page (999, urgent and see-a-GP lists; last reviewed 20 October 2026), the NHS appendicitis page (999 and urgent lists; 9 August 2024) and the NHS hernia page (urgent list for a lump; 19 May 2026). Tummy pain has many non-muscle causes, so every muscle in this region is flagged to route to a doctor (see narrowing_abdomen.json). Where the stomach-ache and appendicitis pages differ (pain that does not go away: see a GP versus urgent), the stricter reading is a 2-point sign and the doctor decides. From version 4 the shared universal block (questions_universal.json) is merged in front: `chest` is asked here too, and `breathing` keeps this bank's wording and source. Draft, awaiting clinician review.

## Items that need your attention

| Kind | Ids | Why |
|---|---|---|
| gate question (1) | `side` | Context capture only. Not asked by the safety check. |
| muscle (4) | `rectus_abdominis`, `external_oblique`, `internal_oblique`, `transversus_abdominis` | Can mimic a problem in an organ: routed to a doctor. Referral zone not entered. |

## Please decide
1. Are any danger signs missing for this region (omissions are the worst error)?
2. Is each emergency, urgent and points level right? Is any rule too cautious or not cautious enough?
3. Is each question's wording clear and safe for a patient? Urdu and Roman Urdu are reviewed separately.
4. Are the muscle lists, movements and clusters reasonable, and the routed muscles right?
5. For every `unsourced` or `to verify` item: give a source, change it, or remove it.

Record each decision in `review-log.csv` (columns: Keep / Change / Remove / Needs source (written by the named clinician only)). A clinician's name and role go in the reviewer column. No item is called approved or validated until that is filled in.
