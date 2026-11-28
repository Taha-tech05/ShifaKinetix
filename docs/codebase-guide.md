# ShifaKinetix codebase guide

A map of the main files, so you can resume coding. Secondary files (tests, one-off docs, small UI widgets, build output) are only mentioned where they help. Read `CLAUDE.md` first for the hard safety rules; this file explains *where things are*.

> Demo only, not for real patients. All clinical content is "draft, awaiting clinician review".

---

## 1. The big picture

```
Patient phone (Expo / React Native, SQLite)            Server (FastAPI, SQLite or PostgreSQL)
  pick body -> tap region -> confirm                      /sync/answers, /sync/context  (store events)
  -> fixed red-flag questions                             gate recomputed from stored answers (never trusts client)
  -> GATE (shared JSON rules, TS evaluator)  --upload-->  GATE (same rules, Python evaluator)
  -> only if SAFE: movements + narrowing                  only if SAFE: narrowing -> ranking -> LLM write-up
  -> result ("muscles that may be involved")              patient report (no ranking)  /  doctor report (ranked)
```

Key idea: **one set of rules in `shared/`, two evaluators (TypeScript on phone, Python on server) that must give identical output.** `scripts/check_gate_parity.py` enforces that. The gate decides RED_FLAG/SAFE; no LLM is ever involved in that.

Fixed flow order (never reorder): region select -> confirm -> red-flag questions -> gate -> (SAFE only) narrowing and movements -> optional AI chat (disabled: `ASSISTANT_ENABLED=false`).

---

## 2. Top-level layout

| Path | What it is |
|---|---|
| `CLAUDE.md` | Rules for Claude/devs: safety rules, frozen files, commands. |
| `README.md` | Project intro, team, branch rules, 3D model credit. |
| `shared/` | Data both sides read: gate rules, questions, narrowing data, formats, test cases. |
| `mobile/` | Expo app (all frontend). |
| `server/` | FastAPI backend. |
| `scripts/` | Cross-checks (gate parity etc.) and fixture builders. |
| `docs/` | Contracts and design notes. Start with `gate-contract.md`, `safety-integration.md`, `server-api.md`. |
| `female-model-test/` | Pipeline for generating the female 3D body variant. |
| `.github/workflows/` | `ci.yml` (jobs: mobile, offline-storage, server, gate-parity), `cd.yml`. |

---

## 3. `shared/` (the contract between phone and server)

| File | Purpose |
|---|---|
| `formats.md` | The four agreed data shapes: Answer, Gate output, Movement result, Narrowing output. **Frozen.** |
| `gate_rules.json` | The Severity Gate rules (v2 weighted triage: hard-stop rules with a `level`, weighted rules with `points`, thresholds for SOON/URGENT). Every rule has a source + draft label. **Frozen; needs A + C approval.** |
| `questions_shoulder.json` | The fixed red-flag question bank (tiers: hardStop / gateway / weighted / context, `askWhen` links). **Frozen** (versioned together with the rules). |
| `gate_test_cases.json`, `app_signal_test_cases.json` | Fixtures both evaluators must pass. **Generated**: edit `scripts/build_gate_cases.py` / `build_app_signal_cases.py`, not the JSON. |
| `narrowing_shoulder.json` | Server narrowing spec: movements, muscles, clusters, scoring thresholds. |
| `narrowing_bank_shoulder.json` | Mobile discriminator questions (placeholder content). |
| `narrowing_config.json` | Live-narrowing constants (min answers, lead margin, bands). |
| `structure_type_bank_shoulder.json` | Questions deciding muscle/tendon vs joint vs bone vs nerve. |
| `regions_shoulder.json` | Region -> sub-region -> structure map. **Generated** by `mobile/scripts/build-region-map.mjs`. |
| `clinical_sources.json` | The sources cited by rules and questions. |
| `app_config.json` | Feature flags (`ASSISTANT_ENABLED`). |

---

## 4. Backend: `server/`

Run: `uvicorn app.main:app --reload` from `server/`. Test: `pytest -q`. Lint: `ruff check .`. Env in `server/.env` (template `.env.example`: `GROQ_API_KEY`, `DATABASE_URL`, `SHIFA_DEV_LOGIN`). Without a `DATABASE_URL` it uses a local SQLite file; without a Groq key everything falls back to code/templates.

### `server/app/` main files

| File | What it does |
|---|---|
| `main.py` | Entry point: loads env, calls `create_app()`. |
| `api.py` | **The HTTP API.** Endpoints: `GET /health`, `POST /auth/dev-login`, `GET /auth/me`, `POST /sync/answers`, `POST /sync/context`, `GET /intakes/{id}/gate`, `/report` (patient), `/doctor-report` (doctors only), `/audit`. Enforces: bearer token on everything, patients only see their own intakes, gate recomputed server-side before anything else, narrowing/ranking only on SAFE, differential only to doctors. Full contract: `docs/server-api.md`. |
| `gate.py` | **Python Severity Gate** (mirror of `mobile/src/gate/evaluate.ts`). Loads `shared/gate_rules.json` + questions; `evaluate(answers)`, `is_valid_answer`, `implied_answers`. Deterministic, no LLM. **Frozen.** |
| `session_gate.py` | Gate for live app answers: maps raw app answers/movements to canonical answers, asks follow-ups only on real contradictions. Mirror of mobile `sessionAdapter.ts`. **Frozen.** |
| `audit.py` | Builds append-only audit rows for every gate run (incl. SAFE). In-memory version used by the agent/tests; the DB version is in `db.py` + `store.py`. **Frozen.** |
| `db.py` | SQLAlchemy schema (users, sessions, intakes, answer_events, context_events, audit_log, doctor_actions...). DB triggers reject UPDATE/DELETE on the append-only tables. |
| `store.py` | All DB operations: users/sessions/tokens (hashed), storing sync events idempotently, recomputing the gate from stored answers, reading movements, reviewed follow-ups. Each API request = one transaction. |
| `narrowing.py` | Movement results -> 1-3 "muscles that may be involved" (or one cluster). Deterministic; "unknown" never counts as "no". Reads `shared/narrowing_shoulder.json`. |
| `conditions.py` | Loads/validates `server/data/conditions_shoulder.json` at start-up (a broken table stops the server). Doctor-only content. |
| `ranking.py` | **Ranked differential** (doctor-only): scores conditions from answers + movements + tapped region; dangerous conditions get a boost when their key feature is present *or unknown*. Code ranks; the LLM never reorders. |
| `writeup.py` | LLM (or template) writes one explanation per ranked condition for the doctor. Invented conditions are discarded, missing ones get a template sentence, order is fixed by code. |
| `report.py` | Builds the two reports: patient report (no ranking, no scores, passes through the text filter) and doctor report (ranking + write-up). Holds banner/guidance strings. |
| `text_filter.py` | Blocks drug names, doses, definite diagnoses and "injured/torn" wording in any patient-facing text; replaces with a fixed fallback. Covers English, Urdu script and Roman Urdu (word lists in `shared/blocked_wording_ur.json`, a draft for the doctor and a native speaker to extend). Text is folded first, so zero-width characters, diacritics, tatweel, Arabic letter variants and Arabic-Indic digits cannot hide a blocked word. Not covered: look-alike letters from other scripts, and languages other than these three. |
| `llm.py` | Thin Groq wrapper (`chat()`); only used to pick the next agent tool and to write up a ranking. `python -m app.llm` checks your key. |
| `chat.py`, `chat_api.py`, `threads.py`, `phrase_detector.py` | Patient chat, doctor thread (SOAP draft, edit, approve) and the red-flag phrase detector. See `docs/server-api.md`. |
| `agent.py` | LangGraph supervisor agent. The gate is a graph node that runs at the start of every turn and after every tool, so the planner cannot skip it. Wired into the HTTP API through `chat.py` (patient chat); also used by `demo.py` and tests. |
| `config.py` | Reads `server/.env` into the environment. |
| `seed.py` | `python -m app.seed` creates demo patient/doctor users and prints tokens. |
| `seed_cases.py` | `python -m app.seed_cases` creates three fake demo cases (danger / safe / unsure) for the doctor screens. |

Other backend files: `server/data/conditions_shoulder.json` (condition features, with sources), `server/demo.py` (terminal walk-through), `server/Dockerfile`, `server/requirements.txt`, `server/tests/` (pytest; `test_rules_have_sources.py` enforces the source + draft label on every rule/question/feature).

### Backend request flow (a SAFE patient)
1. Phone posts each answer to `/sync/answers` and context (region, movements) to `/sync/context`; each is stored with an audit row in the same transaction.
2. `GET /intakes/{id}/gate` -> `store` recomputes the gate via `session_gate.py` -> `gate.py`.
3. `GET /intakes/{id}/report` -> only if SAFE: `narrowing.py` -> `report.build_patient_report` (filtered).
4. `GET /intakes/{id}/doctor-report` (doctor token) -> `ranking.py` -> `writeup.py` -> doctor report.

---

## 5. Frontend: `mobile/`

Run (from `mobile/`): `npm ci`, `npm start`. Test `npm test`, storage tests `npm run test:storage`, typecheck `npx tsc --noEmit`, lint `npm run lint`. Expo ~57: check versioned Expo docs before touching Expo/EAS APIs (`mobile/AGENTS.md`). Demo APK: `docs/demo-apk.md`, `eas.json` (profile `preview`).

All code is in `mobile/src/`. Screens use **Expo Router** (file = route).

### 5.1 Routes: `src/app/`

| File | Role |
|---|---|
| `_layout.tsx` | App root: theme provider, safe area, gesture handler, demo banner. |
| `index.tsx` | Entry gate: language -> login -> consent -> `/home`. |
| `language.tsx`, `login.tsx`, `consent.tsx` | Onboarding. |
| `(tabs)/` | Bottom tabs: `home.tsx` (main screen, "Report a symptom", SOS), `exercises.tsx`, `my-care.tsx`, `profile.tsx` (theme/language). |
| `report/` | **The symptom flow** (the core). Its `_layout.tsx` mounts one persistent 3D body + glass chat sheet for all "scene" routes. |
| `server/` | Connect to server, sync status, patient report, and `server/doctor/` (case list, doctor report, audit trail). |
| `dev/anim.tsx`, `dev/seed.tsx` | Dev-only (`EXPO_PUBLIC_DEV_ANIM=1`). |
| `about.tsx`, `help.tsx`, `book.tsx`, `result.tsx`, `questions.tsx` | Secondary/stub screens. |

**`report/` in flow order:** `sex.tsx` (choose male/female body) -> `intro.tsx` ("tap where it hurts") -> `fork.tsx` (exact spot vs region vs unsure) -> `body.tsx` (tap the 3D body) -> `confirm.tsx` -> `basics.tsx` (onset, pain score...) -> `danger.tsx` (fixed red-flag questions) -> verdict routes: `urgent.tsx` (RED_FLAG), `reask.tsx` / `unclear.tsx` (CLARIFY), `safe.tsx` (SAFE) -> `movement.tsx` (live screen: movements + follow-up questions, narrowing updated after every answer) -> `result.tsx` (muscles that may be involved) -> `choice.tsx`, `doctor.tsx`, `assistant.tsx` (stubs). `feel.tsx` and `followup.tsx` are legacy redirects kept for old links.

### 5.2 Safety gate on the phone: `src/gate/` (owner A)

| File | Role |
|---|---|
| `evaluate.ts` | **TypeScript gate**, mirror of `server/app/gate.py`. Exports `evaluate`, `questions`, types `Answer`/`GateOutput`. **Frozen.** |
| `safetyFlow.ts` | Pure function: what the safety check does next (prefill / ask / route to urgent, unclear, safe). |
| `safetySession.ts` | Opens/persists the safety session, checkpoints answers and the gate to local storage before moving on. |
| `sessionAdapter.ts`, `sessionEvaluator.ts` | Convert raw app answers + movement results into gate input (mirror of server `session_gate.py`). |
| `SafetyQuestionnaire.tsx` | The red-flag question UI (one per chat bubble, no Skip). |
| `SafetyStopNotice.tsx` | Stop screen content after RED_FLAG/CLARIFY. |
| `AssessmentSync.tsx` | Old manual upload form. Not used by any screen (the upload is automatic: `server/autoUpload.tsx`). |
| `questionHelp.ts`, `stub.ts` | UI help text; old stub gate (superseded by `evaluate.ts`). |

### 5.3 Flow logic: `src/flow/`

| File | Role |
|---|---|
| `intake.ts` | Rules of the whole intake: routing after each verdict, who may see movements/results. Pure, tested. |
| `live.ts` | The live loop: after **every** answer -> store -> re-run gate -> only if SAFE re-run narrowing -> append to trail. "Durable" variants await the safety checkpoint. |
| `gateInputs.ts` | Derives gate answers from other data (e.g. onset from basics, "unable to move" from movement results). |
| `dangerQuestions.ts` | Adapts the question bank for the UI. |
| `SafeGuard.tsx` | Wraps SAFE-only screens; redirects if the verdict isn't SAFE. |
| `liveLayout.ts` | Sizing constants for the question screen. |

### 5.4 State and storage

| File | Role |
|---|---|
| `store/session.ts` | **Zustand store of the whole intake** (region, mode, answers, ordered history with `supersededAt`, movement results, gate verdict, narrowing trail). `runGate()` lives here. |
| `store/settings.ts` | Language, signed-in, consent flags; `useT()` translation hook. |
| `store/chrome.ts` | Per-screen chrome (e.g. hides demo banner on the compact question screen). |
| `storage/intakeStore.ts` | **Offline SQLite**: ordered, idempotent event queue (answers + context) waiting for sync. |
| `storage/nativeStore.ts` | Opens the real expo-sqlite store. |
| `storage/apiClient.ts` | Typed HTTP client for the server; validates URL rules and rejects patient reports containing forbidden fields. |
| `storage/syncContext.ts` | Builds the raw evidence sent to the server. |
| `server/*` | Connection (`connection.ts`, `defaults.ts`), `uploadAssessment.ts`, `autoUpload.tsx` (auto-upload at flow end), `verdict.ts` (takes the *more cautious* of phone/server verdicts), `doctorAccess.tsx` (doctor role comes from the server, not the app), `cases.ts` (case list), `ServerScreen.tsx`. |

### 5.5 Narrowing, regions, movements, reports

| Folder / file | Role |
|---|---|
| `narrowing/scoring.ts`, `live.ts`, `config.ts`, `bank.ts` | On-phone narrowing: "unknown" adds nothing and never lowers a score; no list shown until enough non-unknown answers; early stop rule. Uses the shared JSON. |
| `narrowing/structureType.ts`, `structureBank.ts`, `safetyFacts.ts`, `approxArea.ts` | Muscle vs joint vs bone vs nerve scoring, reusing safety answers; where to highlight for structures with no mesh. |
| `dev/narrowingStub.ts`, `dev/followUpQuestions.ts` | `narrow()` entry point + follow-up questions, marked "PLACEHOLDER, Person C replaces". Real data comes from `shared/`. |
| `regions/registry.ts` | The 13 regions: `sided`, one `enabled` flag (shoulder only, pinned by a test), `reviewStatus` ('draft' shows "draft, awaiting clinician review"). Fail closed for unknown ids. |
| `regions/maps.ts`, `regionMap.ts`, `data/regions_<r>.json` | Region -> sub-region -> structure maps for all 13 regions (shoulder: `shared/regions_shoulder.json`; the other 12 built by `mobile/scripts/build-region-maps.mjs` from `scripts/region-defs.mjs`). Keyed on structure, never on layer. See `docs/region-maps-report.md`. |
| `regions/geometry.ts`, `data/geometry.json`, `subregion.ts` | Joint anchor per sex, radius and boxes: a tapped point -> region, side (none for midline regions) and sub-region. The shoulder keeps its older constants. |
| `regions/labels.ts`, `shoulder.ts`, `select.ts` | Generic region/sub-region labels and `sideOfRegion` (`labels.ts`); the shoulder-only versions (`shoulder.ts`); which parts are visible/picked (`select.ts`). |
| `movement/movements.ts` + `data/movements_shoulder.json` | The six guided shoulder movements (angle values are test values, not research). |
| `movement/rig.ts`, `pose.ts`, `animationStep.ts`, `split.ts` + `data/arm_rig*.json` | Rigid-segment arm rig and animation maths (pure, testable). |
| `movement/result.ts` | Builds the Movement result format; "Not sure"/"Skip" = `state: unknown`. |
| `reports/doctorReport.ts`, `DoctorReportScreen.tsx`, `validation.ts` | Doctor report client; allow-list validation of server responses. |
| `questions/types.ts`, `answer.ts` | Shared Question type and Answer builders. |

### 5.6 3D body: `src/components/body3d/`, `src/screens/model3d/` (owner B)

| File | Role |
|---|---|
| `body3d/Body3D.tsx` | The pickable 3D body (react-three-fiber); reports taps, shows highlights. |
| `body3d/SegmentedBody.tsx` | The animated body for movements (shares pack buffers; new index lists per moving segment). |
| `body3d/ResultBody.tsx` | Read-only body on the result screen. |
| `body3d/pack.ts`, `usePack.ts` | Selects male/female pack; loads it once and shares it. |
| `body3d/viewerSetup.ts`, `cameraRig.ts`, `framing.ts`, `useViewerGestures.ts`, `focusPlan.ts`, `highlightPlan.ts` | Lights/material, camera maths, keeping body above the sheet, gestures, auto-focus and highlight/ghosting plans. |
| `screens/model3d/loadPack.ts`, `pick.ts` | Chunked pack loading (avoids Android OOM); triangle-range picking. |
| `components/movement/MovementStage.tsx`, `MovementPlayer.tsx` | Movement view (rigged body with highlights) and simple fallback mannequin. |
| `components/narrowing/*` | Candidate strip, match bar (no numbers), leader labels. |
| `assets/models/pack/` | `body-lite.*` (male), `body-lite-female.*`, full packs. Built by `mobile/scripts/build-model-pack.mjs`. |

### 5.7 UI shell, theme, i18n

| Folder | Role |
|---|---|
| `ui/` | Glass design system: `theme.ts` (**all colours live here**), `ThemeProvider.tsx`, `GlassSheet.tsx`, `SceneHost.tsx` + `scene.ts` + `SceneSheetContent.tsx` (shared body + sheet for scene routes), `chat.tsx`/`ChatHistory.tsx` (append-only chat history), GlassCard/Chip/etc. |
| `components/` | Older shared widgets (Button, Card, AppText, Banner, SosButton, questions/*: YesNoNotSure, Scale0to10, Duration...), `BodyViewer`/`BodyPicker`/`BodyFigure`. |
| `theme/` | `colors.ts`, spacing, radius, shadows, typography tokens. |
| `i18n/` | `en.ts`, `ur.ts` (RTL), `roman.ts` (Roman Urdu), `index.ts` (`t()`), `credit.ts` (legal 3D model credit; do not reword). |
| `config.ts` | Reads `shared/app_config.json` flags. |

Rules: no hard-coded colours, Red only for red-flag/SOS, 44pt targets, accessibility labels, 3D body hidden during red-flag questions.

### 5.8 Mobile scripts (`mobile/scripts/`)
`build-model-pack.mjs` (GLB -> pack), `build-arm-rig.mjs` (rig JSON from mesh), `build-region-map.mjs` (writes `shared/regions_shoulder.json`), `export-gate.cjs` / `export-session-gate.cjs` (run the TS evaluators for the parity scripts), `audit/*` (model audit pipeline -> `docs/model-audit/`).

---

## 6. Root `scripts/` (cross-checks)

| Script | Checks |
|---|---|
| `check_gate_parity.py` | TS and Python gate give identical output on `gate_test_cases.json`. **Must pass before merging any gate change.** |
| `check_app_signal_parity.py` | Same for the live-app follow-up logic (`app_signal_test_cases.json`). |
| `check_mobile_sync.py` | Real mobile SQLite upload against a loopback demo server. |
| `build_gate_cases.py`, `build_app_signal_cases.py` | Generate the shared fixtures (hand-stated expected results). |
| `build_triage_scenarios.py` | Regenerates `docs/triage-scenarios.md` from the Python gate. |
| `review_pr8_boundaries.py` | Regression tests for input validation/migration. |

---

## 7. Where do I work if I want to...

| Task | Go to |
|---|---|
| Change a red-flag question or rule | `shared/gate_rules.json` + `questions_shoulder.json` via `scripts/build_*`, mirror in both evaluators, run parity. Needs A + C. |
| Add a muscle/condition | `shared/narrowing_shoulder.json`, `server/data/conditions_shoulder.json` (with sources). Ask for medical facts; never invent them. |
| Change what the patient sees after the gate | `mobile/src/app/report/*.tsx`, `ui/`, `i18n/*` (all three languages). |
| Fix the 3D body / animation | `components/body3d/`, `movement/`, `components/movement/`. |
| Change upload/sync | `storage/`, `server/` (mobile), `server/app/api.py` + `store.py`. |
| Add a server endpoint | `server/app/api.py` (keep auth + gate-first rules), document in `docs/server-api.md`. |
| Change doctor report | `server/app/ranking.py`, `writeup.py`, `report.py`; client `reports/`. |
| Wire the LLM agent into the API | Done for patient chat (`chat.py`, `chat_api.py`). Not yet used by the sync endpoints. |

## 8. Before you finish any task
Run the relevant tests (mobile `npm test`, server `pytest -q`, `ruff check .`, the parity scripts if you touched a gate) and show `git diff --stat`. Docs worth reading next: `docs/gate-contract.md`, `docs/safety-integration.md`, `docs/server-api.md`, `docs/intake-flow.md`, `docs/team-workflow.md`.

## 9. Open questions / caveats
- pgvector is optional: `RAG_BACKEND=pgvector` stores the reference chunks in PostgreSQL (`app/rag/pgvector_store.py`, `docs/rag-pgvector.md`); it needs the extension and the optional `requirements-rag.txt`, so it is not in `requirements.txt`. Default DB is SQLite, PostgreSQL via `DATABASE_URL`; the default retrieval is the keyword index.
- `dev/narrowingStub.ts` is named a stub but is the live narrowing on the phone; the server's `narrowing.py` is separate (shared data, separate implementations).
- `docs/team-workflow.md` says PRs go to `develop`; git shows `main`. Confirm which.
- CI runs mobile jobs on Node 20/22 and the server on Python 3.11.
