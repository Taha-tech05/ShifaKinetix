# Format proposal: the region on sync events, and a shared universal-questions block

Status: PROPOSAL by Person C (Saud), for Person A (Zaid) and Person B (Taha) to answer in the SAME round as
`docs/format-change-proposal.md` (#29). Draft, awaiting clinician review. Nothing in this file changes a format:
`shared/formats.md`, the evaluators and the server stay as they are until all three owners agree and both evaluators and the
tests are updated together (`CLAUDE.md`, section 5). Zaid edits `shared/formats.md` for version 3; these two items go into the
same version bump so we bump once.

## 1. Why the server needs the region

The gate now has a bank per region and both evaluators fail closed on a region with no bank (#49). The app judges each intake
under its own region. The **server cannot**:

- A sync event carries `questionId`, `type`, `value` and `state`, and no region.
- Question ids overlap between banks (`chest`, `breathing`, `onset`, `pain_score`, `duration` are in all or nearly all of
  them), so the server cannot infer a region from the answers.
- The server checks every event against the shoulder content version and judges every intake under the shoulder bank. A knee
  intake therefore fails closed on the server (it is never judged by the wrong bank), but it also can never be uploaded.

Until this is agreed the phone refuses to upload any intake that is not a shoulder intake, says so in plain words, and keeps the
data (`SYNCABLE_REGIONS` in `mobile/src/storage/intakeStore.ts`).

## 2. Proposal A: an optional region on the sync event

Add one optional key to the envelope of an answer event and of a context event (format 1 and 3 envelopes, not the answer
itself):

```json
{ "idempotencyKey": "...", "intakeId": "...", "contentVersion": "knee-1", "region": "knee", "answer": { } }
```

Rules:

- **Name and value.** `region` is the registry key of the bank (`shoulder`, `knee`, `lumbar`, ... see
  `mobile/src/regions/registry.ts`), not the tapped body id. A context event already has `regionId` (`shoulder_left`, the
  3D tap); reusing that name for a different thing would be confusing. (Taha and Saud both said `regionId` in chat: the
  decision for the round is the name.)
- **Optional, and absent means the shoulder.** Every event the phone has already queued, and every old client, has no `region`
  and is read as `shoulder`. Nothing that exists today changes.
- **Stored once, on the intake, when it is created.** The first event for an `intakeId` sets the intake's region. Later events
  for the same intake must carry the same region (or none, if it is the shoulder); a different one is rejected with
  `409 REGION_MISMATCH` and nothing is stored.
- **A region with no bank is rejected, not guessed.** `422 REGION_UNSUPPORTED` and nothing stored, so a typo can never be
  judged by the shoulder bank. The phone keeps the data and shows why (as it already does).
- **The content version follows the region.** `contentVersion` must equal the version of THAT region's bank (`knee-1`,
  `shoulder-3`, ...), not the shoulder's. A mismatch is the existing `409 CONTENT_VERSION_MISMATCH`.
- **The gate on the server runs with that region's bank**: `is_valid_answer`, `evaluate`, the session gate and the audit row
  use the intake's bank. The audit row gains the region (it already records the rule version).
- **The gate decision does not change.** Same evaluators, same outputs; `REGION_UNSUPPORTED` is the only new rule (already in
  `docs/gate-contract.md`). `region` is never an input to a safety decision beyond choosing the bank.

### Server work this needs (Saud)

| Piece | Change |
| --- | --- |
| Table `intakes` | New column `region` (not null, default `shoulder`) and migration `0004`; the drift test keeps the models and the migration equal. |
| `store.py`, `api.py` | Read the intake's region; build the bank once per request; validate answers and the content version against it. |
| Narrowing | `narrow(results, region)` already exists for 13 regions (#40). |
| Doctor report | A non-shoulder region has no condition table, so there is **no ranked differential** for it yet (`differential: []`, with the gate result, facts and narrowing). Zaid's condition tables and the doctor are needed before a region has a differential. |
| Chat, check-in, matcher | They read the intake's bank the same way; the phrase detector and matcher lists are shoulder questions today and need per-region lists before those endpoints are enabled for another region. |
| Tests | An old event without `region` is still accepted; a knee intake is judged by the knee bank; a mismatch and an unknown region are rejected; `check_gate_parity.py` is unchanged. |

### Phone work this needs (Taha)

Send `region` on every event of a non-shoulder intake (it is stored on the intake already, `IntakeStore.region()`); add the
region to `SYNCABLE_REGIONS` only when the server accepts it. Keep the message when it does not.

### What does not change

Region flags in `mobile/src/regions/registry.ts` stay `enabled: false` for every region except the shoulder. Accepting a region
on the server does not enable it for patients: that needs the doctor's review of the region's bank (the audit's problems 3 to
6) and the gate wiring.

## 3. Proposal B: one shared block for the universal flags

### What is true today (measured on `develop`)

- `breathing` and `chest` and the rules `E_breathing` and `E_chest` are copied into every bank that has them. Their wording
  and clarification text differ by region (`breathing` has six wordings across 13 banks), but their safety fields (type, tier,
  danger answers, options, the rule's clauses and level) are identical everywhere. `server/tests/test_universal_questions.py`
  fails CI if that ever stops being true.
- The flags Zaid listed are **not universal today**: `weight_loss` and `night` exist only in the lumbar bank, `cancer` only in the
  shoulder, `worsening` only in hip and lumbar. Most banks do not ask them at all. (This is the audit's "missing universal
  flags".)
- Some shared-looking questions differ on purpose: `pain_score` is a weighted question in 5 banks and context-only in 8, and the
  lumbar `onset` has an extra danger answer (`serious_accident`).

### Proposal

- Two new files: `shared/questions_universal.json` and `shared/gate_rules_universal.json` (same shape as a bank). They hold the
  flags that apply to every region: the two emergency questions, and, once the doctor defines them, night pain, unexplained
  weight loss, cancer history and rapid progression.
- A bank may list `"includes": ["universal"]`. Both evaluators merge the universal block into the bank **when the bank is
  loaded** (Python `load_bank`, TypeScript `makeBank`), so they cannot drift: there is one copy of each question and rule.
- A universal question is asked **once per intake**, whatever the region. Its answer is stored once and every region's gate
  reads it.
- A region may add region-specific questions (the knee's Ottawa questions) and may keep a region-specific wording of a universal
  question only through an explicit `wording` override (a clinician's choice, visible in review). Safety fields cannot be
  overridden.
- Order of evaluation, outputs and care levels do not change. Universal rules run in the bank's rule order after the bank's own.

### Why this is a format change

`gate_rules*.json` and `questions*.json` gain an `includes` key; both loaders and `check_gate_parity.py` change; the content
version of each bank that adopts it changes (`knee-1` to `knee-2` ...). It is **not** needed for the region work in section 2.

### Order of work if agreed

1. Zaid and the doctor decide the universal flags and their care levels (clinical content, nothing here chooses them).
2. Saud implements the merge in both evaluators and the parity test, with the existing universal test as the guard.
3. Zaid moves the copies into the block, region by region; the parity script and `test_universal_questions.py` must stay green at
   every step. Regions stay disabled until the doctor has reviewed them.

## 4. Questions for the round

1. Name of the field on the sync envelope: `region` (registry key, proposed) or `regionId`?
2. An unknown region on the server: reject with 422 and store nothing (proposed), or store and fail closed?
3. Does `contentVersion` follow the region's bank (proposed)?
4. Do we put the region and the version bump into the single `schemaVersion` 3 round?
5. Shared universal block: agree the design in section 3 (`includes`, loaded by both evaluators, asked once)? Who proposes the
   clinical list of flags to the doctor?

## 5. Not claimed

Nothing here is clinician-approved. The server cannot take another region until this is agreed and built, and no region may be
enabled for patients until the doctor has reviewed its red-flag bank.
