# Format change proposal: free-text answers, pain zones and weakness

Status: PROPOSAL by Person A, for Person B (Taha) and Person C (Saud) to agree in one round. Draft, awaiting clinician review.
Nothing in this file changes a format. `shared/formats.md`, `src/gate` and the gate files stay as they are until all three owners agree and
both evaluators and the tests are updated together (`CLAUDE.md`, section 5).

## 1. Why one round

Four pieces of work need the same agreement, so we decide them together and bump the contract version once:

1. Free-text ("write in your own words") answers need `source` and `rawText` on an answer.
2. Mode B movements need a pain-zone answer ("Where did you feel it?").
3. The movement result may need a richer first answer (pain, weak, could not do it), if the doctor approves.
4. Questions need stable option ids and a few presentation fields.

## 2. What does not change (the safety rules)

- Only the deterministic gate decides RED_FLAG, SAFE or CLARIFY. A typed phrase, a matcher score or an LLM never decides, changes or skips a safety decision.
- The gate output format and the gate evaluators' decisions do not change. Extra optional keys on an answer are ignored by the gate: `is_valid_answer` in `server/app/gate.py` reads only the keys it names (`questionId`, `type`, `value`, `state`, `clarificationAttempted`). The parity script and both evaluators get a test that proves it (section 8).
- "Not sure", Skip, unmatched text and unconfirmed text are all `state: "unknown"` with `value: null`. Never false, never 0.
- Red-flag questions are fixed, never LLM-worded, never skippable. `allow_skip` is always false for them.
- The ranked differential stays doctor-only. Zone answers only feed it.

## 3. Proposal A: answer provenance (`source`, `rawText`)

Add two optional keys to the Answer (format 1). Taha's `AnswerEvent` in `mobile/src/chat/types.ts` already uses these names.

```json
{ "questionId": "string", "type": "string", "value": "any", "state": "answered | unknown",
  "clarificationAttempted": true,
  "source": "chip | not_sure | skip | write_in_confirmed | write_in_unmatched",
  "rawText": "string | null" }
```

Rules:

- Both keys are optional. An answer without them is exactly the answer of today.
- `source` says how the answer was given. Only `chip` and `write_in_confirmed` may have `state: "answered"`. `not_sure`, `skip` and `write_in_unmatched` are always `unknown` with `value: null`.
- `write_in_confirmed` means the patient typed text, the matcher suggested one of the question's own options, and the patient tapped to confirm it. An unconfirmed suggestion is never an answer.
- `rawText` is what the patient typed, kept exactly, or `null`. It is never an input to the gate.
- No phrase list, no matcher and no detector may create an answer. Only a patient tap can.

Decision for the team: where `rawText` lives.

| Option | Meaning | Note |
| --- | --- | --- |
| 1 (recommended) | Kept on the phone and in the doctor report. Not sent to any LLM. Sent to the server only inside the audit-log write-in record. | The audit log is append-only, so the text can never be removed. It must be agreed that this is acceptable for a demo with no real patients. |
| 2 | Kept on the phone only. The server gets `source` but never the text. | Simplest for privacy. The doctor report can still show it from the phone. |

## 4. Proposal B: the red-flag phrase detector never creates an answer

The detector (one shared pattern JSON, a Python and a TypeScript implementation, covered by the parity script) looks at typed text, including text typed under an unrelated question (a "hidden red flag", for example numbness).

Proposed behaviour, with no gate change:

1. A hit does not answer anything. It opens the matching fixed red-flag question as a yes or no (the question that already exists in the bank).
2. The patient's own answer goes through the gate as today. "Not sure" is `unknown`, so the existing clarify-then-escalate path applies.
3. A hit the app cannot map to a question shows the fixed escalation message ("Please see a doctor now", Connect to a doctor, Rescue 1122). This is a presentation path. It needs the doctor's approval and Saud's approval of the audit entry.
4. Every hit is written to the append-only audit log.

This keeps the rule that the gate is the only decider, and it needs no new gate input.

## 5. Proposal C: pain zones and the richer movement answer

Movement result (format 3) today:

```json
{ "movementId": "string", "painful": true, "weak": false, "unableToDo": false, "measuredAngle": null, "state": "string" }
```

Add two optional keys:

```json
{ "painZones": ["knee.front_thigh", "knee.spreads"], "painZonesState": "answered | unknown | not_asked" }
```

Rules:

- Zones are asked only after Pain, multi-select, plus Not sure.
- `painZonesState: "unknown"` (Not sure) means `painZones` is `null` or empty. It is never read as "no pain anywhere".
- `not_asked` means the movement had no pain, so the zone question was never shown.
- Zone ids come from `shared/narrowing_<region>.json` (`painZones` per movement). They are draft placeholders until the clinician has seen them.
- `knee.spreads`, `lumbar.spreads` and `<region>.elsewhere` are valid ids. `spreads` is never an expected zone, so it never changes a muscle's score by itself.
- The zone answer never changes the gate verdict. It feeds the doctor-only ranking.

Decision for the doctor, then the team: the first movement answer. Today the app on `develop` already offers No pain, Pain, Weak, Could not do it. Proposed final set, if the doctor says yes: Normal, Pain, Weak, Could not do it, Not sure, several of Pain, Weak, Could not do it selectable together. Not sure is unknown for all three fields. The existing `painful`, `weak` and `unableToDo` already carry the answer, so no new key is needed for weakness.

Numbness or tingling during a movement: kept out of this format round on purpose. Taha's suggestion (record it as a structured neurological fact, let the gate's existing care levels decide, not an automatic emergency) needs a new gate input and rule. That is a gate change for Person A, Person C and the doctor, in its own round. Until then the safety note only tells the patient to stop.

## 6. Proposal D: question option sets

Add these optional keys to a question (the question files, not the answer):

| Key | Type | Meaning |
| --- | --- | --- |
| `optionIds` or `options[].id` | stable string ids | A stable id per option, never renamed once published. The Urdu and Roman Urdu phrase lists point at these ids. |
| `allow_free_text` | boolean | May the patient write in their own words. For red flags it also needs the dev flag, then a clinician decision. |
| `allow_skip` | boolean | Always false for red-flag questions. A test enforces it. |
| `allow_not_sure` | boolean | Default true. False only for steps that are not questions ("I tried it"). |
| `needs_body` | boolean | Show the "See the body" pill. False for all red-flag questions (the 3D body is hidden there). |
| `body_focus` | string or null | The structure or zone the pill should focus on. |

Taha's `ChatQuestion` already uses the first five names. Only `body_focus` and the stable option ids are new here.

## 7. Contract version

- Bump the question and answer schema version once, for the whole round: `schemaVersion` 2 to 3, with the version recorded in `docs/gate-contract.md` and `shared/formats.md`.
- Old files and old answers stay valid, because every new key is optional. The loaders must accept both versions until all data is migrated.
- Gate rule files do not change, so the bank content versions (`knee-1`, `head-1` and so on) do not change.

## 8. What each person does once we agree

- Person A (Zaid): update `shared/formats.md` and `docs/gate-contract.md`; add the optional keys to the question files; the stable option ids; the English, Urdu and Roman Urdu phrase lists and the labelled write-in test set (danger first); new cases proving an answer with extra keys gives the same output as one without; the clinician review log entry for the free-text design.
- Person B (Taha): the TypeScript detector and matcher client; the zone chips and the first movement answer; storing `source`, `rawText` and `painZones` in the local database as optional columns; translations.
- Person C (Saud): `POST /answers/match`; the Python detector; the audit-log record for write-ins and detector hits; injection tests (typed text must never reach the gate, a prompt or a shell); the evaluation harness (dangerous-error rate target: zero); confirming the loaders and parity script ignore unknown keys.
- All: `scripts/check_gate_parity.py` and `scripts/check_app_signal_parity.py` stay green with both the old and the new answer shapes.

## 9. Questions for the team

1. Do we agree `source` and `rawText` exactly as in section 3, and which `rawText` option (1 or 2)?
2. Do we agree the detector never creates an answer (section 4)?
3. Do we agree the zone keys in the movement result (section 5), and that numbness waits for its own gate round?
4. Do we agree the optional question keys and stable option ids (section 6), and a single version bump to 3 (section 7)?
5. Who edits `shared/formats.md`: Person A, in a PR reviewed by both of you.

## 10. Clinician decisions this depends on

Weakness in the first movement answer; the zone lists; which movements are safe to self-perform; the safety note wording; whether free text on red-flag questions may ever go live; the Urdu and Roman Urdu colloquial phrase meanings. Nothing here is called approved until a named clinician signs the review log.
