# Shoulder: one-page review brief

**Draft, awaiting clinician review. Demo only, not for real patients. Nothing here is approved.**
Content version: `shoulder-3-universal`. Review date, reviewer and decisions: **pending** (see `review-log.csv`, region `shoulder`).

## What this region contains
- **Red-flag questions:** 21 (2 context, 3 gateway, 9 hardStop, 7 weighted). Fixed wording, never skippable, "Not sure" never counts as safe.
- **Gate rules:** 22: 2 emergency (call emergency help), 8 urgent (see a doctor today), 12 points-based (2 points = soon, 4 points = urgent).
- **Muscle narrowing:** 4 muscles, 6 movements, 2 cluster(s).

## Sources
- 48 cited, 7 to verify (item counts).
- `cited` means a source is recorded, not that the source was checked by a clinician. `unsourced` and `to verify` items need a source or a decision.

## Region note from the author
Linked safety questions (contract v2). tier: hardStop = a 'Not sure' needs clarification; gateway = one opening question per topic, a 'Yes' or 'Not sure' opens its detail questions; weighted = adds points, 'Not sure' counts half; context = never asked by the safety check. askWhen: the question is asked when ANY clause matches (orUnknown also matches 'Not sure'). deniedValue: what this question counts as when the answers that would open it were given and did not open it (for example a gateway No, or a gradual onset for 'changed shape'). prefillFrom: an earlier app answer that already answers this question. Bank order is the asking order; a linked question waits until a question that opens it has been answered.

## Items that need your attention

| Kind | Ids | Why |
|---|---|---|
| gate question (1) | `onset` | Replaces the separate injury and sudden yes/no questions; filled from the basics answer when it was given. Draft adaptation, requires clinician review. |
| gate question (1) | `shape` | Asked after an injury or a sudden start. Draft adaptation, requires clinician review. |
| gate question (1) | `tingling` | Graded answer; only pins and needles that do not go away is an urgent sign. Draft adaptation, requires clinician review. |
| gate question (1) | `temperature` | Draft screening adaptation; referral policy requires clinician review. |
| gate question (1) | `swelling` | Graded answer; only bad swelling is an urgent sign. Draft adaptation, requires clinician review. |
| gate question (1) | `pain_score` | Replaces the yes/no 'very severe' question with a graded score; filled from the basics pain score when it was given. Thresholds are draft software weighting, not validated cutoffs. |
| gate question (1) | `side` | Context capture only; no diagnostic threshold. Not asked by the safety check; the body selection already gives the side. |
| movement (4) | `can_position_hold`, `hand_behind_back`, `belly_press`, `forward_raise` | Source status: to verify |
| muscle (2) | `teres_minor`, `subscapularis` | Source status: to verify |
| cluster (1) | `posterior_cuff_group` | Source status: to verify |

## Please decide
1. Are any danger signs missing for this region (omissions are the worst error)?
2. Is each emergency, urgent and points level right? Is any rule too cautious or not cautious enough?
3. Is each question's wording clear and safe for a patient? Urdu and Roman Urdu are reviewed separately.
4. Are the muscle lists, movements and clusters reasonable, and the routed muscles right?
5. For every `unsourced` or `to verify` item: give a source, change it, or remove it.

Record each decision in `review-log.csv` (columns: Keep / Change / Remove / Needs source (written by the named clinician only)). A clinician's name and role go in the reviewer column. No item is called approved or validated until that is filled in.
