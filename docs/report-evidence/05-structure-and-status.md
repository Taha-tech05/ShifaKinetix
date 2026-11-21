# 05 — Structure and status

Basis: branch `feature/B-server-screens` (HEAD b57b1e8, the most advanced branch; it contains `develop` at e2d9471). GitHub `feature/C-docs-auth` (306d99f) adds one 15-line change to `server/app/api.py` (a Bearer security scheme for /docs) that is not in this branch; `feature/A-device-testing` (c00e92f) is docs-only on top of develop. Everything below was read from files; commands: `git ls-files`, `wc -l`, and the LOC script described at the end. Status words: REAL, STUB, PARTIAL, MISSING, EXISTS.

## 1. Tree (tracked files only; `git ls-files` = 442 files)

```
.github/            CI (ci.yml), CD (cd.yml), CODEOWNERS, PR template
docs/               23 top-level .md (+3 .md inside model-audit) + design/ (1 HTML export) + model-audit/ (111 generated files) - see 16-docs-inventory.md
mobile/             Expo SDK 57 / React Native 0.86 / TypeScript app
  assets/models/pack/body-lite.bin + body-lite.json   decimated 3D body (CC BY-SA, see 12 and 13)
  scripts/          build-model-pack.mjs, build-region-map.mjs, export-gate.cjs, export-session-gate.cjs, audit scripts
  src/app/          expo-router screens (see 12)
  src/components/   UI kit, body3d/ (three.js viewer), movement/, narrowing/, questions/
  src/data/         movements_shoulder.json, arm_rig.json, arm_rig_left.json
  src/dev/          narrowingStub.ts, followUpQuestions.ts, followUpQuestionsStub.json  (placeholders)
  src/flow/         intake rules, live-question flow, gate inputs, SafeGuard
  src/gate/         TypeScript gate (evaluate.ts), session adapter, safety questionnaire, stub.ts (test-only)
  src/i18n/         en.ts, ur.ts, roman.ts, credit.ts, index.ts
  src/movement/     movement data access, pose/rig maths, animation step
  src/narrowing/    live narrowing config/scoring/structure-type layer
  src/regions/      region map, sub-region rule, tap selection
  src/reports/      doctor report type, validation, DoctorReportScreen
  src/server/       server connection, upload, verdict comparison
  src/storage/      SQLite store, API client
  src/store/        zustand stores (session, settings)
  __tests__/ __storage_tests__/ __integration_tests__/
server/             FastAPI + SQLAlchemy + LangGraph
  app/              api, db, store, gate, session_gate, narrowing, ranking, conditions, report, writeup, text_filter, agent, llm, audit, config, seed, main
  data/conditions_shoulder.json
  tests/            13 test files (2480 test items)
  demo.py, Dockerfile, requirements.txt, .env.example
shared/             JSON contracts used by phone and server (questions, gate rules, fixtures, narrowing specs)
scripts/            parity checks and review helpers (5 python files)
```

## 2. Main files, one-line purpose

### shared/
| File | Purpose |
|---|---|
| `shared/questions_shoulder.json` | 20 safety questions, contentVersion `shoulder-2` |
| `shared/gate_rules.json` | 19 clinical gate rules (contentVersion `shoulder-2`) |
| `shared/gate_test_cases.json` | 47 complete-output fixtures for gate parity |
| `shared/app_signal_test_cases.json` | 51 fixtures for live app signals (built by `scripts/build_app_signal_cases.py`) |
| `shared/clinical_sources.json` | 6 source records with limitations |
| `shared/narrowing_shoulder.json` | server narrowing spec: 6 movements, 4 muscles, 2 clusters, scoring constants |
| `shared/narrowing_bank_shoulder.json` | phone placeholder discriminator questions (7) |
| `shared/structure_type_bank_shoulder.json` | phone placeholder structure-type questions (11) and 4 categories (+ UNCLEAR) |
| `shared/narrowing_config.json` | phone live-narrowing constants (margins, caps, bands) |
| `shared/regions_shoulder.json` | 98 structures (86 muscle, 12 bone), 5 sub-regions, 2 regions, generated from the 3D pack names |
| `shared/app_config.json` | feature flag `ASSISTANT_ENABLED=false` |
| `shared/formats.md` | the four agreed data formats |

### server/app/
| File | Purpose |
|---|---|
| `api.py` | 9 HTTP endpoints, role checks, gate recomputed on every request |
| `db.py` | 7 tables, append-only triggers (SQLite and PostgreSQL), `create_all` + one in-code ALTER |
| `store.py` | all DB reads/writes, gate run + audit row, follow-up review logic, report facts |
| `gate.py` | Python gate (canonical rules) |
| `session_gate.py` | Python gate for live app signals + movement results (mirror of the mobile adapter) |
| `narrowing.py` | movement results to at most 3 muscles or a cluster |
| `ranking.py` | doctor-only differential ranking with danger boost |
| `conditions.py` + `data/conditions_shoulder.json` | validated condition table (8 conditions) |
| `report.py`, `writeup.py`, `text_filter.py` | patient report, doctor write-up (optional LLM), output filter |
| `agent.py`, `llm.py` | LangGraph supervisor agent, Groq wrapper |
| `audit.py` | in-memory audit log for the agent + row builder |
| `config.py`, `seed.py`, `main.py` | .env loader, demo users, entry point |

### mobile/src (selected)
| File | Purpose |
|---|---|
| `gate/evaluate.ts` | TypeScript gate (canonical) |
| `gate/sessionAdapter.ts`, `gate/sessionEvaluator.ts`, `flow/gateInputs.ts` | derive safety signals from live answers/movements; follow-up policy |
| `gate/safetySession.ts`, `gate/SafetyQuestionnaire.tsx` | safety session persisted in SQLite; questionnaire screen |
| `storage/intakeStore.ts` | SQLite schema, outbox, ordered sync, append-only history |
| `storage/apiClient.ts`, `server/*` | HTTP client, sign-in, upload, server-vs-phone verdict comparison |
| `screens/model3d/pick.ts`, `loadPack.ts` | ray picking and pack loader |
| `components/body3d/*` | three.js viewer (segmented body, camera rig, highlight plan) |
| `movement/*`, `data/movements_shoulder.json`, `data/arm_rig*.json` | movement frames, rig and pose maths |
| `narrowing/*`, `dev/narrowingStub.ts` | live narrowing (placeholder-labelled), structure-type layer |
| `regions/*` | region map, sub-region rule, selection |
| `reports/*`, `app/server/doctor/*` | doctor report types/validation and screens |
| `i18n/*` | translations |
| `store/session.ts` | live session state, answer history |

## 3. REAL / STUB for the named files

| File | Status | What it is | What replaces it | Owner |
|---|---|---|---|---|
| `mobile/src/gate/stub.ts` | STUB (test-only) | `evaluateStub` with rule ids `STUB_FLAGGED` / `STUB_UNKNOWN`; header says "Person A replaces this with the real evaluator". No non-test source imports it (grep of `mobile/src`); `liveNarrowing.test.tsx:3` and `liveScreen.test.tsx:3` use it in mocks | `mobile/src/gate/evaluate.ts` (REAL, in use) | Person A (Zaid) |
| `mobile/src/dev/narrowingStub.ts` | STUB by its own label ("PLACEHOLDER, Person C replaces") but **in production use**: imported by `flow/intake.ts:7`, `narrowing/live.ts:11`, `components/movement/MovementStage.tsx:24`. It holds working scoring code with placeholder expectations | intended: Person C's narrowing. A Python version exists (`server/app/narrowing.py`) but the phone does not call it | Person C (Saud) per the label; the code was written on Person B's branches |
| `mobile/src/dev/followUpQuestions.ts` + `followUpQuestionsStub.json` | STUB ("PLACEHOLDER, Person C replaces"): 3 questions (lifting, night, depth). The depth answer is still read by `store/session.ts:6` | `shared/narrowing_bank_shoulder.json` (7 questions) is the live bank, but is itself labelled placeholder | Person C |
| `shared/narrowing_bank_shoulder.json`, `shared/structure_type_bank_shoulder.json` | STUB content ("PLACEHOLDER, Person C replaces") with working code | clinician-reviewed banks | Person C + clinician |
| `mobile/src/app/report/assistant.tsx`, `report/doctor.tsx`, `(tabs)/exercises.tsx`, `(tabs)/my-care.tsx`, `book.tsx`, `help.tsx` | STUB (render `FullProjectPlaceholder`) | full-project features | NOT STATED |
| Camera measurement link (`app/report/movement.tsx:282`) | STUB: shows "Camera measurement is part of the full project" (`i18n/en.ts:206`) | measurement code | NOT STATED |

## 4. Status per module

| Module | Status | Evidence | Notes |
|---|---|---|---|
| tap-to-region | REAL | `mobile/src/screens/model3d/pick.ts` (103 lines), `regions/select.ts`; tests `__tests__/pick.test.ts` (includes the real pack), `selection.test.ts` | layers: muscle or bone. Emulator screenshots only; real-phone check UNVERIFIED |
| region / sub-region map | REAL (data generated, review pending) | `shared/regions_shoulder.json` (98 structures), `regions/subregion.ts`, `regions/regionMap.ts`; `docs/region-map-report.md` (98 with a rule, 2 unmapped) | joint centres and the 22 cm radius are "TO CONFIRM" (`docs/viewer-selection.md`) |
| red-flag questions | REAL (draft, English only) | `shared/questions_shoulder.json` (20), `gate/SafetyQuestionnaire.tsx` | not clinician-reviewed (`docs/review-log.md`: reviews "Pending") |
| gate evaluator (TypeScript) | REAL | `mobile/src/gate/evaluate.ts:49-103` | runs offline on the phone |
| gate evaluator (Python) | REAL | `server/app/gate.py:81-153`, `session_gate.py` | parity passes on 47 + 51 cases (see 07) |
| narrowing, Mode A / Mode B | PARTIAL | "Mode A" / "Mode B" are **not defined anywhere** in code or docs (`git grep -i "mode a"` finds nothing relevant) so the mapping is UNVERIFIED. The code has two intake modes, `exact` and `region` (`regions/regionMap.ts:36`), and two narrowing implementations: phone (placeholder-labelled, working scoring code) and server (`narrowing.py`, 4 muscles) | see 09 |
| structure-type layer | PARTIAL | `narrowing/structureType.ts`, `structureBank.ts`, `shared/structure_type_bank_shoulder.json` (11 questions, 4 categories + UNCLEAR); tests `structureType.test.tsx` (31) | phone only; all weights are placeholders |
| movements and animation | REAL | 6 movements, rig data, `components/body3d/SegmentedBody.tsx`; tests `animationRig`, `movements`, `handBehindBack`, `viewerCamera` | angles are "test values, replace with researched data" (`movements_shoulder.json` `valuesLabel`) |
| camera measurement | MISSING (UI stub only) | `movement/result.ts:20` and `buildMovementResult` always set `measuredAngle: null`; no camera or pose dependency in `mobile/package.json` | `docs/intake-flow.md:50` lists it as full project |
| condition table | REAL (draft) | `server/data/conditions_shoulder.json` (8 conditions), validator `server/app/conditions.py`; 3 conditions have "TO VERIFY" in their source | doctor-only |
| ranking | REAL | `server/app/ranking.py`; tests `test_ranking.py`, `test_complex_cases.py` (81-combination sweeps) | deterministic; the LLM cannot reorder |
| doctor report | REAL | server `api.py:197-255`; phone `reports/*`, `app/server/doctor/*`; tests `serverDoctor.test.tsx`, `test_api.py` | |
| supervisor agent | PARTIAL | `server/app/agent.py` is a real LangGraph graph with the gate forced in code; tests `test_agent.py` (30 items). **Not imported by `api.py` or the phone**; only `demo.py` and tests use it | its audit is `InMemoryAuditLog`, or `store.DbAuditLog` which the API does not use |
| follow-up agent | MISSING | no code and no design doc. (The deterministic "focused follow-up" questions in the gate adapter EXIST but are not an agent) | |
| backend API | REAL | `server/app/api.py`, 9 endpoints (see 10) | PostgreSQL run only in CI (Docker not available on this machine) |
| audit log | REAL | `db.py:90-100` `audit_log`, triggers `db.py:113-138`; `test_api.py:559-568` | append-only on SQLite and PostgreSQL (CI job `server-postgres` green) |
| SQLite layer | REAL | phone `storage/intakeStore.ts:31-60` (7 tables, 2 triggers); server default `db.py:32` | |
| offline queue | REAL (device test pending) | `intake_outbox`, ordered sync, `__storage_tests__/orderedSync.test.ts`; `docs/panel-action-register.md` A03/A08: device airplane test pending | |
| i18n (en/ur/roman) | PARTIAL | 258 keys each, 0 missing; ur/roman machine-written, "NEEDS NATIVE SPEAKER REVIEW" (`i18n/ur.ts:4`); safety-question wording and several screens are English-only | see 12 |

## 5. Lines of code per module

Method: `cloc` is not installed (`which cloc`: not found), so a small Python script (kept outside the repo) counted lines in tracked `.ts .tsx .py .js .cjs .mjs` files (non-blank, minus lines starting with `//`, `#`, `/*`, `*`, `"""`), plus `.json` and `.md` line totals. Excluded: `package-lock.json`, `docs/model-audit/**`, `docs/design/**`, `mobile/assets/**`. First matching rule wins (for example `mobile/src/server/*` counts under "phone sync", not "app shell"). The grouping of files into modules is mine.

| Module (grouping is mine; see rule above) | code files | code lines (non-blank, non-comment) | comment lines | JSON files / lines | md files / lines |
|---|---|---|---|---|---|
| tap-to-region (picking, body selection) | 9 | 763 | 70 | 0 / 0 | 0 / 0 |
| region / sub-region map | 5 | 309 | 61 | 1 / 2098 | 0 / 0 |
| red-flag questions (data + screens) | 14 | 672 | 16 | 1 / 319 | 0 / 0 |
| gate rules data | 0 | 0 | 0 | 2 / 311 | 0 / 0 |
| gate evaluator (TypeScript) | 8 | 499 | 47 | 0 / 0 | 0 / 0 |
| gate evaluator (Python) | 2 | 321 | 27 | 0 / 0 | 0 / 0 |
| narrowing - mobile (on-phone, placeholder) | 12 | 702 | 232 | 4 / 520 | 0 / 0 |
| narrowing - server | 1 | 116 | 8 | 1 / 204 | 0 / 0 |
| movements and animation (3D viewer, rig, movement data) | 39 | 3729 | 486 | 3 / 3916 | 0 / 0 |
| condition table | 1 | 87 | 4 | 1 / 124 | 0 / 0 |
| ranking | 1 | 107 | 8 | 0 / 0 | 0 / 0 |
| doctor report (server + phone) | 10 | 440 | 29 | 0 / 0 | 0 / 0 |
| supervisor agent + LLM wrapper | 3 | 443 | 19 | 0 / 0 | 0 / 0 |
| backend API (+ db, store, audit, config, seed) | 7 | 636 | 63 | 0 / 0 | 0 / 0 |
| phone: SQLite layer + offline queue + sync | 11 | 735 | 45 | 0 / 0 | 0 / 0 |
| i18n (en/ur/roman) | 5 | 1014 | 10 | 0 / 0 | 0 / 0 |
| app shell: screens, components, theme, store | 65 | 2993 | 166 | 0 / 0 | 0 / 0 |
| tests - mobile | 43 | 5435 | 111 | 0 / 0 | 0 / 0 |
| tests - server | 14 | 1874 | 60 | 0 / 0 | 0 / 0 |
| scripts + CI | 5 | 396 | 19 | 0 / 0 | 1 / 8 |
| shared fixtures (test cases) | 0 | 0 | 0 | 2 / 11830 | 0 / 0 |
| shared docs/format/config | 0 | 0 | 0 | 1 / 5 | 1 / 40 |
| **Total** | 255 | 21271 | 1481 | 16 / 19327 | 2 / 48 |

JSON line counts include large generated data (`shared/regions_shoulder.json` 2098 lines, `mobile/src/data/arm_rig*.json` 3250 lines) and the two test-fixture files (11830 lines). Test code is 7309 code lines (mobile 5435 + server 1874) of 21271 total; non-test code is 13962.
