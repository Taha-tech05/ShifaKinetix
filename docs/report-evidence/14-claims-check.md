# 14 — Claims check (CCP claims vs the repository)

Basis: branch feature/B-server-screens (HEAD b57b1e8) unless stated; test results are from the 2026-10-14 fresh-clone run (see 06/07). Status words: EXISTS, PARTIAL, MISSING. "Evidence" is file:line; where a claim depends on something the repository cannot show (a phone test, a clinician review) that is said explicitly.

## (a) Deterministic, source-traceable verdict

| # | Claim | Status | Evidence | Caveat |
|---|---|---|---|---|
| a1 | The verdict is deterministic code (no LLM, no randomness) | EXISTS | `server/app/gate.py:1-6` ("Deterministic code only: no LLM, no network"); `mobile/src/gate/evaluate.ts` is a pure function; the LLM wrapper (`server/app/llm.py`) is not imported by `gate.py`/`session_gate.py`; `server/tests/test_gate.py:115` (`evaluate` does not change its input); `test_complex_cases.py` order-independence test | |
| a2 | The verdict is source-traceable | EXISTS (with limits) | every fired rule returns `source`, `reason`, `matchedAnswers` (`gate.py:119-129`); stored per gate run in `audit_log` with `rule_version` (`store.py:run_gate`); every rule/question has a non-empty `source` and the draft label (`server/tests/test_rules_have_sources.py`, 86 items) | Sources are general web pages (NHS, Leicestershire Partnership NHS Trust, StatPearls); `shared/clinical_sources.json` says each source "does not validate this software policy". Rules `INPUT_INVALID`, `M_*`, `U_*` cite `docs/gate-contract.md` (the team's own policy). No clinician has reviewed any rule: `docs/review-log.md` ("Pending" for supervisor, doctor and Person C), `docs/clinician-shoulder-summary.md` ("Review date, findings and sign-off are pending") |
| a3 | Unknown is never read as "no" | EXISTS | see 07 item 1: a required question that is `unknown` or missing gives CLARIFY, never SAFE (`gate.py:131-151`, `test_gate.py:44,59`, `test_complex_cases.py:358`); app signals that are unknown become canonical `unknown` until re-asked (`session_gate.py:safety_answers_from`; `test_session_gate.py:159`); ranking lists unknowns separately (`ranking.py`); phone narrowing ignores unknowns (`scoring.ts:33,40-41`) | The **server narrowing lowers confidence** for unknown movements (`test_narrowing.py:99`) — it is not "no", but it is not neutral either (see 09) |
| a4 | Identical verdict on the phone, offline | PARTIAL | the TypeScript gate runs locally with no network (`evaluate.ts`; answers persisted in SQLite, `storage/intakeStore.ts`); tests with a real SQLite engine incl. an offline case: `__storage_tests__/intakeStore.test.ts:141,163` | **No on-device airplane-mode test has been done** (`docs/panel-action-register.md` A03 and A08 "pending"; `docs/safety-integration.md:162`). The phone also uses its own session adapter (`gate/sessionAdapter.ts`) rather than the bare gate |
| a5 | Identical verdict on the server | EXISTS | `scripts/check_gate_parity.py` (47 cases, complete outputs incl. reasons, sources, rule order) and `scripts/check_app_signal_parity.py` (51 raw-signal cases); both required through CI job `gate-parity` (`main` and `develop` branch protection); passed today and in the last CI run | covers the 47 + 51 fixed cases, not all possible inputs |
| a6 | Identical verdict in live chat | MISSING | no chat endpoint, screen or code; `docs/intake-flow.md:50` lists "doctor chat, the AI assistant" as full-project items; `report/assistant.tsx` and `report/doctor.tsx` are placeholder screens; `ASSISTANT_ENABLED=false` (`shared/app_config.json`) | |
| a7 | Identical verdict in async follow-up | PARTIAL / MISSING | The deterministic "focused follow-up" mechanism exists and is mirrored in TypeScript and Python (`server/app/session_gate.py`, `store.reviewed_followups`; 51 parity cases; `docs/safety-integration.md`) — the gate is re-run and old "no" answers cannot clear new evidence. There is **no asynchronous follow-up channel**: no scheduler, notification, follow-up endpoint or follow-up agent (see 05: "follow-up agent" MISSING) | |
| a8 | An agent that cannot skip the gate | PARTIAL | `server/app/agent.py:213,224` (gate is the entry node and every tool returns to it); bypass tests `server/tests/test_agent.py:86-121` | The agent is not connected to the API or the phone (see 11 §3). The HTTP API itself never skips the gate: every read recomputes it (`api.py:176-255`), tested in `test_api.py` |

## (b) Uncertainty-aware ranked list, camera angles, audit log, doctor-only differential

| # | Claim | Status | Evidence | Caveat |
|---|---|---|---|---|
| b1 | Uncertainty-aware ranked list | PARTIAL | Doctor differential: all 8 conditions ranked with `matchedFacts / contradictedFacts / unknownFacts`, `uncertainty` text and `rankRationale` (`ranking.py:60-110`); dangerous conditions pinned first (`ranking.py:112-117`). Muscle list: ≤3 candidates with confidence/reason (server) or bands low/moderate/higher (phone) | all weights/margins are placeholders (09); knowledge base is 8 conditions and 4 muscles; no evaluation against data; phone and server narrowing are separate implementations |
| b2 | Clusters | EXISTS | server `cluster: true` with named groups (`narrowing.py:119-150`, `shared/narrowing_shoulder.json` `clusters`); phone `isCluster` (`narrowingStub.ts:~66`) and "ONE cluster, not one muscle" at the cap (`narrowing/live.ts` header) | the two cluster definitions differ (0.1 vs 0.02) |
| b3 | Optional camera-estimated angles | MISSING | `measuredAngle` exists in the contract and is validated (`narrowing.py`, `session_gate.py:_valid_movement`, `store.usable_movements`) but the phone always sends `null` (`movement/result.ts:11-16`); "Measure with camera" shows "Camera measurement is part of the full project" (`i18n/en.ts:205-206`); no camera/pose dependency (`mobile/package.json`); no MediaPipe anywhere (see 11) | the data field is "optional" as the claim says; the estimation is not implemented |
| b4 | Audit log | EXISTS | `db.py:90-100` `audit_log` (every gate run, incl. SAFE) + `answer_events`, `context_events` (every answer as first given and as changed), `doctor_actions` (doctor views); append-only triggers (`db.py:113-138`; `test_api.py:559-568`; CI PostgreSQL job); doctor audit endpoint `GET /intakes/{id}/audit` (`api.py:257-263`); phone-side append-only history (`intake_event_history`, `orderedSync.test.ts:32-33`) | Gate runs are logged by the API only; the agent's DB-backed audit class is unused. SQLite foreign keys may not be enforced (NOT VERIFIED). No log retention/backup policy in code |
| b5 | Doctor-only differential | EXISTS | server: `Depends(doctor)` on `/doctor-report` and `/audit` (`api.py:69-72,198,258`); patient report has no differential, scores or condition names (`api.py:182-195`, `report.py`); phone: `validPatientReport` allow-list (`reports/validation.ts:29`), `authorizedReport` (`reports/doctorReport.ts:18`); tests `test_api.py`, `serverReport.test.tsx`, `doctorReport.test.ts`; live check today: patient token → 403 `DOCTOR_ONLY` | If `SHIFA_DEV_LOGIN=1`, anyone can obtain a doctor token (`api.py:94-107`); there is no other sign-up or password system in the code, so production authentication is MISSING |

## Text scans requested

### "doctor-validated" (and similar)
| file:line | Context |
|---|---|
| `docs/team-workflow.md:39` | rule: 'Never write "doctor-validated"' |
| `mobile/__tests__/handBehindBack.test.ts:20`, `liveNarrowing.test.tsx:124`, `structureType.test.tsx:122` | tests assert the phrase is absent from data |
| `server/tests/test_conditions.py:79`, `test_writeup.py:85` | tests that a label/model reply containing it is rejected |
| `server/app/writeup.py:54` | code rejects any model text containing "validated" |
No hit in product strings. Other uses of "validated" are the opposite claim ("Not a validated questionnaire": `shared/clinical_sources.json:9`; "not a validated prediction rule": `shared/gate_rules.json:266`).

### "%" shown in patient UI
No hit in any i18n string (`grep "%" mobile/src/i18n/*.ts` → none) and no percentage text in patient screens; `%` appears only in style widths (`components/BodyFigure.tsx:43-77`, `ProgressBar.tsx:18`, `MovementStage.tsx:274-275`, `dev/anim.tsx:52-54`) and in the developer-only screen `app/dev/anim.tsx:159` (`t …%`, shown only when `EXPO_PUBLIC_DEV_ANIM=1`). Tests that enforce it: `liveNarrowing.test.tsx:379-404`, `structureType.test.tsx:362,410-434`, `narrowingUx.test.tsx:456`. Server patient report: no numbers (`report.py:27-37`). (The doctor report does show scores such as 0.62; that is doctor-only.)

### "diagnos" in patient-facing strings
Only negations: `i18n/en.ts:144` ("This is where you tapped, not a diagnosis."), `:224` ("Not a diagnosis"), `:279` ("Simple tips for now. Not a diagnosis."); Urdu/Roman equivalents `ur.ts:146,226,281`, `roman.ts:146,226,281`; `gate/SafetyStopNotice.tsx:30` ("not a diagnosis or a confirmed danger sign"), `:36` ("This does not diagnose a serious injury."); `server/app/report.py:17,19` ("This is not a diagnosis."). Other hits are code comments (`regions/types.ts:18`, `result.tsx:114`, `confirm.tsx:19`) or `adaptation` notes in `shared/questions_shoulder.json:251,269,284,300` ("no diagnostic threshold"). No patient string asserts a diagnosis. Patient-visible condition words are blocked server-side by `text_filter.py` (`condition_name`, `definite_diagnosis`).

### "1122"
| file:line | Meaning |
|---|---|
| `mobile/src/app/report/urgent.tsx:15,25` | urgent stop screen: call button `tel:1122` |
| `mobile/src/app/report/unclear.tsx:20` | unclear stop screen: call button |
| `mobile/src/components/SosButton.tsx:38` | SOS button `tel:1122` |
| `mobile/src/i18n/en.ts:8,48`; `ur.ts:10,50`; `roman.ts:10,50` | "Not for emergencies. Call 1122" / "Call 1122" |
| `mobile/__tests__/narrowingUx.test.tsx:166`, `structureType.test.tsx:362` | tests assert narrowing/result texts do **not** contain emergency wording or 1122 |
1122 is hard-coded as the emergency number (Pakistan Rescue 1122 — the repository does not say which service it is; `shared/clinical_sources.json` limitation text says "no UK phone numbers embedded" and that referral wording needs local clinician localisation). Clinician approval of using 1122: not recorded.

## Other statements in the repo that conflict with the code (for the report author)

1. `mobile/src/i18n/en.ts:317` (About → privacy): "Your answers stay on this phone and are not sent anywhere." but the app uploads to the team server (`app/server/sync.tsx`, `/sync/*`) and the server can call Groq (11).
2. `shared/app_config.json` says "ASSISTANT_ENABLED must stay false in this phase: no assistant button, screen or placeholder is shown" and `docs/narrowing-ux-findings.md:68` says "nothing about an assistant is rendered", yet `app/report/choice.tsx:12,24-33` renders an "AI assistant" card (title and "Simple tips for now") that opens a placeholder screen (`report/assistant.tsx`), reachable from the result screen's "See advice" button (`report/result.tsx:164`). Both the card and the screen are stubs.
3. `docs/team-workflow.md` and the README state "Every PR needs one approval from a different person than the author": PR #7 (`feature/B-live-safety-clearance` → `feature/A-gate`) was merged with no review (see 03); branch protection covers only `main`/`develop`.
4. `docs/panel-action-register.md` A07 says branch protection needs an administrator; protection is now enabled (04). A04 says "Blocked: placeholder Python evaluator" — superseded (parity passes).
