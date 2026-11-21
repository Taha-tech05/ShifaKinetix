# 15 — Limitations, TODOs, flags, dummy data, gaps

Basis: branch feature/B-server-screens (HEAD b57b1e8), `git grep` over tracked files; other branches checked only where stated.

## 1. TODO / FIXME / HACK markers

`git grep -n -E "TODO|FIXME|HACK|XXX" -- . ':!mobile/package-lock.json' ':!docs/model-audit' ':!docs/design'` → **no hits in source or docs** (the only match was a binary byte sequence in `body-lite.bin`). The team uses other markers instead:

| Marker | Count / where |
|---|---|
| `TO VERIFY` (source not checked) | `server/data/conditions_shoulder.json:94,107,120` (3 conditions); `shared/narrowing_shoulder.json:29,52,65,76,147,174,189` (7 items: `can_position_hold`, `hand_behind_back`, `belly_press`, `forward_raise`, `teres_minor`, `subscapularis`, `posterior_cuff_group`) |
| `TO CONFIRM` (needs a human decision) | `docs/3d-model.md:58,80` (licence version, author credits, university requirement); `docs/viewer-selection.md:27,37` (Urdu structure names; joint centres, 22 cm radius, wording of the depth question); `mobile/src/regions/subregion.ts:5` (shoulder joint centres) |
| `PLACEHOLDER` / `placeholder` | 106 lines (case-insensitive `git grep -n -i placeholder`; a few are TextInput `placeholder=` props) in `mobile/src`, `server/app`, `shared` (e.g. `dev/narrowingStub.ts`, `dev/followUpQuestionsStub.json`, `shared/narrowing_bank_shoulder.json`, `shared/structure_type_bank_shoulder.json`, `shared/narrowing_config.json` "All numbers are placeholders") |
| "test values, replace with researched data" | `mobile/src/data/movements_shoulder.json` (`valuesLabel`) — all 6 movements' angles and times |
| "draft, awaiting clinician review" | label on every question, rule, movement, condition |
| "NEEDS NATIVE SPEAKER REVIEW" | `mobile/src/i18n/ur.ts:4`, `roman.ts:4` |

## 2. Feature flags and environment switches

| Name | Where | Effect | Default |
|---|---|---|---|
| `ASSISTANT_ENABLED` | `shared/app_config.json:5` → `mobile/src/config.ts:5` | hides the LLM assistant (nothing implemented behind it); but see 14 "other statements" #2: the placeholder card in `report/choice.tsx` is not gated by it | `false` |
| `SHIFA_DEV_LOGIN` | `server/app/api.py:53`, `.env.example` | enables `POST /auth/dev-login`, which gives a token (including doctor role) to any caller without a password | off (`!= "1"`) |
| `GROQ_API_KEY`, `GROQ_MODEL` | `server/app/llm.py` | with a key, the agent planner and doctor write-up use the Groq model; without, code fallbacks | unset |
| `DATABASE_URL` | `server/app/db.py:143` | PostgreSQL instead of the local SQLite file | SQLite file `server/shifakinetix.db` |
| `TEST_DATABASE_URL` (CI), `SHIFA_TEST_API_URL` | CI, `scripts/check_mobile_sync.py` | test wiring | — |
| `EXPO_PUBLIC_API_URL` | `mobile/src/gate/AssessmentSync.tsx:15` | default server URL in the sync screen | empty |
| `EXPO_PUBLIC_DEV_ANIM` | `app/dev/anim.tsx:22`, `app/dev/seed.tsx:20` | enables developer screens | off |
| `EXPO_PUBLIC_DISABLE_3D`, `EXPO_PUBLIC_SIMPLE_ANIM` | `BodyViewer.tsx:32`, `ResultBody.tsx:12`, `MovementStage.tsx:32` | force the 2D fallbacks | off |
| `__DEV__` | `mobile/src/server/connection.ts:6`, `gate/AssessmentSync.tsx:53` | allows plain-HTTP to localhost/private addresses only in development (`apiClient.checkBaseUrl`) | production builds require HTTPS |
| `EXPOSED_FRACTION` | `mobile/scripts/build-model-pack.mjs` | layer split heuristic of the pack builder | 0.5 |

## 3. Dummy data and hard-coded demo values

* `mobile/src/app/login.tsx:16-27`: password field pre-filled with `demo-password`; `signIn()` ignores input (no authentication on the phone).
* `mobile/src/i18n/en.ts:97`, `home.tsx`: demo content ("Dr. Demo A is reviewing your report", "upcoming doctor", call buttons) — not connected to any data.
* `server/app/seed.py:11-13`: demo users `demo-patient` and `demo-doctor`; tokens printed once.
* `server/demo.py`: scripted agent scenarios with made-up answers.
* `mobile/src/data/movements_shoulder.json`: all angles/timings are "test values"; `forward_raise` is recorded but no muscle profile uses it (`shared/narrowing_shoulder.json:76`).
* Placeholder narrowing banks (7 + 11 questions) and weights; follow-up stub questions (`dev/followUpQuestionsStub.json`, 3 questions, `source: "PLACEHOLDER, Person C replaces"`).
* Hard-coded emergency number `tel:1122` in three screens and i18n (see 14).
* Hard-coded English literals: `gate/SafetyStopNotice.tsx`, `app/server/*`, `app/questions.tsx`, `app/result.tsx`.
* `shared/gate_test_cases.json`, `app_signal_test_cases.json`: synthetic fixtures (stated in file notes).
* Banner "Demo only, not for real patients." on every server report (`server/app/report.py:14`) and docs.
* Phone `Candidate` for structure categories reuses the field name `muscleId` for category ids (`narrowingStub.ts:38-53`).

## 4. Known failing or skipped tests; warnings

* Failing tests today: none (see 07). Skipped: none today; three `describe.skip` guards exist for missing pack files (`animationRig.test.ts:230`, `handBehindBack.test.ts:159`, `pick.test.ts:52`).
* Never run: real-phone/airplane-mode tests, Android APK build, Docker image build, PostgreSQL locally, `expo-doctor`.
* Lint: 26 warnings (0 errors). `npm audit`: 56 reported vulnerabilities (15 moderate, 41 high), mostly transitive Expo/React Native toolchain; `docs/panel-action-register.md` A11: "no forced upgrades applied".
* CI history: 10 of 33 runs failed, all on `feature/A-gate` before merge (04).
* Earlier documents report older test counts (450/301/257 mobile tests; "8 failed" at one point in `docs/person-c-rules-review.md:97`); today's counts supersede them (07).

## 5. Features described in docs but absent (or only stubbed) in code

| Feature | Where described | State in code |
|---|---|---|
| Camera-estimated joint angles | `docs/intake-flow.md:50`, formats (`measuredAngle`), `movements_shoulder.json` `cameraMeasurable` | MISSING: always `null`; UI link is a stub |
| Doctor chat; AI assistant ("advice from the AI assistant") | `docs/intake-flow.md:50`, `report/choice.tsx` | STUB screens only |
| Live chat / async follow-up agent | CCP claim | MISSING (14) |
| Supervisor agent in the product | `server/app/agent.py` docstring | PARTIAL: not wired into API/phone |
| Real narrowing replacing the phone's placeholder | `dev/narrowingStub.ts` header | server version exists but the phone does not call it |
| Booking, exercises, "My care", help | tab/screens | STUB placeholders |
| Other body regions (neck, chest, upper arm…) | `docs/intake-flow.md:50` | MISSING; shoulder only |
| Clinician review and sign-off | `docs/review-log.md`, `docs/clinician-shoulder-summary.md`, `docs/panel-action-register.md` A06 | NOT DONE: all "Pending" |
| Panel feedback | `docs/panel-action-register.md` ("not invented findings from a panel meeting. Add actual panel feedback … when available") | none recorded |
| Real-device offline and APK test | `docs/panel-action-register.md` A03/A08 | pending |
| Authentication beyond dev login (passwords, OAuth, registration) | not described; `api.py` has only `/auth/dev-login` and `/auth/me`; `seed.py` creates demo tokens | MISSING |
| Signed remote content updates / migration of old intakes | `docs/gate-contract.md` ("No automatic migration is claimed"), `intakeStore.ts` comment | MISSING |
| Prevalence prior in ranking | comment in `ranking.py:112` ("no sourced prevalence prior yet") | MISSING |
| DDXPlus / RAG / retrieval | (not in repo docs either) | NOT FOUND |
| Urdu/Roman wording for the 20 safety questions | — | MISSING |
| Project licence file | — | MISSING |

## 6. Technical risks seen while reading

* The server accepts `SHIFA_DEV_LOGIN=1` with no password (acceptable for demo; must be off elsewhere). `.env.example` warns.
* Two separate narrowing implementations disagree on how unknowns and clusters are treated (09).
* `server/requirements.txt` unpinned and includes test tools; no migration tool.
* `/sync/*` request bodies are untyped dicts (no OpenAPI schema).
* Patient answers can reach an external model (Groq) when a key is configured; the in-app privacy and consent text do not say so (11, 14).
* The 3D model's licence text is not in the repo; share-alike implications for derived data are unreviewed (13).
* CI `ci.yml` PR trigger lists fixed branch names (`main, develop, feature/A-gate, feature/C-server`); a PR to any other base branch gets no CI (04).
