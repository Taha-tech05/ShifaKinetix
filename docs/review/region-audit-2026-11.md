# Region content audit, PRs #17 to #28 (November 2026)

Read-only review of the data and gate region additions merged into `develop` through PRs #17 to #28. Nothing was changed while reviewing. Everything here is draft, awaiting clinician review. Nothing is called doctor-approved.

Baseline for diffs: `841ecc1`, the last commit before #17. Reviewed at `develop` commit `4db090e`.

Scope limits: I checked structure, wiring, sources and wording in every region file. I did not read the full text of every cited page (the Leicestershire PDFs were not read), and I did not review the narrowing muscle content.

## Headline

1. The new banks are registered in both evaluators, but nothing in the app uses them. Every runtime caller uses the default shoulder bank:
   - `mobile/src/gate/safetyFlow.ts:20,39`
   - `mobile/src/storage/intakeStore.ts:161`
   - `mobile/src/gate/sessionAdapter.ts:100`
   - `server/app/session_gate.py:182`

   A knee or hip user would still get the shoulder questionnaire today. Nothing broke, but "the gate checks the new region's rules" is true only in the evaluators and tests.
2. The shoulder files are untouched. Parity, tsc, lint (0 errors), the server tests and the storage tests are green.
3. Several region-specific dangers are missing or partial (see check 4).
4. PR #21 changed the existing knee bank, and a TS test was dropped.

## 1. Gate registration

TypeScript, `mobile/src/gate/evaluate.ts`, `BANKS`:

```
lumbar, ankle, neck, hip, elbow, wrist, chest, abdomen, calf, forearm, head
  -> makeBank('<region>', <region>Questions, <region>Rules)   (knee was already there)
```

Python, `server/app/gate.py:51`:

```python
**{r: load_bank(r) for r in ("knee","lumbar","ankle","neck","hip","elbow","wrist","chest","abdomen","calf","forearm","head")}
```

Each of the 12 regions has its own questions, rules and fixtures file. Gate parity passes with these fixture counts: knee 39, lumbar 33, ankle 32, neck 27, hip 36, elbow 30, wrist 37, chest 28, abdomen 39, calf 27, forearm 27, head 48.

**Can an unregistered region return SAFE? No test covers it, so this check fails.**

- Python: `BANKS[region]` raises `KeyError`, so it fails closed.
- TypeScript: `BANKS['typo']` is `undefined`, and `evaluate(answers, undefined)` silently falls back to the shoulder bank. Another region's answers give `INPUT_INVALID` (a red flag), but a full set of shoulder answers could give SAFE.
- The two evaluators behave differently here.

## 2 to 9. Matrix per region

Key: ✓ pass, ~ partial or unclear, ✗ fail or missing.

| Region | 2 Q basics | 3 Universal flags | 4 Region danger | 5 Visceral | 6 Wording | 7 Invented numbers | 8 Sources | 9 Zones/notes |
|---|---|---|---|---|---|---|---|---|
| knee | ✓ | ✗ no weight loss, cancer, night, rapid | ✓ Ottawa (5 items) | ✓ | ✓ | ~ pain ≥8 / 6 to 8 | ✓ | ✓ |
| lumbar | ✓ | ✓ (trauma weak) | ✓ | ✓ | ✓ | ~ pain ≥8 / 6 to 8 | ✓ | ✓ |
| ankle | ✓ | ✗ no weight loss, cancer, night | ✓ Ottawa | ✓ | ✓ | ~ pain ≥8 / 6 to 8 | ✓ | ✓ |
| neck | ✓ | ✗ no weight loss, cancer, night, rapid, swelling | ~ Canadian C-spine yes; myelopathy ✗; dissection ~ | ✓ | ✓ | ✓ | ✓ | ~ no notes |
| hip | ✓ | ✗ no weight loss, cancer, night | ✓ | ✓ | ✓ | ✗ pain ≥8 gives EMERGENCY | ✓ | ~ no notes |
| elbow | ✓ | ~ no night or rapid | ✓ | ✓ | ✓ | ✓ | ✓ | ~ no notes |
| wrist | ✓ | ~ no night or rapid | ~ scaphoid ✗, tendon-sheath infection ✗ | ✓ | ✓ | ✓ (2 weeks: PDF not checked) | ✓ | ~ no notes |
| chest | ✓ | ✗ no trauma, neuro, weight loss, cancer, swelling | ~ cardiac ✓, aortic ✓, PE ~, pneumothorax ✗ | ✓ | ✓ | ✓ | ✓ | ~ no notes |
| abdomen | ✓ | ✗ no trauma, neuro, weight loss, cancer | ~ acute abdomen ✓, hernia ✓, aortic aneurysm ~ | ✓ | ✓ | ✓ | ✓ | ~ no notes |
| calf | ✓ | ~ no night | ~ DVT ✓, compartment syndrome ~ | n/a | ✓ | ✓ | ~ trust leaflet only | ~ no notes |
| forearm | ✓ | ~ no night or rapid | ~ compartment ~ | n/a | ✓ | ✓ | ✓ | ~ no notes |
| head/jaw | ✓ | ✗ no weight loss, cancer, night, swelling | ~ giant cell arteritis ✓, exertional jaw pain ✗ | ~ | ✓ | ✓ | ✓ | ~ no notes |

### Check 2, question basics

- Every question has an id, a source and the draft label.
- No skip option found.
- Every hard-stop question is reachable. The `onset` question is a hard-stop with no rule of its own; it opens the linked questions.
- No rule fires on a "No" answer.
- "Not sure" on a hard-stop gives CLARIFY, never SAFE. A generated-input test checks that "Not sure" never scores lower than "No".

### Check 3, universal red flags

| Flag | Missing from |
|---|---|
| Night or rest pain | Every region except lumbar |
| Weight loss | knee, ankle, neck, hip, chest, abdomen, head |
| Cancer history | the same 7 regions |
| Rapid progression | knee, neck, elbow, wrist, forearm |
| Trauma or mechanism | chest, abdomen |
| New neurological deficit | chest, abdomen |
| Swelling or deformity | neck, chest, head |
| Neurovascular signs | chest, abdomen, head |

Whether each flag applies to each region is a clinician decision.

### Check 4, region-specific danger coverage

| Region | Item | Status |
|---|---|---|
| neck | Canadian C-spine (age 65, dangerous mechanism, tingling, rotation) | present |
| neck | Myelopathy | missing |
| neck | Dissection warning signs | partial (confusion and slurred speech only) |
| chest | Cardiac | present |
| chest | Aortic dissection (tearing pain) | present |
| chest | Pulmonary embolism | partial (fast heart, coughing blood; no leg signs) |
| chest | Pneumothorax | missing (and no trauma question) |
| abdomen | Acute abdomen | present |
| abdomen | Strangulated hernia | present |
| abdomen | Aortic aneurysm | partial (only a generic sudden-severe question) |
| lumbar | Cauda equina, infection, cancer | present |
| hip | Cannot bear weight, septic joint | present |
| knee | Ottawa knee (age 55, fibula head, patella, bend, 4 steps) | present |
| ankle | Ottawa ankle (malleolus, midfoot, 4 steps) | present |
| calf | DVT | present |
| calf | Compartment syndrome | partial |
| forearm | Compartment syndrome | partial |
| wrist/hand | Scaphoid | missing |
| wrist/hand | Tendon sheath infection | missing |
| head/jaw | Giant cell arteritis | present |
| head/jaw | Jaw pain with exertion | missing |

### Check 5, visceral mimics

- Chest and abdomen are present and escalate to a red flag.
- Elbow and forearm have an exertional arm-pain question.
- The shoulder bank has no shoulder-tip question (and was not changed).
- Jaw: giant cell arteritis only, no jaw pain on exertion.
- All regions share the opening "chest pressure now?" question.

### Check 6, wording

Grepped every changed file for "validated", "approved", "verified", "clinically" and "diagnos". No hit claims clinician approval or a diagnosis. Every hit is a disclaimer such as "not validated" or "not a diagnosis".

### Check 7, numbers without a cited source

- **Pain score ≥8 and 6 to 8** in the knee, lumbar, ankle and hip rules (`shared/gate_rules_hip.json:62,209`, `gate_rules_knee.json:268`, `gate_rules_lumbar.json:149`, `gate_rules_ankle.json:238`). The NHS pages say "severe" and give no number. The hip rule `E_severe_after_injury` turns this cutoff into an EMERGENCY.
- **Points and levels** (1 or 2 points, SOON 2 / URGENT 4) in all banks. Labelled "software policy".
- **Duration cap** of 36500 days is a software choice.

Numbers I checked and found sourced:

- 55 and 65 years, and 4 steps: Ottawa and Canadian C-spine papers.
- 1 metre, 5 stairs, 3 months, 30 minutes and "hour": found in the NHS pages.
- "4 weeks" (calf): from a trust leaflet PDF I did not read.

### Check 8, sources

- All 31 cited URLs resolve. The three PubMed papers match their claims (Canadian C-spine, Ottawa ankle, Ottawa knee).
- Every source is in `shared/clinical_sources.json`.
- Nothing looks fabricated.
- Calf rests on a Leicestershire trust leaflet because the NHS has no leg-pain page.
- Three NHS URLs now redirect: headaches, neck-pain, testicle-pain.
- "unsourced" appears only on the pain-zone data, labelled "doctor to confirm".

### Check 9, pain zones and safety notes

- Knee, ankle and lumbar: all 18 movements carry the same fixed note, with "Move only as far as comfortable. Stop if pain is sharp or severe" and the numbness/tingling stop.
- The straight leg raise is not offered as a self-test. It is marked `doctor_to_confirm`, with "the app should not offer it".
- Minor: `side_lying_leg_lift` is tagged `safe_seated`.
- The other 9 regions have no safety notes or pain zones. That is outside #28's scope, but the "movement steps always show…" rule must be met when they are wired in.

## 10. Shoulder flow

No changes since `841ecc1` to the shoulder questions, rules, fixtures, narrowing, regions, movements, flow, `session_gate.py` or `audit.py`. The only code files changed are `evaluate.ts` and `gate.py` (the region lists).

Exceptions that are not shoulder but are worth noting:

- Commit `cca4496` (#21) added 2 questions (`numb_injury`, `colour_injury`) and 2 EMERGENCY rules to the knee bank that Saud merged in #16. Gate rule changes need approval from both A and C.
- `gateKnee.test.ts` and `test_gate_knee.py` were replaced by generic region tests. The Python version kept all the knee properties. The TS test "a shoulder answer is not valid in the knee bank" (`INPUT_INVALID`) was dropped, and `gateRegions.test.ts` has no `INPUT_INVALID` check.

## 11. The two merges of `develop` into branches

- Elbow branch (`4c3896d`): brought 135 files of chat, server and migration work into the branch. That work was already on `develop`.
- Movement-zones branch (`5f09db0`): 7 files, also already on `develop`.
- Net effect on `develop`: #22 is 13 files (elbow data and the region lines). #28 is 11 files (pain zones and narrowing for knee, ankle and lumbar). Neither imported anything new.

## 12. Checks on `develop`

| Check | Result |
|---|---|
| `scripts/check_gate_parity.py` | pass (13 regions) |
| `scripts/check_app_signal_parity.py` | pass (22 outputs) |
| `npx tsc --noEmit` | pass |
| `npm run lint` | 0 errors, 60 warnings |
| `npm test` | 1296 pass, 1 fail |
| `npm run test:storage` | 20 pass |
| `pytest` (server) | 3997 pass, `test_migrations.py` excluded |
| `ruff check .` | pass |
| `scripts/check_mobile_sync.py` | unclear, failed on a Windows file lock |

- The failing mobile test is in `liveScreen.test.tsx`. It passed 20/20 when run alone, so it was probably a timeout under load (not confirmed). The files it covers were not changed.
- `test_migrations.py` was excluded because the local venv lacks `alembic`. Nothing was installed.
- `check_mobile_sync.py`: the first run (system Python) said "Disposable server did not become ready". The venv run failed at temp-file cleanup, so whether the sync passes is unknown.

## Ranked problems (safety-critical first)

1. The new banks are not wired into any runtime path. Wiring them in is its own safety change.
2. An unregistered region falls back to the shoulder bank in TS and raises an error in Python. No test covers either.
3. Missing or partial region dangers: neck myelopathy and dissection; chest pneumothorax and no trauma question; abdomen aortic aneurysm; wrist scaphoid and tendon-sheath infection; head/jaw exertional jaw pain; calf and forearm compartment syndrome; no shoulder-tip mimic in the shoulder bank.
4. `neck.cannot_turn` asks users to rotate their own neck after any injury. The source rule does this only for low-risk patients, and it is not validated as a self-test.
5. Pain ≥8 is a cutoff with no source. It triggers an EMERGENCY in hip and drives points in knee, lumbar and ankle.
6. Universal flags are missing (night pain in 11 regions, weight loss and cancer in 7).
7. #21 changed the existing knee bank, and a TS knee test was dropped.
8. Nine regions have no movement safety notes. The straight leg raise zone ids are defined but dormant.

## Who needs to act (from the repo's ownership notes)

- **The doctor:** everything in problems 3 to 6, all points, levels and cutoffs, the pain-zone muscle mappings, and whether any self-performed straight leg raise or back-arch is acceptable.
- **Saud (server and gate side):** fail-closed handling of an unregistered region with a test, wiring banks by region, the knee-bank change in #21, and the missing `alembic` in the local server environment.
- **Zaid:** the `shared/muscle_pain_zones.json` mappings and confirming the zone ids against the model.
- **Person A (author of #17 to #28):** restore the dropped TS test, confirm #21's knee change was approved, and add safety notes for the other regions.
