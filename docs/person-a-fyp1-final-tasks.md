# Person A (Zaid): FYP-1 final tasks

Status as of 21 November 2026. Everything is draft, awaiting clinician review. Nothing here is called doctor-validated until a
named clinician signs it off in the review log.

## 1. Clinical content per region (Taha's implementation plan)

Red flags and narrowing are written together, region by region, so one doctor session reviews both.

| Region | Red-flag bank | Fixtures (danger first, parity) | Narrowing (questions, matrix, movements, clusters) | Branch |
| --- | --- | --- | --- | --- |
| Shoulder | done (contract v2, shoulder-3) | 51 + 22 | done earlier | `develop` |
| Knee | knee-1 (21 q, 22 rules) | 39 | 12 q, 6 movements, 12 muscles | `feature/A-knee-redflags`, `feature/A-knee-narrowing`, `feature/A-source-gaps` |
| Lumbar spine | lumbar-1 (22 q, 19 rules) | 33 | 10 q, 6 movements, 9 muscles + Straight Leg Raise as a nerve test | same |
| Ankle and foot | ankle-1 (18 q, 19 rules) | 32 | 12 q, 6 movements, 10 muscles | same |
| Neck | neck-1 (17 q, 14 rules) | 27 | 10 q, 6 movements, 5 muscles | `feature/A-neck` |
| Hip and groin | hip-1 (23 q, 19 rules) | 36 | 12 q, 6 movements, 15 muscles | `feature/A-hip`, `feature/A-source-gaps` |
| Elbow | elbow-1 (17 q, 12 rules) | 30 | 12 q, 6 movements, 14 muscles | `feature/A-elbow` |
| Wrist and hand | wrist-1 (24 q, 19 rules) | 37 | 12 q, 6 movements, 16 muscles | `feature/A-wrist` |
| Chest wall (first region with visceral-mimic flags) | chest-1 (14 q, 11 rules) | 28 | 10 q, 6 movements, 8 muscles, 6 flagged visceral mimics | `feature/A-chest-wall` |
| Abdominal wall | abdomen-1 (23 q, 17 rules) | 39 | 9 q, 5 movements, 4 muscles (all routed to a doctor) | `feature/A-abdominal-wall` |
| Calf | calf-1 (14 q, 10 rules) | 27 | 11 q, 6 movements, 8 muscles | `feature/A-calf-forearm` |
| Forearm | forearm-1 (15 q, 10 rules) | 27 | 12 q, 6 movements, 18 muscles | `feature/A-calf-forearm` |
| Head and jaw | head-1 (31 q, 27 rules) | 48 | 12 q, 6 movements, 12 muscles, 5 flagged visceral mimics | `feature/A-head-jaw` |

Still open inside the done regions:

- Pain referral zones (Travell and Simons) are empty: no free per-muscle source. Fill them in the doctor session.
- Straight Leg Raise lifting angle and exact positive criterion (recorded as `nerveTests` in `narrowing_lumbar.json`, sources are abstracts only).
- Knee weakness or foot drop: no official source found, not asked.
- Lumbar weight loss: NHS page says see a GP, Leicestershire leaflet says urgent; kept at 1 point, doctor to decide.
- Elbow: "pain or difficulty moving after a fall" is 2 points (Soon), not a hard stop; doctor to decide.
- `subRegion` and `depth` are textbook values; Taha's model script will generate the geometric skeleton to reconcile against.
- Keep the clinician review log and write a one-page summary per region for each doctor session.

## 1b. Mode B movement zones (Taha's request, knee, ankle, lumbar)

Done as a draft on `feature/A-movement-zones`: pain zones per movement, expected zones per muscle, safety notes and a safe-to-self-perform proposal, in the three narrowing files. See `docs/movement-zones.md`.

Waiting on the doctor: weakness and inability in the first question, numbness or tingling as a red flag (gate change, needs Saud), which movements are safe to self-perform, safety note wording, the zone lists themselves.
Waiting on all three owners: the format of a zone answer, together with the `source` and `rawText` change.

## 2. Question content and the matching test set (new)

For the free-text (write-in) answer design. The matcher maps typed text to one of a question's own option IDs; it never decides safety.

| # | Task | Notes |
| --- | --- | --- |
| 1 | Option sets with stable IDs | Every red-flag, narrowing and movement question gets an option ID list and the new fields `allow_free_text`, `allow_skip` (false for red flags), `needs_body`, `body_focus`. |
| 2 | Movement safety notes | Short "stop if sharp pain, numbness or tingling" text per movement, for clinician review. |
| 3 | Conversational wording | Reword each fixed question into a chat tone; the clinician approves it; once approved it stays fixed and is never LLM-rephrased. |
| 4 | Colloquial phrase lists | Per option: English, Urdu and Roman Urdu phrases (for example "sunn ho gaya" for numbness). They feed the matcher's test set and the deterministic red-flag phrase detector (one shared pattern JSON; Saud writes the Python detector, Taha the TypeScript one; the parity script covers both). |
| 5 | Ambiguity policy | Document that "sometimes", "I think so" and "maybe" map to unknown, never to yes or no. |
| 6 | Labelled write-in test set | 15-20 phrases per universal question and per region-specific danger question, each labelled with the correct option, including hidden red flags (for example a numbness phrase typed under an unrelated question). Added to the shared fixtures, danger cases first. |
| 7 | Clinician sign-off | Put the free-text design change and the confirmation wording in the clinician review log. |

Constraints from `CLAUDE.md` that apply:

- Red-flag questions are fixed, never LLM-worded, never skippable.
- The four data formats in `shared/formats.md` are frozen: the new fields change the question format, so all three owners must agree and both evaluators and the tests must be updated together.
- Changes to the gate files need approval from A and C. The region-aware `BANKS` change in `server/app/gate.py` and `mobile/src/gate/evaluate.ts` is in that category and needs Saud's review.

## 3. Handed to teammates

- Saud: follow-up check-in endpoint (taken over from Zaid), `POST /answers/match`, the Python phrase detector, injection tests, audit of write-ins, the evaluation harness (dangerous-error rate target zero), and loaders for the region files.
- Taha: D1-D22 device-test record, translation of the safety questions, the model script that generates each muscle's zone and depth skeleton (Zaid then fills only the clinical columns), the TypeScript phrase detector.
