# CLAUDE.md

## 1. Project
- Musculoskeletal (MSK) triage app for ALL muscle regions (13 regions have safety banks; the region registry `mobile/src/regions/registry.ts` has one `enabled` flag per region, all 13 enabled, and no feature may be hard-wired to one region). Mobile: Expo/React Native + SQLite on the phone. Server: FastAPI; SQLite locally, PostgreSQL in CI. An OPTIONAL pgvector store for the doctor-report reference text exists (`RAG_BACKEND=pgvector`, `server/requirements-rag.txt`, `docs/rag-pgvector.md`); the keyword index stays the default.
- Three account roles, decided ONLY by the server (`/auth/me`): patient, doctor, physiotherapist (physiotherapist is "in development": no data access). The app never sends or trusts a role. Current task status and who does what: `docs/pending.md`.
- University FYP demo. NOT for real patients. Not a medical device.
- Doctor review is NOT required to show a feature or a region in the demo, and a feature is not hidden or flagged off for lack of it. This does not allow claiming a review: content stays labelled "draft, awaiting clinician review" until a named clinician has really reviewed it. The safety rules in section 3 are unchanged.
- **Decisions (rule by Taha, 2026-12-01):** a conflicting decision does not need team confirmation. If Taha has agreed, it is agreed. Record it as Taha's decision; never record another member's agreement or review that they did not give.
- **No doctor agreement is required (rule by Taha, 2026-12-01):** the app is not in production. No decision, demo value, wording or feature waits for a doctor's agreement. This does not allow claiming a review (the line above and section 4 still apply), and the safety rules in section 3 are unchanged.
- Guided (self-performed) movements: shoulder, knee, ankle and lower back only. Never for the other regions. The lumbar back arch, bridge and side-lying leg lift and any straight leg raise stay out.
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
| `mobile/src/regions/` (registry, geometry, maps, labels, `data/`) | Region registry, region maps and geometry, region labels, pick logic | B (Taha) owns the code, geometry and maps; A (Zaid) reviews the content (sub-region ids, zone ids). A region is switched on when its flow is wired (all 13 are; `docs/review/region-wiring-change-request.md`) |
| `mobile/src/narrowing/`, `reports/` | Narrowing, doctor report (T9: the screen shows the server's ranked differential per region, in the server's order) | A (narrowing); B (doctor report screen) |
| `mobile/src/components/body3d/`, `movement/`, `data/`, `assets/models/` | 3D body, movement/rig | B |
| `mobile/src/app/`, `ui/`, `theme/`, `components/`, `i18n/`, `store/` | Expo Router shell, UI, theme, Urdu | B |
| `mobile/src/server/`, `storage/apiClient.ts`, `storage/authApi.ts`, `storage/roles.ts` | Server connection (in memory, token never stored), real email/password sign-in, role guards (`roleAccess.ts`, `RoleGate.tsx`), upload | B (Taha); C reviews the server contract |
| `mobile/src/care/`, `chat/live/writeIn*` | Patient AI chat, patient thread, write-in matcher client (a match is never an answer until the patient confirms) | B |
| `mobile/src/doctor/`, `app/doctor/`, `app/physio/` | Doctor thread list and detail, doctor and physiotherapist dashboards | B |
| `server/app/` (`agent.py`, `ranking.py`, `writeup.py`, `text_filter.py`, `llm.py`, `api.py`) | Reasoning, agent, ranking, patient-text filter, API | C |
| `server/data/conditions_shoulder.json` | Condition features | C |
| `server/tests/`, `mobile/__tests__/`, `__storage_tests__/`, `__integration_tests__/` | Tests | A (server tests: C) |
| `scripts/` | Gate/app-signal parity, mobile-sync check, case builders | A + C |
| `female-model-test/`, `mobile/scripts/` | Model generation/audit pipeline | B |
| `docs/` | Contracts, reviews, workflow | all; `docs/gate-contract.md` is core |
| `.github/workflows/` | CI (`ci.yml`), CD (`cd.yml`) | TODO: confirm |

## 3. Medical and safety rules (hard rules)
- Only the deterministic gate (shared JSON rules, TS + Python evaluators) decides RED_FLAG vs SAFE. An LLM never makes, changes or skips a safety decision.
- Fixed order: region select (with "one point or several muscles" when pointing) -> confirm -> optional pain trace (only for "several", only with the trace switch on) -> optional typed description -> red-flag questions -> gate -> only if SAFE: narrowing and movements -> report -> optional AI chat and/or a doctor. Never reorder.
  **Flow decision by Taha (2026-12-05):** the pain trace and the typed description come before the red-flag questions. Neither is a safety answer and neither can lower or skip one: the description's local phrase detector still opens the matching fixed question as a hold (Not sure until the patient taps), and nothing typed is uploaded before a completed SAFE assessment and the separate description consent (the upload is offered on the result). Not a clinical decision; no doctor, Zaid or Saud sign-off is claimed.
- Red-flag questions are fixed, never LLM-worded, never skippable, no Skip button.
- "Not sure" is stored as state `unknown`, never as false. Unknown on a key danger question is never treated as safe: one clarifying follow-up, then escalate.
- When in doubt, escalate. A missed danger sign is the worst error.
- The gate runs after every answer and every AI chat message, works fully offline, and every firing goes to the append-only audit log.
- On a red flag: show only "Please see a doctor now" + Connect to a doctor + Rescue 1122. No exercises, diet or AI suggestions.
- The ranked differential is doctor-only. Patients never see ranked or scored conditions or muscles, confidence numbers, or the words "injured/torn/diagnosed". Use "muscles that may be involved".
  **Body-label decision by Taha (2026-12-05):** during the muscle questions and on the result, the patient's 3D body shows each possible muscle's name with a qualitative level (High / Medium / Low), in every region. This replaces the "no body labels or levels" part of S3 (2026-11-30). Still no numbers, percentages, scores, conditions or the words "injured/torn/diagnosed"; the ranked differential of conditions stays doctor-only. Not a clinical decision; no doctor, Zaid or Saud sign-off is claimed.
  **Approved-condition decision by Taha, 2026-12-06:** a condition name may be shown to the patient once a doctor has approved it (the doctor's Approve & Send care summary). Until the doctor approves, the ranked differential stays doctor-only. Not a clinical decision; no doctor sign-off is claimed.
- Code ranks; the LLM only writes up the ranked list and may never reorder, add or remove. Patient-facing LLM text goes through the filter that blocks drug names, doses and definite diagnoses (`server/app/text_filter.py`).
  **Doctor-reply decision by Taha, 2026-12-08:** the filter does not block what a doctor edits and approves (thread approval, sent-case replies and follow-ups, annotated notes). It may name a drug, a dose, a diagnosis or a treatment. Wording warnings are shown to the doctor as information only. AI drafts and every AI or code reply to a patient are still filtered, and the gate still runs. Not a clinical decision; no doctor sign-off is claimed.
- **AI chat decision by Taha (2026-12-05):** on a SAFE, ROUTINE assessment, after its fixed follow-up questions and explanation, the patient AI chat may give general self-care guidance that is not a diagnosis (staying gently active, avoiding what clearly hurts, cold or warm packs, posture, sleep position, pacing) and answer general questions. It never names a condition, a medicine, a cream, an injection, a supplement or a dose; every movement it mentions carries the movement safety line; the output filter still decides what is shown, and a blocked reply is rewritten once, then replaced by the fixed fallback. Any danger phrase, or a gate result that is not SAFE/ROUTINE, still escalates without calling the model. The patient's AI chat (their messages and the AI replies, not the doctor conversation) is shown to the doctor in the doctor report.
- **Follow-up decision by Taha (2026-12-05):** when the structure step ends on a joint, bone or nerve, the result screen no longer shows the "This may not be a muscle problem" warning. The patient AI chat (SAFE, ROUTINE only) is started with that type and asks the region's fixed follow-up questions for it (`shared/followup_bank_<joint|bone|nerve>.json`) before its own questions, leaving out any already answered in the structure step. Which questions a region has is decided by the banks (Zaid placed each question only where its source applies). The answers are chat answers shown to the doctor in the report; they never change a gate result, and the chat's explanation names no muscle in this case. Not a clinical decision; no doctor, Zaid or Saud sign-off is claimed.
- Movement steps always show "Move only as far as comfortable. Stop if pain is sharp or severe." Camera angle unclear -> "unknown" + "step back".
- AI content is always labelled "AI-generated, not a diagnosis".
- Roles: the SERVER decides who is a patient, doctor or physiotherapist. Registration never reads a role; a doctor or physiotherapist needs a server-side invite code. Every doctor or physiotherapist screen renders nothing and requests nothing until the server confirms the role (`RoleGate`, `useRoleApi`).
- A typed write-in is only a proposal: it becomes an answer only after the patient confirms. If the matcher ran and nothing is confirmed it is `unknown` (value null), never false. If the matcher could not run, or the confirm failed, nothing is saved: the question stays open, typed words are reported as not checked, and the patient taps an answer (DEC-7).
- **Demo-build decision by Taha (2026-11-30):** typing on red-flag questions is ON in the demo build, with no dev-only flag. This replaces the earlier rule that kept it behind the dev flag until the doctor decides. It is not a clinical decision: no doctor, Zaid or Saud sign-off was required or is claimed. **Safety floor, each item enforced by tests.** While any item is not built, typing on red-flag questions stays off:
  1. The deterministic phrase detector runs on the typed text first. A hit opens the matching fixed question, which counts as Not sure until the patient taps. The hold survives Back and an app restart.
  2. A model only proposes one of the question's listed options.
  3. Only the patient's tap confirms a proposal.
  4. Question wording stays fixed. No Skip.
  5. Typing is offered only where danger phrases can be checked for that region. Elsewhere it is off and the reason is shown.
  6. DEC-7 (above) applies, including when the model is unavailable or fails.
  **Notice decision by Taha, 2026-12-08:** the reason line for typing being off on the question screens (item 5), the early-upload notice (DEC-3), the typed-words banner above the description step, the login offline-server note and the separate "PLACEHOLDER ... awaiting clinician review" tags are no longer shown. Typing stays off where it was off, the description consent step and the privacy text are unchanged, and one "draft, awaiting clinician review" label stays on the screen. Not a clinical decision; no doctor, Zaid or Saud sign-off is claimed.
  7. The "draft, awaiting clinician review" labels stay. (The "Demo only" strips were removed from the app screens by Taha, 2026-12-06; the sign-in and privacy text still say it is a demo.)
  **Status at `develop` 5dcc116 (2026-12-04): the safety floor is implemented.** The local detector reads the shared phrase list before network calls; matching danger questions become persistent holds and the fixed question remains open until the patient taps; the matcher can propose only a listed option and only the patient's tap saves it; DEC-7 applies when checking or matching cannot run. Holds persist with the intake across a restart. `FREE_TEXT_ON_RED_FLAG` is on without a dev flag, but the composer is offered only where the region and app language are enabled. Current typed-language readiness is English (`READY_TYPED_LANGUAGES` on mobile and `READY_LANGUAGES` on the server), across all 13 regions. Do not enable another language until its readiness is explicitly updated with the same detector coverage. This branch adds SA-11 option A: an English-only, region-scoped six-token-window backstop that can only open a fixed danger question. It is a prototype and has no independent quality evaluation yet. Focused tests exist; the current branch's test run status is recorded in `docs/pending.md`.
- Typed safety-question and chat text goes to the matcher or chat route only after local screening; raw text is never logged or copied into error messages. A typed description is sent only after the separate description consent, to its dedicated patient-owned endpoint, and remains available to that patient's authorized doctor until the patient deletes it. No typed text is sent to a model.

## 4. Content rules
- Every question, rule and condition feature carries its source and the label "draft, awaiting clinician review" (enforced by `server/tests/test_rules_have_sources.py`).
- Never write "doctor-validated" or "clinician approved" unless a named clinician actually reviewed it.
- Never invent medical facts, thresholds, drugs or doses: add a `TODO` and ask the user.
- DDXPlus is evaluation only. No scraping Physiopedia. No real patient data. **Decision by Taha, 2026-12-06:** the "Demo only, not for real patients" strips no longer take space on the app pages and the doctor dashboard; the demo wording stays in the sign-in, sign-up and privacy text.

## 5. Data formats (`shared/formats.md`)
- Answer: `{questionId, type, value, state: "answered" | "unknown"}` (v1 adds optional `clarificationAttempted`; schemaVersion 3 adds optional `source` and `rawText`, which never change a gate decision; answer `rawText` never leaves the phone. A separate typed-description record uses its own explicit consent and API contract in `shared/formats.md`).
- Sync events carry an optional `region` (registry key; absent means the shoulder). Every non-shoulder event must send it; the server fixes the region on an intake's first event (`409 REGION_MISMATCH`, `422 REGION_UNSUPPORTED`).
- Gate output: `{verdict: "RED_FLAG" | "SAFE" | "CLARIFY", firedRules: [{ruleId, matchedAnswers, source, reason}]}`.
- Movement result: `{movementId, painful, weak, unableToDo, measuredAngle (number|null), state}`.
- Narrowing output: `{candidates: [{muscleId, confidence, reason}], cluster: bool}`.
- Do not change any format without all three owners agreeing and updating both evaluators and tests. Detailed semantics: `docs/gate-contract.md`.

## 6. Do NOT
- Edit frozen core files unless the task is about them.
- Change one evaluator without mirroring the other (`scripts/check_gate_parity.py` must pass).
- Delete, skip or weaken tests.
- Add LLM calls, auto-answers or default-to-false in the red-flag path. One exception (demo-build decision by Taha, 2026-11-30): the write-in matcher may call a model only to propose a listed option for words the patient typed under a red-flag question, after the phrase detector and within the safety floor in section 3. The model never answers, saves, clears or decides anything.
- A second exception (decision by Taha, 2026-12-03): a model may draft wording for a doctor's reply to a case the gate has already referred, only when a doctor asks, only from structured facts (region, care level, the fixed rule reasons, and the reported answers as label/value pairs; never the patient's typed words, name, email or id), with output checked by code and a fallback to the code-built draft. It never decides, changes or questions a safety result, never ranks or diagnoses, and is labelled "AI-generated, not a diagnosis". Off unless `SHIFA_AI_DRAFT=1`. Taha approved sending the reported answers to Groq for the demo; no identifier is sent.
- A third exception (decision by Taha, 2026-12-07): when a doctor opens any case (not only a referred one), a model may draft the wording of the doctor-only SOAP card (`POST /intakes/{id}/ai-soap`, `server/app/ai_draft.py`), only from the structured facts, the fixed care level and the verified reference excerpts that `server/app/evidence.py` attached for the top-ranked condition (never the patient's typed words, name, email or id). Code ranks and decides the care level; the model never reorders, names a condition, reassures on a referred case, or suggests a drug or dose; output passes the patient-text filter or the phone keeps its own code-built text. Off unless `SHIFA_AI_DRAFT=1`. Nothing is stored or sent to the patient until the doctor edits and approves it. Labelled "AI + RAG Draft — awaiting clinician review". Not a clinical decision; no clinician review is claimed.
- Add dependencies or refactor unrelated code without asking.
- Commit secrets or `.env` files (`server/.env.example` is the template).

## 7. UI tasks
- Presentation only: keep routes, props, callbacks, data flow.
- The 3D body is full screen with no box and is hidden during red-flag questions. **Redesign decision by Taha (2026-12-05):** the 3D stage background follows the app mode (`stageBg`: `#F4F6F8` light, `#0B0F17` dark), replacing the fixed original studio background. The app opens in light mode by default; dark mode is a toggle. Surfaces are solid (no translucent glass).
- All colours come from the theme (`mobile/src/theme/colors.ts`, `mobile/src/ui/theme.ts`) and the reference images in `docs/design/`. No hard-coded colours.
- Red is for red flags, SOS and the EMERGENCY and URGENT care levels only (decision by Taha, 2026-12-05). Errors, offline, sync failures, validation hints and "Not sure" use the amber warning colour, never red.
- Chat history persists (append only, keep scroll).
- Support Urdu RTL (`mobile/src/i18n/`), accessibility labels, 44pt targets, reduced motion.

## 8. Workflow
- Own branch (`feature/<person>-<task>`), small commits (`feat:`/`fix:`/`test:`/`docs:`/`ci:`/`chore:`), PR into `develop` reviewed by a DIFFERENT member who reads the content (green CI is not a review), CI must pass (`mobile`, `offline-storage`, `server`, `server-postgres`, `gate-parity`). Merge commits, keep branches, no squash. See `docs/team-workflow.md`.
- Gate-folder, evaluator and answer-model changes need Zaid AND Saud in the PR. Stacked PRs (one built on another) say so in the PR text and merge in order.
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
- Exact owners for `shared/` non-gate JSON and CI files.
- Mobile build/release command (EAS profile names).
- Lint command for Python beyond `ruff check .` config (no ruff config file found).

## Mobile Testing Rules
- NEVER use `adb shell screencap` unless explicitly asked to inspect visual CSS/layout bugs.
- Prefer `phonedriver` or targeted `dumpsys activity top` over full `uiautomator dump`.
- Batch sequential UI interactions (e.g., typing text + pressing enter) into single commands rather than verifying state between every keystroke.
- Use `adb logcat -d -T 50` filtered by app PID instead of dumping full system logs.
