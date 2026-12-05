# Calf: one-page review brief

**Draft, awaiting clinician review. Demo only, not for real patients. Nothing here is approved.**
Content version: `calf-4-universal`. Review date, reviewer and decisions: **pending** (see `review-log.csv`, region `calf`).

## What this region contains
- **Red-flag questions:** 16 (3 context, 9 hardStop, 4 weighted). Fixed wording, never skippable, "Not sure" never counts as safe.
- **Gate rules:** 12: 7 emergency (call emergency help), 1 urgent (see a doctor today), 4 points-based (2 points = soon, 4 points = urgent).
- **Muscle narrowing:** 8 muscles, 6 movements, 1 cluster(s), 11 location and pattern questions.

## Sources
- 54 cited (item counts).
- `cited` means a source is recorded, not that the source was checked by a clinician. `unsourced` and `to verify` items need a source or a decision.

## Region note from the author
Calf and leg safety questions (gate contract v2). There is no NHS leg-pain page (404). The sources are the NHS DVT page (symptoms, urgent advice and the 999 sign of leg symptoms with chest pain or breathlessness) and the Leicestershire Partnership NHS Trust leg pain (thigh and calf) leaflet (CHS MSK 19, 2026) for the A&E list and the urgent GP or 111 signs. Nothing is asked about a calf tear or an Achilles rupture because no recorded source lists their signs.

## Items that need your attention

| Kind | Ids | Why |
|---|---|---|
| gate question (1) | `onset` | Asks whether the pain followed an injury, which decides whether the injury question applies. Carries no points on its own. Draft, requires clinician review. |
| gate question (1) | `side` | Context capture only. Not asked by the safety check. |
| muscle (8) | `gastrocnemius`, `soleus`, `tibialis_posterior`, `flexor_digitorum_longus`, `flexor_hallucis_longus`, `fibularis_longus`, `fibularis_brevis`, `popliteus` | Referral zone not entered. |

## Please decide
1. Are any danger signs missing for this region (omissions are the worst error)?
2. Is each emergency, urgent and points level right? Is any rule too cautious or not cautious enough?
3. Is each question's wording clear and safe for a patient? Urdu and Roman Urdu are reviewed separately.
4. Are the muscle lists, movements and clusters reasonable, and the routed muscles right?
5. For every `unsourced` or `to verify` item: give a source, change it, or remove it.

Record each decision in `review-log.csv` (columns: Keep / Change / Remove / Needs source (written by the named clinician only)). A clinician's name and role go in the reviewer column. No item is called approved or validated until that is filled in.
