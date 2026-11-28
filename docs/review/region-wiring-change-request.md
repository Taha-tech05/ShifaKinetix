# Change request for Saud: wire the gate callers by region

> **Update 2026-11-28:** the wiring is complete and all 13 regions are enabled for the demo. The doctor-review condition below is no longer
> required to show a region in the demo (team decision: no real patients). Content stays labelled draft. Kept as history.

Status: request only. Nothing in `mobile/src/gate/`, `shared/` or `server/` was edited for this. Everything is draft, awaiting clinician review.

> **Status update 2026-11-24 (from Saud, spot-checked by Taha on `origin/develop`).** Items **1 to 9 and A are DONE on develop**: the evaluators take a bank, `bankFor` fails closed for an unknown region, `safetyFlow.ts` and `sessionAdapter.ts` take the region's bank, `safetySession.ts` builds its bank from `gateRegion(...)`, `sessionEvaluator.ts` passes `gateRegion(selection.regionId)` to `evaluateSessionGate` (so `runGate` is judged under the region's bank), and the server's `session_gate.py` takes a `region`. Taha re-read items 1 to 4, 6, 7, 8 and A in the code; items 5 (`storage/intakeStore.ts`) and 9 (the Python `gate.py` defaults) are done per Saud and were not re-read.
> **Still open:** **B** (the sub-region check in `safetySession.ts`: Saud's file, it needs the region maps from PR #63, so it waits for #63 to merge) and **C** (`LEGACY_REGION`: undecided). The tables below are kept as the record of what was asked; read the status first.
Source: `docs/review/region-audit-2026-11.md` (headline 1 and problem 1 and 2).

## Why

The 12 new region banks are registered in both evaluators (`BANKS` in `mobile/src/gate/evaluate.ts`, `BANKS` in `server/app/gate.py`), but every runtime caller uses the default shoulder bank. A knee or hip user would be asked the shoulder questions, and a SAFE would mean nothing for their region.

## What the UI side now does (branch `feature/region-registry`)

- `mobile/src/regions/registry.ts` lists the 13 regions. Only `shoulder` has `enabled: true`.
- A chosen spot in any other region (or an unknown id) goes to `/report/region-unavailable` and can never reach SAFE-only screens, narrowing, the movements or the AI chat. This is checked in `SafeGuard`, `runNarrowing`, `narrowingInputFrom`, `flow/live.ts`, `store/session.ts` (`runGate` never computes a verdict for such a region) and the `report/_layout.tsx` (deep links).
- Because of this, nothing broke while the callers below still used the shoulder bank.
- Each region also has `reviewStatus` (`'draft'` until a named clinician has reviewed it). An enabled region that is still `'draft'` shows the line "Draft, awaiting clinician review". The free-text composer of the chat (`chat/live/helpers.ts` `composerAllowed`) takes the region id and refuses a region that is not enabled.

## Callers that hard-coded the shoulder bank (items 1 to 9: DONE on develop, see the status at the top)

| # | File and place | What is hard-coded | What is needed |
|---|---|---|---|
| 1 | `mobile/src/gate/evaluate.ts:195` `evaluate(input, bank = SHOULDER)`, also `isValidAnswer` (173), `halfPoints` (165), `impliedAnswer` (257) | Default bank is the shoulder. The module-level `questions`, `rules`, `THRESHOLDS`, `CONTENT_VERSION` (131 to 135) are the shoulder bank under the old names. | Callers pass `BANKS[regionKey]`. Decide whether the default should go away. |
| 2 | `mobile/src/gate/evaluate.ts` `BANKS[...]` lookup | An unregistered region: `BANKS['typo']` is `undefined`, and `evaluate(answers, undefined)` silently uses the shoulder bank. A full set of shoulder answers could give SAFE. Python raises `KeyError` (fails closed). | Make TS throw or return a RED_FLAG/`INPUT_INVALID` for an unknown region, like Python, and add a test in both evaluators (audit check 1). |
| 3 | `mobile/src/gate/safetyFlow.ts:7,20,39` | Imports `questions` (the shoulder alias) and uses it in the follow-up lookup, the asked-question filter and `safetyProgress`. | Take the region's bank (questions) as a parameter. |
| 4 | `mobile/src/gate/sessionAdapter.ts:8,10,98-100` | `evaluateSessionGate` calls `evaluate(canonical)` with the default bank. `ids` and `safetyAnswersFrom` use the shoulder `questions`. | `evaluateSessionGate(input, regionKey)` and a bank-aware `safetyAnswersFrom`. |
| 5 | `mobile/src/storage/intakeStore.ts:1,59,65,68,161` | Imports `questions_shoulder.json`. `cachedQuestions` writes and compares the shoulder bank. `evaluate(await this.answers(intakeId))` uses the default bank. | Cache per region (key the cached bank by region) and evaluate with that region's bank. Needs a storage migration decision. |
| 6 | `mobile/src/gate/safetySession.ts:1,9,24,85` | `ids` is built from the shoulder questions. `readContext` accepts only `shoulder_left` and `shoulder_right`. The resume error text says "shoulder location". | Region-aware question ids, accept the registry's enabled region ids, and generic error text. Today a saved intake for another region is refused here (fail closed); keep that for regions that are not enabled. |
| 7 | `mobile/src/store/session.ts` `runGate` (the call to `evaluateStoredSessionGate`) | Calls the shoulder gate with no region. The UI side now refuses to call it for a region that is not enabled. | Pass the selection's region to `evaluateStoredSessionGate` / `sessionEvaluator.ts`, then the UI-side early return can stay as a second layer. |
| 8 | `server/app/session_gate.py:180-182` | `evaluate(canonical)` with the default shoulder bank (`gate.py:166`, `bank: Bank = SHOULDER`). | Select `BANKS[region]` from the saved session and fail closed if the region is missing. |
| 9 | `server/app/gate.py:51,109,122,166` | Same default-bank pattern as the TS side. | Same decision as #1 for the Python evaluator, and mirror it so `scripts/check_gate_parity.py` still passes. |

## Copy in the gate folder that says "shoulder" (not editable from the UI side)

- `mobile/src/gate/SafetyQuestionnaire.tsx:136` "Shoulder safety check" and `:143` "Choose shoulder location".
- `mobile/src/gate/safetySession.ts:85` "different shoulder location".
- `mobile/src/gate/questionHelp.ts:14` "Compare with your other shoulder." (a per-question help text. This may be correct for the shoulder bank. It needs a per-region help table.)

`mobile/__tests__/noHardcodedShoulder.test.ts` lists these three files. When they are fixed, that test (which expects them to still say "shoulder") has to be updated in the same PR.

## Tests to add with the wiring

- An unregistered region cannot return SAFE in either evaluator, with the same behaviour on both sides (audit check 1).
- The TS test "a shoulder answer is not valid in the knee bank" (`INPUT_INVALID`) that was dropped in #21 (audit section 10).
- `gateRegions.test.ts` should check `INPUT_INVALID` for cross-region answers.
- For each region you wire: the resume path, the storage cache and `session_gate.py` use that region's bank end to end.

## Do not enable a region until all of these are done

`REGIONS.<key>.enabled` in `mobile/src/regions/registry.ts` is a one-line flag. Flip it for a region only after:

1. The callers above use that region's bank (items 1 to 9 and A: DONE on develop; item B, the sub-region check in `safetySession.ts`, is open and waits for #63).
2. The doctor has reviewed the region's red-flag bank and the missing dangers from the audit (problems 3 to 6: for example neck myelopathy and dissection, chest pneumothorax and the trauma question, wrist scaphoid, the pain-score cutoff, the missing universal flags).
3. The region has its own picker geometry, movements, pain zones and narrowing data, and the movement safety note ("Move only as far as comfortable. Stop if pain is sharp or severe.") is shown on its movement steps. Zaid confirms the zone ids against the model.
4. Both the male and the female model resolve to the same region ids (`regionRegistry.test.ts` checks this for every enabled region).

The registry flag is data, so enabling a region needs no other UI change once the above is true. The tests iterate the registry; update the "enabled set equals exactly `['shoulder']`" test in the same PR as the flag.

## Added with the region maps (T2): the three places in `src/gate/` Saud owns

The UI side now has a map and geometry for all 13 regions (`mobile/src/regions/data/`, `maps.ts`, `geometry.ts`, `labels.ts`). `selection.regionId` can therefore be `knee_left`, `lumbar` (midline, no side) and so on, and `selection.subRegionId` is a string from that region's map. Nothing in `src/gate/` was edited. What needs your decision:

| # | Where | Today | What is needed |
|---|---|---|---|
| A (**DONE**) | `mobile/src/store/session.ts` `runGate`, which calls `evaluateStoredSessionGate` (imported there under the name `evaluateStub`) | Called with the answers only, so it judges every intake with the shoulder bank. The UI returns early for a region that is not enabled. | Pass the selection's region (`regionKeyOf(selection.regionId)`) through `sessionEvaluator.ts` to `evaluateSessionGate(input, regionKey)`. The UI early return stays as a second layer. This is audit problem 1 and item 7 above. |
| B (**open, waits for #63**) | `mobile/src/gate/safetySession.ts:36-38` (`readContext`) | Checks `SUB_REGIONS.includes(subRegionId)` only for the legacy (shoulder) region; for other regions it only checks that `subRegionId` is a string. Midline ids ("lumbar") now pass `regionKeyOf`. | For a region that is enabled, accept a `subRegionId` only if it is in that region's map: `mapOf(key).subRegions.some((s) => s.id === id)` (`mobile/src/regions/maps.ts`). Keep refusing regions that are not enabled (`isRegionEnabled`). Same file, `:85`: the "different shoulder location" text. |
| C | `mobile/src/gate/region.ts:10` `LEGACY_REGION = 'shoulder'` and `gateRegion()` | Nothing recorded (null or undefined) means the shoulder, so an old saved intake still works. Anything malformed is `''` and fails closed. | Keep as is for old intakes. Decide whether a NEW intake (one with a `selection`) should ever fall back to it. I suggest not: a new intake always names its region. |

Flipping a region's `enabled` flag needs A and B done (your wiring) and Zaid's content review of the region (including the sub-region ids in `shared/pain_zones_*.json` and the movements). Changing the test that pins the enabled set to `['shoulder']` needs both of you as PR reviewers.
