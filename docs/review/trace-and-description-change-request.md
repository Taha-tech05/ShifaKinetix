# Change request: typed hold, pain trace, description, doctor fields and the doctor list

> Request only (2026-11-30). **Nothing in `mobile/src/gate/`, `shared/` or the answer model is changed by it.** Draft, awaiting
> clinician review. Demo only, not for real patients. Demo-build decision (Taha, 2026-11-30): no Zaid, Saud or doctor sign-off is
> required, and none is claimed. It still says who owns each change.

Sources: `docs/pending.md` section 0.00 (decisions S1 to S9, R1 to R8), `docs/trace-and-description-plan.md` (older plan; where it
differs from `pending.md` 0.00, `pending.md` is right: there are no dev-only flags).

**Current-state note (2026-12-04):** the baseline is `develop` 5dcc116 plus local work on
`feature/complete-region-wiring`. Phone-side detection, persistent holds and tap resolution were already present at the baseline.
This branch adds consented typed-description upload, server screening, authorized doctor-report display and patient deletion;
sections 3–5 below describe earlier proposals and their unresolved items, not the current API. It also adds SA-11 option A as a
region-scoped English-only prototype with no independent quality evaluation yet. The shared universal questions are now included
for all 13 regions. Confirmed trace context is now stored, server-validated and shown on the doctor-only report on this branch.
Trace remains off by default until the documented phone and coverage conditions are met (ZD-S7). Interpretation flags and extra
pinpoint fields remain open scope. See `docs/pending.md` section 0.0000 for the current work list.

The historical adapter rule remains applicable to work that has no server route; the typed-description route is now implemented.

## 1. The typed-text hold (R3, S1; items T15 to T17)

**Rule today** (`shared/formats.md` version 3): a phrase hit creates no answer. The matching fixed question counts as Not sure for
the gate until the patient taps.

**Historical gap, now addressed:** the phone uses the shared phrase list and stores danger holds with the intake; an open hold is
restored after a store reload. It still does not alter the deterministic gate input: the flow blocks SAFE-only screens until the
patient taps the fixed question.

**Proposed, outside the gate folder:**
- `mobile/src/description/localDetector.ts` reads `shared/red_flag_phrases.json` (read only) with parity cases against
  `server/app/phrase_detector.py`.
- A hold is saved with the intake (`storage/intakeStore.ts`, append-only, like the check-in log) **before** any navigation, and
  restored when the store opens.
- Only a new patient tap on that question releases it, also a tap on the same value.
- `flow/SafeGuard.tsx` and every result, chat, resume and upload path respect it.

**Built 2026-11-30 (T15, T16), with no gate change:** the phone detector with shared parity cases; a hold saved append-only with a
hash and length; it blocks every screen that needs SAFE until a later saved answer to that question (the same value counts: each
tap saves a new event, tested on a real SQLite engine). **Still true:** the gate itself does not see an open hold.

**Open question that may need the gate folder:** a hold that blocks screens is not the same as "counts as Not sure for the gate".
If the gate itself must see the open question, that is a new gate input: it changes `mobile/src/gate/safetySession.ts` or
`sessionEvaluator.ts`, and the same in Python. Also unverified: whether a tap on the same value saves an observable new event.
**If either needs a gate edit, red-flag typing stays off until that is a separate task.** The model may only propose, never answer.

**A hit with no matching question** shows the fixed escalation ("Please see a doctor now", Connect to a doctor, Rescue 1122),
as format rule 4 says. The doctor's approval of that path is not recorded.

## 2. Pain trace (R2; S6, S7; items T10 to T13)

- Order: one point or multiple, tap the main spot, confirm, red-flag questions, gate, and only if SAFE the trace. No gate change.
- **Known gap (S7):** a path into another region never asks that region's red-flag questions. Closing it needs gate-flow changes
  and a clinician. Not requested here.
- Software policy (not medical thresholds): at most 6 follow-up questions within the existing cap of 9; more than 8 candidates is
  "too many"; trace starting weight 0.03; 12 tap stops; depth weight at most 0.03. Kept in phone code, not in `shared/`.
- Server fields requested (Saud), doctor only, validated before the phone sends them:

| Field | Content |
|---|---|
| `painTrace` | `state` (`answered` or `unknown`), input method, body model and version, ordered stops (region, sub-region, zone only from data, resolution `zone`, `sub_region`, `ambiguous` or `unmapped`), points with mesh name |
| `traceFlags` | any of `too_many_candidates`, `crosses_regions`, `touches_chest_jaw_abdomen`. No care-level meaning |

Absent means not asked. `unknown` and absent never mean "the pain does not travel". The gate never reads either field.

## 3. Typed description (R3, R6; items T16, T18)

Needs **`shared/formats.md` version 4** (frozen core: all three owners) and an amendment to `CLAUDE.md` section 3, which today
limits typed words to `/answers/match` and chat.

- Shape: the `TypedDescription` and `Check` types in section 10 of the older plan. A check that did not run is `unavailable` and
  carries **no hit lists**.
- Routes: `POST /sync/description` (stored delivery) and, optionally, `POST /description/screen` (stores nothing, creates no
  intake).
- A separate server table; no description text in answers, context events, append-only history, logs, errors or audit rows.
- A failed description upload never blocks a later safety event.
- A shared phrase-to-question mapping file is a **new `shared/` file** (Zaid).
- Consent text must say the text goes to the server and to a hosted model. Retention, deletion and withdrawal are open.

## 4. Doctor fields (R6)

Requested from Saud. The phone accepts each new key **before** the server sends it, because its report check refuses unknown keys.

| Need | Today | Request |
|---|---|---|
| Pinpoint | The report facts hold only the tapped region id | Add the tapped structure and sub-region, doctor only |
| Patient notes | Chat words only; an uploaded red flag has none | Arrive with section 3 |
| Draft suggestion | Fixed text built by code (`soap.generatedBy: "code"`) | Keep `generatedBy` accurate. An AI suggestion, if wanted, never ranks or diagnoses |
| "All steps done" | The server cannot tell | A completion state (early upload, SA-7) |
| Flagged reply | Approval only warns | Refuse approval while flagged (SD-1). Send the current draft's warnings with the thread detail |

## 5. Doctor list (R8; items T9, SD-3 to SD-5)

Version one: **no matching by condition or symptoms (future scope).** Same demo doctors for every case, fixed order,
"any available doctor" preselected, each marked "Demo, not a real doctor".

| Endpoint (proposed) | Rules |
|---|---|
| `GET /doctors` | Patient or doctor. Demo accounts only: `{id, letter, demo: true}` (the phone builds the name "Demo Doctor A" from the letter; there is no free-text name). No ranking, score or condition field |
| `POST /intakes/{id}/assignment` `{doctorId: string \| null}` | The patient's own intake. `null` means any available doctor. The phone says "sent" only after this is acknowledged |

**Access (SD-4):** today any doctor account can open any assessment and thread. Requested: a doctor's list and every read of an
assigned case are limited to that doctor, checked on the server. This must cover `GET /intakes`, the doctor report and the audit
route too: assessments upload automatically, so today every doctor sees each one whatever the patient picks.
**Red flags:** an uploaded red flag already reaches the doctors' list before any choice. **It stays visible to every doctor until
it is assigned.** "Any available doctor" leaves it unassigned. Emergency guidance on the phone never waits for any of this.
Safe and unclear cases also need a way to be sent and answered (SD-3). List fields and patient wording: Zaid (ZD-R8).

## 6. Not requested

No change to gate rules, banks, test cases, evaluators or the answer model. No image or voice upload (placeholders only; a real
feature needs a privacy decision).
