# CLAUDE.md

## 1. Project
- Musculoskeletal (MSK) triage app, covering all muscles gradually (shoulder is the current region). Mobile: Expo/React Native + SQLite on the phone. Server: FastAPI + PostgreSQL/pgvector (TODO: confirm pgvector; not in `server/requirements.txt`, local default is SQLite).
- University FYP demo. NOT for real patients. Not a medical device.
- Team of three: Person A (safety, questions, offline, tests), Person B (3D, animation, camera, mobile shell), Person C (reasoning, agent, backend).

## 2. Where things live
| Folder | Purpose | Owner |
|---|---|---|
| `shared/gate_rules.json`, `questions_shoulder.json` | Gate rules + fixed red-flag questions (versioned pair) | A + C — **FROZEN core** |
| `shared/gate_test_cases.json`, `app_signal_test_cases.json` | Shared test cases | A + C — **FROZEN core** |
| `shared/formats.md` | The four agreed data formats | A + B + C — **FROZEN core** |
| `shared/` other JSON (regions, narrowing, structure bank, sources, app_config) | Region/narrowing data and sources | A (TODO: confirm) |
| `mobile/src/gate/evaluate.ts` | TS gate evaluator | A — **FROZEN core** |
| `server/app/gate.py`, `session_gate.py` | Python gate evaluator | C — **FROZEN core** |
| `server/app/audit.py` (+ audit triggers in `db.py`) | Append-only audit log | C — **FROZEN core** |
| `mobile/src/gate/`, `flow/`, `questions/`, `storage/` | Safety flow, intake, offline SQLite | A |
| `mobile/src/regions/` (registry, geometry, maps, labels, `data/`) | Region registry, region maps and geometry, region labels, pick logic | B (Taha) owns the code, geometry and maps; A (Zaid) reviews the content (sub-region ids, zone ids). Enabling a region also needs Saud's gate wiring: see `docs/review/region-wiring-change-request.md` |
| `mobile/src/narrowing/`, `reports/` | Narrowing, doctor report | A (TODO: confirm) |
| `mobile/src/components/body3d/`, `movement/`, `data/`, `assets/models/` | 3D body, movement/rig | B |
| `mobile/src/app/`, `ui/`, `theme/`, `components/`, `i18n/`, `store/` | Expo Router shell, UI, theme, Urdu | B |
| `mobile/src/server/` | Upload/connection to API | B + C (TODO: confirm) |
| `server/app/` (`agent.py`, `ranking.py`, `writeup.py`, `text_filter.py`, `llm.py`, `api.py`) | Reasoning, agent, ranking, patient-text filter, API | C |
| `server/data/conditions_shoulder.json` | Condition features | C |
| `server/tests/`, `mobile/__tests__/`, `__storage_tests__/`, `__integration_tests__/` | Tests | A (server tests: C) |
| `scripts/` | Gate/app-signal parity, mobile-sync check, case builders | A + C |
| `female-model-test/`, `mobile/scripts/` | Model generation/audit pipeline | B |
| `docs/` | Contracts, reviews, workflow | all; `docs/gate-contract.md` is core |
| `.github/workflows/` | CI (`ci.yml`), CD (`cd.yml`) | TODO: confirm |

## 3. Medical and safety rules (hard rules)
- Only the deterministic gate (shared JSON rules, TS + Python evaluators) decides RED_FLAG vs SAFE. An LLM never makes, changes or skips a safety decision.
- Fixed order: region select -> confirm -> red-flag questions -> gate -> only if SAFE: narrowing and movements -> optional AI chat. Never reorder.
- Red-flag questions are fixed, never LLM-worded, never skippable, no Skip button.
- "Not sure" is stored as state `unknown`, never as false. Unknown on a key danger question is never treated as safe: one clarifying follow-up, then escalate.
- When in doubt, escalate. A missed danger sign is the worst error.
- The gate runs after every answer and every AI chat message, works fully offline, and every firing goes to the append-only audit log.
- On a red flag: show only "Please see a doctor now" + Connect to a doctor + Rescue 1122. No exercises, diet or AI suggestions.
- The ranked differential is doctor-only. Patients never see ranked or scored conditions or muscles, confidence numbers, or the words "injured/torn/diagnosed". Use "muscles that may be involved".
- Code ranks; the LLM only writes up the ranked list and may never reorder, add or remove. Patient-facing LLM text goes through the filter that blocks drug names, doses and definite diagnoses (`server/app/text_filter.py`).
- Movement steps always show "Move only as far as comfortable. Stop if pain is sharp or severe." Camera angle unclear -> "unknown" + "step back".
- AI content is always labelled "AI-generated, not a diagnosis".

## 4. Content rules
- Every question, rule and condition feature carries its source and the label "draft, awaiting clinician review" (enforced by `server/tests/test_rules_have_sources.py`).
- Never write "doctor-validated" or "clinician approved" unless a named clinician actually reviewed it.
- Never invent medical facts, thresholds, drugs or doses: add a `TODO` and ask the user.
- DDXPlus is evaluation only. No scraping Physiopedia. No real patient data. Keep the "Demo only" banner.

## 5. Data formats (`shared/formats.md`)
- Answer: `{questionId, type, value, state: "answered" | "unknown"}` (v1 adds optional `clarificationAttempted`).
- Gate output: `{verdict: "RED_FLAG" | "SAFE" | "CLARIFY", firedRules: [{ruleId, matchedAnswers, source, reason}]}`.
- Movement result: `{movementId, painful, weak, unableToDo, measuredAngle (number|null), state}`.
- Narrowing output: `{candidates: [{muscleId, confidence, reason}], cluster: bool}`.
- Do not change any format without all three owners agreeing and updating both evaluators and tests. Detailed semantics: `docs/gate-contract.md`.

## 6. Do NOT
- Edit frozen core files unless the task is about them.
- Change one evaluator without mirroring the other (`scripts/check_gate_parity.py` must pass).
- Delete, skip or weaken tests.
- Add LLM calls, auto-answers or default-to-false in the red-flag path.
- Add dependencies or refactor unrelated code without asking.
- Commit secrets or `.env` files (`server/.env.example` is the template).

## 7. UI tasks
- Presentation only: keep routes, props, callbacks, data flow.
- The 3D body is full screen with no box, keeps its original theme in light and dark mode, and is hidden during red-flag questions.
- All colours come from the theme (`mobile/src/theme/colors.ts`, `mobile/src/ui/theme.ts`) and the reference images in `docs/design/`. No hard-coded colours.
- Red is for red-flag and SOS only.
- Chat history persists (append only, keep scroll).
- Support Urdu RTL (`mobile/src/i18n/`), accessibility labels, 44pt targets, reduced motion.

## 8. Workflow
- Own branch (`feature/<person>-<task>`), small commits (`feat:`/`fix:`/`test:`/`docs:`/`ci:`/`chore:`), PR reviewed by someone else, CI must pass (`mobile`, `server`, `gate-parity`). Merge commits/rebase, no squash. See `docs/team-workflow.md`.
- Gate rule changes (`shared/gate_rules.json`) need approval from both A and C.
- Before finishing any task: run the relevant tests below and show `git diff --stat`.
- If unsure about a medical or safety question, ask the user.
- `mobile/AGENTS.md`: Expo APIs change between SDKs (expo ~57). Check the versioned Expo docs before touching Expo/EAS APIs; use `npx expo install <pkg>`.

## 9. Commands
Mobile (run in `mobile/`):
- Install: `npm ci`
- Run: `npm start` (`npm run android` / `ios` / `web`)
- Test: `npm test` · storage tests: `npm run test:storage` (CI uses Node 22)
- Typecheck: `npx tsc --noEmit` (`npm run typecheck`)
- Lint: `npm run lint`
- Build: TODO: confirm (`mobile/eas.json` exists; see `docs/demo-apk.md`)

Server (run in `server/`):
- Install: `pip install -r requirements.txt`
- Run: `uvicorn app.main:app --reload` (Dockerfile uses port 8000)
- Test: `pytest -q`
- Lint: `ruff check .`
- Build: `docker build -f server/Dockerfile .` (from repo root)

Cross-checks (repo root, after `npm ci` and server install):
- `python scripts/check_gate_parity.py`
- `python scripts/check_app_signal_parity.py`
- `python scripts/check_mobile_sync.py`
- `python -m pytest -q scripts/review_pr8_boundaries.py`

## Could not determine from the repo
- Whether pgvector is actually used (not in requirements; default DB is SQLite).
- Exact owners for `shared/` non-gate JSON, `mobile/src/server/`, `mobile/src/narrowing|reports`, and CI files.
- Mobile build/release command (EAS profile names).
- Lint command for Python beyond `ruff check .` config (no ruff config file found).
- `docs/team-workflow.md` says PRs go into `develop`; git status shows `main` as the PR base. Confirm which applies.

## Mobile Testing Rules
- NEVER use `adb shell screencap` unless explicitly asked to inspect visual CSS/layout bugs.
- Prefer `phonedriver` or targeted `dumpsys activity top` over full `uiautomator dump`.
- Batch sequential UI interactions (e.g., typing text + pressing enter) into single commands rather than verifying state between every keystroke.
- Use `adb logcat -d -T 50` filtered by app PID instead of dumping full system logs.