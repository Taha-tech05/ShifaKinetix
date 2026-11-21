# 07 — Tests

All suites were run on 2026-10-14 in a fresh clone of branch `feature/B-server-screens` (HEAD b57b1e8) with fresh installs (see 06). Evidence is the console output captured during the run. CI results for the same commit are NOT AVAILABLE (the branch is not on GitHub); CI results for `develop` and `feature/C-docs-auth` are in 04.

## 1. Results per package

| Package | Command | Passed | Failed | Skipped | Time |
|---|---|---|---|---|---|
| mobile (jest, `__tests__/`) | `cd mobile && npx jest --ci` | 569 (31 suites) | 0 | 0 | 75 s |
| mobile storage (real Node SQLite) | `npm run test:storage` | 20 (2 suites) | 0 | 0 | 14 s |
| mobile typecheck | `npx tsc --noEmit` | exit 0 | — | — | 14 s |
| mobile lint | `npm run lint` | 0 errors, 26 warnings | — | — | 36 s |
| server (pytest) | `cd server && python -m pytest -q` | 2480 | 0 | 0 | 82 s |
| server lint | `ruff check .` | exit 0 | — | — | 3 s |
| API boundary tests | `python -m pytest -q scripts/review_pr8_boundaries.py` | 4 | 0 | 0 | 9 s |
| gate parity TS vs Python | `python scripts/check_gate_parity.py` | 47 cases match | 0 | — | 1 s |
| app-signal parity TS vs Python | `python scripts/check_app_signal_parity.py` | 51 cases match | 0 | — | 1 s |
| mobile ↔ real API integration | `python scripts/check_mobile_sync.py` (starts a disposable loopback server with a temporary SQLite file, then runs the mobile SQLite/API tests against it; `mobile/__integration_tests__/mobileSync.test.ts` has 5 test declarations) | exit 0 | 0 | — | 20 s |
| PostgreSQL API tests | CI job `server-postgres` (`pytest -q tests/test_api.py` against postgres:16) | NOT RUN LOCALLY; last CI run green (run 38596899607) | — | — | — |
| Real phone / airplane-mode test | — | NOT DONE (see `docs/panel-action-register.md` A03, A08: "device airplane test pending"; `docs/safety-integration.md:162`) | — | — | — |

Notes: 2480 pytest items are mostly parameterised: `test_complex_cases.py` alone is 1923 items (81 movement combinations × 2 properties, all pairs of danger or not-sure answers, 2000 random intakes in one item). Earlier documents quote other totals (`docs/person-a-verification.md`: "450 passed" for mobile at an earlier commit; `docs/person-c-integration-request.md`: "2484 local tests" = pytest + others at that time; `docs/person-c-rules-review.md:97`: "8 failed, 2463 passed" at an earlier commit). The numbers in the table are from today's run only.

## 2. Test files (one line each)

### mobile/__tests__ (jest; declared `it/test` count by static grep — `.each` tests expand further)
| File | Declared | What it tests |
|---|---|---|
| `animationRig.test.ts` | 19 | rig data computed from the mesh, arm transforms (real lite pack when present) |
| `answerButton.test.tsx` | 7 | the answer button component |
| `apiClient.test.ts` | 7 | bearer credentials, durable acknowledgement matching, HTTP error messages, patient cannot load doctor report |
| `assessmentSync.test.tsx` | 3 | sync screen: patient never offered differential, disconnect clears report |
| `autoFocus.test.ts` | 13 | camera auto-focus per selection |
| `depthNarrowing.test.tsx` | 9 | the placeholder depth question and its effect on narrowing |
| `doctorReport.test.ts` | 3 | non-doctors cannot call the differential loader; server order kept |
| `gate-integrity.test.ts` | 6 | fixtures have provenance and draft labels, every rule traceable, missing/unresolved cannot be SAFE, answer order irrelevant |
| `gate.test.ts` | 1 (`test.each` over all 47 shared cases) | TypeScript gate returns the exact expected output per shared case |
| `handBehindBack.test.ts` | 16 | placeholder kinematics for the hand-behind-back movement (arm does not pass through trunk, real pack) |
| `i18n.test.ts` | 4 | translations per language, params, RTL only for Urdu |
| `intakeFlow.test.tsx` | 22 | fork, routing after gate, movement flow, unknown never changes candidates |
| `liveDurability.test.tsx` | 12 | answers saved before gate and narrowing run |
| `liveNarrowing.test.tsx` | 39 | live narrowing bank, unknown never lowers, margin/cap from shared config, no percent strings |
| `liveScreen.test.tsx` | 14 | live question screen |
| `movements.test.ts` | 19 | movement data (6 movements, ranges, labels) |
| `movementStageLayer.test.tsx` | 2 | MovementStage initial layer |
| `narrowingSignal.test.ts` | 6 | candidates move with answers |
| `narrowingUx.test.tsx` | 30 | candidates from first screen, back/recompute equals fresh run, no percent sign, no assistant |
| `pick.test.ts` | 5 | tap picking (real pack when present) |
| `regionMap.test.ts` | 10 | region map |
| `safetyIntegration.test.tsx` | 11 | app signals request focused follow-ups, cannot grant SAFE |
| `safetyQuestionnaire.test.tsx` | 9 | questionnaire flow to SAFE, clarification, stops |
| `selection.test.ts` | 12 | layer selection |
| `serverConnection.test.tsx` | 13 | sign-in helpers, base-URL rules |
| `serverDoctor.test.tsx` | 18 | audit trail and doctor-report validation |
| `serverReport.test.tsx` | 16 | patient report allow-list validation |
| `serverSync.test.tsx` | 17 | "more cautious" phone-vs-server verdict |
| `sessionStore.test.ts` | 13 | session store |
| `structureType.test.tsx` | 31 | structure-type bank, scoring, unknown contributes nothing, strings |
| `viewerCamera.test.ts` | 23 | camera presets |
| `support/` | — | jest stand-ins for react-native, expo-router etc. (not tests) |

### mobile/__storage_tests__ and __integration_tests__
| File | Declared | What it tests |
|---|---|---|
| `__storage_tests__/intakeStore.test.ts` | 15 | SQLite intake store: resume after restart, uncertainty persistence, offline clearance |
| `__storage_tests__/orderedSync.test.ts` | 5 | ordered outbox, retry of lost acknowledgement, append-only history |
| `__storage_tests__/sqlite.ts` | — | Node-SQLite helper |
| `__integration_tests__/mobileSync.test.ts` | 5 | phone store ↔ real API: sync, roles, doctor-only audit |

### server/tests (pytest items collected via `pytest --collect-only -q`)
| File | Items | What it tests |
|---|---|---|
| `test_agent.py` | 30 | supervisor agent, including the bypass test |
| `test_api.py` | 97 | sync, idempotency, access control, server-side gate, audit, append-only triggers |
| `test_complex_cases.py` | 1923 | sweeps over 81 movement combinations, pairs of answers, 2000 random intakes vs a restated contract, flows |
| `test_conditions.py` | 33 | condition table validation |
| `test_config.py` | 2 | .env loader |
| `test_gate.py` | 93 | Python gate against all 47 shared cases and extra rules |
| `test_health.py` | 1 | /health |
| `test_narrowing.py` | 28 | movement narrowing |
| `test_ranking.py` | 22 | differential ranking |
| `test_rules_have_sources.py` | 86 | every rule and question has a source and draft label |
| `test_session_gate.py` | 94 | live app-signal gate |
| `test_text_filter.py` | 47 | patient text filter (drugs, doses, definite diagnosis) |
| `test_writeup.py` | 24 | LLM write-up cannot reorder, unsafe text replaced |

### scripts/
`check_gate_parity.py`, `check_app_signal_parity.py`, `check_mobile_sync.py`, `review_pr8_boundaries.py` (4 pytest items), `build_app_signal_cases.py` (generator of `shared/app_signal_test_cases.json`).

## 3. Specific claims — EXISTS / PARTIAL / MISSING

| # | Claim | Status | Evidence (file:line) |
|---|---|---|---|
| 1 | unknown-never-becomes-no | EXISTS | gate: `server/tests/test_gate.py:44` `test_not_sure_is_never_safe` (one item per required question) and `:59`; `server/tests/test_complex_cases.py:358` every pair of not-sure answers never SAFE; `mobile/__tests__/gate-integrity.test.ts:34`; app signals: `server/tests/test_session_gate.py:159`; narrowing/ranking: `server/tests/test_ranking.py:114` ("not sure is never treated as no"), `test_narrowing.py:99`; phone narrowing: `mobile/__tests__/liveNarrowing.test.tsx:141`, `structureType.test.tsx:137`. Code: `mobile/src/narrowing/scoring.ts:33,40-41` (unknown results/answers are skipped, never counted as 'no'), `server/app/ranking.py` docstring |
| 2 | gate parity TypeScript vs Python on the shared cases | EXISTS | `scripts/check_gate_parity.py:13-37` (compares TS output, Python output and expected output per case); CI job `gate-parity` (`.github/workflows/ci.yml`); today: "Gate parity passed: 47 complete outputs match." Also `mobile/__tests__/gate.test.ts` and `server/tests/test_gate.py::test_gate_case` each check against the expected output |
| 3 | number of shared cases / danger cases | EXISTS | `shared/gate_test_cases.json`: **47** cases = 34 RED_FLAG + 7 CLARIFY + 6 SAFE. Of the 34 RED_FLAG: 22 are clinical danger cases (16 single-rule `R_*`, `trauma_unable`, `fever_red_joint`, `risk_red_joint`, `danger_over_unknown`, two `conditional_infection_*`) and 12 are fail-closed `INPUT_INVALID` malformed-input cases. `shared/app_signal_test_cases.json`: **51** cases = 15 RED_FLAG + 26 CLARIFY + 10 SAFE. `test_danger_cases_come_first` at `server/tests/test_gate.py:33` |
| 4 | offline gate test | PARTIAL | The gate is pure local code and tested with no network (`mobile/__tests__/gate.test.ts`); SQLite offline persistence tested with a real Node SQLite engine: `mobile/__storage_tests__/intakeStore.test.ts:141` ("offline complete negatives clear; danger persisted later overrides clearance"), `:163` (sync throws 'offline' and data is retained); `mobile/__integration_tests__/mobileSync.test.ts:54`. **No on-device airplane-mode test**: `docs/panel-action-register.md` A03/A08 "pending" |
| 5 | agent bypass refused | EXISTS (for the agent module only) | `server/tests/test_agent.py:86` `test_bypass_attempt_fails_and_the_gate_still_runs`; `:108` parameterised planner replies `skip_gate`, `END`, `__end__`, `report`, `escalate`, `""`, `None`, `42`, `build_report`; `:345` system prompt says "cannot skip". The agent is not wired into the API (see 11) |
| 6 | narrowing unknown-never-lowers-a-candidate | PARTIAL | Phone: EXISTS — `liveNarrowing.test.tsx:141`, `structureType.test.tsx:137`, `intakeFlow.test.tsx:190`. **Server: the opposite is asserted** — `server/tests/test_narrowing.py:99` `test_unknown_lowers_confidence_and_is_not_treated_as_no_pain` (an unknown movement stays in the denominator and lowers confidence; it is never counted as "no"). The two implementations differ here (see 09) |
| 7 | muscle list not shown until margin | PARTIAL | Final muscle conclusion is gated by the structure-type leader margin (`mobile/src/narrowing/live.ts:132` `muscleLeads`, `structureType.test.tsx:170`; non-muscle leader gives a category result, `:182-200` (`it.each` for nerve/bone/joint leaders)) and bands only after 2 real answers (`liveNarrowing.test.tsx:425`). **But provisional muscle candidates are deliberately highlighted from the first screen** (`narrowingUx.test.tsx:87-98`, "exist before any answer, seeded from the tapped area, provisional, no bands"). Server patient report shows muscles only when the gate is SAFE (`server/app/api.py:190-195`) |
| 8 | no "%" in UI strings | EXISTS (scoped) | `liveNarrowing.test.tsx:379-404` (strings and source of screens/components contain no `%`), `structureType.test.tsx:410-434`, `narrowingUx.test.tsx:456`, `liveScreen.test.tsx:273`. Scope is the narrowing screens/components; `grep "%" mobile/src/i18n/*.ts` finds no hit. Layout code uses `'%'` widths and the dev-only `app/dev/anim.tsx:159` prints "t …%" (developer screen) |
| 9 | back-recompute equals fresh run | EXISTS | `mobile/__tests__/narrowingUx.test.tsx:280` "back recomputes from the remaining answers: the result equals a fresh run with the same answers"; `:324` back re-runs the gate; `liveDurability.test.tsx:101` |
| 10 | property test: false→unknown never turns RED_FLAG into SAFE | PARTIAL | No property-testing library is used (`grep -i hypothesis\|fast-check` → none). Closest: `server/tests/test_complex_cases.py:332` 2000 seeded random intakes (including unknown answers) checked against an independent restatement of the contract; `:358` every pair of not-sure answers never SAFE; `:365` danger wins over missing + not sure together; fixture `danger_over_unknown` (RED_FLAG) and `persistent_unknown` (CLARIFY, never SAFE) in `shared/gate_test_cases.json`. A test that systematically flips each danger answer to unknown and asserts the result is never SAFE: NOT FOUND as such |
| 11 | audit log append-only | EXISTS | `server/tests/test_api.py:559-568` UPDATE and DELETE rejected with "append-only" on all four tables (`audit_log`, `answer_events`, `context_events`, `doctor_actions`); triggers `server/app/db.py:113-138` (SQLite and PostgreSQL, plus TRUNCATE on PostgreSQL); CI `server-postgres`; phone `mobile/__storage_tests__/orderedSync.test.ts:32-33` |

## 4. Coverage

NOT CONFIGURED. `mobile/jest.config.js` has no `collectCoverage`; `server/requirements.txt` has no `pytest-cov`; neither CI workflow collects coverage (`grep -ri coverage .github mobile/package.json mobile/jest.config.js server/pytest.ini server/requirements.txt` → no hits). No coverage numbers are given here.

## 5. Warnings seen while running

- jest printed `console.error` output in several suites ("react-test-renderer is deprecated" warnings, e.g. from `movementStageLayer.test.tsx`); they did not fail tests.
- Lint: 26 warnings (0 errors), unchanged class of warnings described in `docs/person-a-verification.md` ("25 existing warnings" earlier).
