# Agreed data formats

Status: draft, awaiting clinician review. These are the four formats agreed by the team, plus the optional additions agreed
in the version 3 round (PRs #29 and #51, answered by Person A, B and C on 2026-11-23 and 2026-11-24).
Demo only, not for real patients.

## Version 3 (2026-11-24): what changed

One contract bump, `schemaVersion` 2 to 3, for the whole round. **Every new key is optional.** An answer, a movement result, a
sync event or a question file without the new keys is exactly what it was before, and gives the same gate output. No gate
rule, care level, bank content version (`knee-1`, `head-1`, ...) or evaluator changed. Loaders accept both versions (no loader
reads `schemaVersion` today; nothing is rejected for being 2 or 3).

| Where | New optional keys |
|---|---|
| Answer (format 1) | `source`, `rawText` |
| Movement result (format 3) | `painZones`, `painZonesState` |
| Sync event envelope (new, section 5) | `region` |
| Question files (new, section 6) | `options[].id`, `allow_free_text`, `allow_skip`, `allow_not_sure`, `needs_body`, `body_focus` |

Nothing below changes how the gate decides. The gate reads `questionId`, `type`, `value`, `state` and
`clarificationAttempted` of an answer, and `movementId`, `state` and `unableToDo` of a movement (`painful` and `weak` only to
validate them). It ignores every other key. Tests prove this in both languages (`server/tests/test_answer_extra_keys.py`,
`mobile/__tests__/answerExtraKeys.test.ts`).

## 1. Answer

```json
{ "questionId": "string", "type": "string", "value": "any", "state": "answered | unknown" }
```

`state` is `unknown` when the user says "not sure". An unknown answer to a key danger question must never produce `SAFE`.

Shoulder v1 adds optional `clarificationAttempted: boolean`. Unknown values are
always null; answered yes/no values are booleans. See
[`docs/gate-contract.md`](../docs/gate-contract.md) for exact typing, completeness,
uncertainty, validation and rule semantics. This v1 contract replaces the
placeholder equality-rule format and needs C's Python implementation.

### Version 3: how an answer was given (`source`, `rawText`)

```json
{ "questionId": "string", "type": "string", "value": "any", "state": "answered | unknown",
  "clarificationAttempted": true,
  "source": "chip | not_sure | skip | write_in_confirmed | write_in_unmatched",
  "rawText": "string | null" }
```

- Both keys are optional. An answer without them is exactly the answer of today.
- `source` says how the answer was given. Only `chip` and `write_in_confirmed` may have `state: "answered"`. `not_sure`, `skip`
  and `write_in_unmatched` are always `state: "unknown"` with `value: null`. Never `false`, never `0`.
- `write_in_confirmed`: the patient typed text, the matcher suggested one of the question's own options, and the patient tapped
  to confirm it. An unconfirmed suggestion is never an answer.
- `rawText` is what the patient typed, kept exactly, or `null`. It is never an input to the gate.
- The answer's optional `rawText` stays on the phone (agreed option 2). It is never copied to the server's answer, context,
  chat, audit or model data. The write-in matcher receives the text to match and keeps no copy afterwards.
- A separate typed description is a different, consented record: after the patient agrees and the assessment is complete and
  SAFE, the phone sends up to 500 English characters to `POST /intakes/{id}/description`. The server checks it before storage,
  keeps it in a separately erasable table, and shows it only to doctors allowed to read that intake. The patient can retrieve or
  delete it from the connected report screen; deletion hard-removes the row. It never answers a question or changes a gate result,
  is never sent to a model, and stays until the patient deletes it. Consent version: `description-server-1`.
- Red-flag questions are fixed, never LLM-worded and never skippable (`allow_skip` is always false for them).

### Version 3: the phrase detector never answers for the patient (agreed strict rule)

The red-flag phrase detector looks at typed text, including text typed under an unrelated question. A hit **never creates or
changes an answer**. Only a patient tap can.

1. A hit opens the matching fixed red-flag question as a yes or no, straight away.
2. Until the patient answers it, that question counts as "Not sure" (`state: "unknown"`, `value: null`) for the gate, so the
   existing clarify-then-escalate path applies. It is never read as "no" and never as safe.
3. The patient's own answer goes through the gate as today.
4. A hit the app cannot map to a question shows the fixed escalation message ("Please see a doctor now", Connect to a doctor,
   Rescue 1122). This is a presentation path and needs the doctor's approval.
5. Every hit is written to the append-only audit log (a hash and a length, not the text).

Person C's chat backend (#32) currently saves a mapped hit as a "yes". Under this rule that changes: Person C has offered to
change it. Until then the behaviour in code differs from this contract.

## 2. Gate output

```json
{
  "verdict": "RED_FLAG | SAFE | CLARIFY",
  "firedRules": [ { "ruleId": "string", "matchedAnswers": ["questionId"], "source": "string", "reason": "string" } ]
}
```

Unchanged in version 3. The rule `REGION_UNSUPPORTED` (a region with no registered bank) is documented in
[`docs/gate-contract.md`](../docs/gate-contract.md).

## 3. Movement result

```json
{
  "movementId": "string",
  "painful": true,
  "weak": false,
  "unableToDo": false,
  "measuredAngle": 0,
  "state": "string"
}
```

`measuredAngle` is a number or `null` when no angle was measured.

### Version 3: where it hurt (`painZones`, `painZonesState`)

```json
{ "painZones": ["knee.front_thigh", "knee.spreads"], "painZonesState": "answered | unknown | not_asked" }
```

- Both keys are optional. Zones are asked only after Pain, multi-select, plus Not sure.
- `painZonesState: "answered"` means `painZones` lists one or more ids. At most the region's `maxZones`.
- `unknown` (Not sure) means `painZones` is `null` or empty. It is never read as "no pain anywhere".
- `not_asked` means the zone question was never shown (the movement had no pain). It behaves exactly like `unknown`: it
  scores nothing and never lowers a muscle.
- Zone ids come from the closed list of the region (`shared/pain_zones_<region>.json`; the shoulder's is
  `shared/pain_zones_shoulder.json`). Ids of the new regions start with the region name (`knee.front_thigh`). The server drops
  any id not in the list.
- `<region>.spreads` and `<region>.elsewhere` are valid ids where the region's list holds them. **The shoulder is the exception:** its ids
  have no prefix, so it uses `spreads` and `elsewhere` (ZD-5). `spreads` and `elsewhere` are never a muscle's typical zone.
- The zone answer never changes the gate verdict. It only refines the order of muscles that narrowing already chose, which is
  seen by the doctor only. Where a muscle typically hurts is `shared/muscle_pain_zones.json`.
- Numbness or tingling during a movement is **not** part of this version. It needs a new gate input and rule, in its own round
  with Person A, Person C and the doctor.

## 4. Narrowing output

```json
{
  "candidates": [ { "muscleId": "string", "confidence": 0.0, "reason": "string" } ],
  "cluster": true
}
```

`cluster` is `true` or `false`. Unchanged in version 3.

## 5. Sync event envelope (version 3, optional `region`)

The envelope of an answer event and of a context event gains one optional key:

```json
{ "idempotencyKey": "...", "intakeId": "...", "contentVersion": "knee-1", "region": "knee", "answer": { } }
```

- `region` is the registry key of the bank (`shoulder`, `knee`, `lumbar`, ... see `mobile/src/regions/registry.ts`), not the
  tapped body id. A context event keeps its own `regionId` (the 3D tap, for example `shoulder_left`); the two names stay
  different on purpose.
- **Optional, and absent means the shoulder.** Every event already queued, and every old client, is read as `shoulder`.
- **Stored once, on the intake, when it is created.** A later event for the same `intakeId` with a different region is rejected
  with `409 REGION_MISMATCH` and nothing is stored. Switching region starts a new intake, so a stored answer is never reused
  across regions.
- **An unknown region is rejected, not guessed:** `422 REGION_UNSUPPORTED`, nothing stored. The phone keeps the data and says
  why.
- `contentVersion` follows the region: it must equal the content version of that region's bank. A mismatch is the existing
  `409 CONTENT_VERSION_MISMATCH`.
- `region` chooses the bank and is never otherwise an input to a safety decision.
- The server work (a migration, per-bank validation, the audit row recording the region) is Person C's and is not part of this
  file. Until the server takes a region, the phone uploads shoulder intakes only and keeps the rest.

### Version 4: optional patient-reported pain trace in context

An optional `painTrace` object may appear in a context snapshot after the patient confirms it. It is contextual evidence for the
doctor report only. The deterministic gate, care level, condition ranking and patient-facing report never read it. A missing key
means "not asked"; `state: "unknown"` means the patient could not trace it.

```json
{
  "state": "answered | unknown",
  "inputMethod": "drag | list | null",
  "bodyModel": "male | female",
  "modelVersion": "body-lite | body-lite-female",
  "points": [],
  "stops": [{"seq": 0, "stroke": 0, "regionId": "string | null", "subRegionId": "string | null",
              "zoneId": "string | null", "resolution": "zone | sub_region | ambiguous | unmapped"}],
  "origin": 0,
  "end": 0
}
```

The server validates limits and shape before returning the trace on the doctor-only report route. List input carries areas only,
never coordinates or mesh names. Unknown traces carry empty arrays and null ends. The trace never changes safety or care results.

## 6. Question files (version 3, optional keys)

A question in `shared/questions_*.json` may carry these optional keys. None of them is read by the gate.

| Key | Type | Meaning |
|---|---|---|
| `options[].id` | stable string | A stable id per option, never renamed once published. Phrase lists point at these ids. |
| `allow_free_text` | boolean | May the patient write in their own words. For red-flag questions the demo decision enables typing without a dev flag only where the deterministic phrase check is ready for the app language; the phone checks first, holds fixed questions open until a patient tap, and uses DEC-7 if checking or matching fails. Current readiness is English. |
| `allow_skip` | boolean | Always `false` for red-flag questions. A test enforces it. |
| `allow_not_sure` | boolean | Default `true`. `false` only for steps that are not questions ("I tried it"). |
| `needs_body` | boolean | Show the "See the body" pill. `false` for every red-flag question (the 3D body is hidden there). |
| `body_focus` | string or null | The structure or zone the pill should focus on. |

These keys are defined here and are not yet written into the question files (Person A, later, region by region, with the Urdu
and Roman Urdu phrase lists).

## Version 3 implementation note (checked 2026-12-04)

The shared universal-questions block (`includes: ["universal"]`) is implemented in both gate evaluators with shared merge cases
and parity coverage. At `develop` 5dcc116, only the chest and abdomen question banks included it. On `feature/complete-region-wiring`,
all 13 region banks include the shared block and have no local duplicate chest/breathing questions. The change preserves each
bank's effective wording, sources, order, and gate behavior; all-region gate parity passed. A bank content version changes when
that bank adopts the block.

The detector combines exact phrase matching with the additive SA-11 option-A English backstop: after removing common words and
lightly stemming, all meaningful phrase words must occur in any order within a six-token window. It is region-scoped and can
only add a fixed safety-question hold; it never answers or clears. This is a prototype with no independent quality evaluation
yet, and may increase false alarms. English is the only enabled typed language.
