# 10 — Data contracts, schema, API, state machines

Branch: feature/B-server-screens (HEAD b57b1e8). Agreed formats are in `shared/formats.md` (4 formats; "agreed by the team").

## 1. The four data formats: implemented types vs agreed format

### 1.1 Answer — agreed `{questionId, type, value, state}`

TypeScript (`mobile/src/gate/evaluate.ts:7-27`):
```ts
export interface Answer { questionId: string; type: string; value: unknown;
  state: 'answered' | 'unknown'; clarificationAttempted?: boolean; }
export interface SafetyAnswer extends Answer {           // the validated subset the gate accepts
  type: 'yesno'|'choice'|'number'|'duration';
  value: boolean | string | number | null; }
```
UI layer (`mobile/src/questions/types.ts:36`): `QuestionResult = Answer & { flagged?: boolean }`, with UI question types `'yesno'|'chooseone'|'chooseseveral'|'scale0to10'|'duration'|'cancant'`.

Python (`server/app/gate.py:56-79` `is_valid_answer`): a plain `dict`; there is no Pydantic model or TypedDict for an answer. Rules: `questionId` must exist in `questions_shoulder.json`; `type` must equal the question's type; `state` is `answered` or `unknown`; unknown requires `value` present and null; yesno value is a real bool; choice value among options; number/duration finite and within min/max (defaults 0 and 2^53−1); optional `clarificationAttempted` must be bool.

Differences from the agreed format:
1. Extra optional field `clarificationAttempted` (bool) — added in contract v1.
2. `state` is constrained to `answered | unknown`; `unknown` ⇒ `value: null` (agreed format says `value: any`).
3. Canonical `type` is one of `yesno | choice | number | duration`; the phone UI uses different names (`chooseone`, `scale0to10`, …) and converts them in `mobile/src/flow/dangerQuestions.ts:7-8`. App-level answers outside the 20 canonical questions (e.g. `Q_BASICS_HOW`, `Q_FORK_POINT`) use `chooseone` and are not valid canonical answers; they are only allowed through the alias adapter (`server/app/session_gate.py:34-41`).
4. UI-only field `flagged` exists on the phone's `QuestionResult` (used by the old stub gate; the real gate ignores it, `questions/answer.ts` comment).
5. A client cannot send a verdict; the server recomputes it (`api.py` docstring; `store.run_gate`).

### 1.2 Gate output — agreed `{verdict, firedRules:[{ruleId, matchedAnswers, source}]}`

TypeScript (`mobile/src/gate/evaluate.ts:5,29-37`):
```ts
export type Verdict = 'RED_FLAG' | 'SAFE' | 'CLARIFY';
export interface FiredRule { ruleId: string; matchedAnswers: string[]; source: string; reason: string; }
export interface GateOutput { verdict: Verdict; firedRules: FiredRule[] }
```
Python: `evaluate()` returns a dict with the same keys (`gate.py:97-153`).

Differences: (1) extra required field `reason` on each fired rule (also checked by `validGate`, `reports/validation.ts:8-13`); (2) `matchedAnswers` holds question ids (strings), not answer records; (3) verdict set has three values including `CLARIFY` (see 08); (4) `matchedAnswers` is `[]` for `INPUT_INVALID`; (5) `shared/formats.md` documents `reason` and `CLARIFY`, so docs and code agree, but the **agreed** 3-field rule format was extended.

### 1.3 Movement result — agreed `{movementId, painful, weak, unableToDo, measuredAngle|null, state}`

TypeScript (`mobile/src/store/session.ts:16-23`):
```ts
export interface MovementResult { movementId: string; painful: boolean; weak: boolean;
  unableToDo: boolean; measuredAngle: number | null; state: string; }
```
Built by `mobile/src/movement/result.ts:11-16` (`measuredAngle` is always `null`; `state` is `'answered'` or `'unknown'`).
Python: dicts validated in two places with slightly different rules:
* `server/app/narrowing.py:28-47` `_validate`: `movementId` must be a known id; no duplicates; `state` must be `answered` or `unknown`; when answered, `painful/weak/unableToDo` must be bool; `measuredAngle` number or null.
* `server/app/session_gate.py:_valid_movement`: `movementId` non-empty string; the three flags must be bool; angle number/null; `state` not checked; `COMPLETED_MOVEMENT_STATES = ("answered","done")` (`session_gate.py:53`) — `"done"` is accepted by both the Python and TypeScript (`gate/sessionEvaluator.ts:10`) adapters but the phone never produces it.
* `server/app/store.py:usable_movements` converts anything incomplete to `{painful:false, weak:false, unableToDo:false, state:'unknown'}`.

Differences: `state` is a free `string` in TS but a 2-value set in narrowing; unknown results carry `false` flags that must be ignored unless `state` is answered (comment in `movement/result.ts:1-4`); `measuredAngle` is never non-null in practice (camera measurement MISSING).

### 1.4 Narrowing output — agreed `{candidates:[{muscleId, confidence, reason}], cluster}`

Server (`server/app/narrowing.py:119-150`): exactly the agreed format (`confidence` rounded to 2 decimals).

Phone (`mobile/src/dev/narrowingStub.ts:38-60`): `NarrowingOutput = {candidates: Candidate[]; cluster: boolean; provisional?: boolean}` with `Candidate = {kind?: 'muscle'|'category'; muscleId: string; confidence: number; reason: string; matched?: string[]; unmatched?: string[]}`.

Differences: phone adds `provisional`, `kind`, `matched`, `unmatched`; for `kind: 'category'` the field `muscleId` holds a category id (`MUSCLE_TENDON`, …), a naming mismatch; `cluster` on the phone means 'top two within 0.02' (`narrowingStub.ts:63`) vs server 'within 0.1 or identical on tested movements'. Patient report on the wire has a different shape again: `{audience, intakeId, banner, talkToDoctor, status, musclesThatMayBeInvolved: string[], cluster, guidance}` — no confidence, no reason (`server/app/report.py:27-37`, `mobile/src/reports/validation.ts:29-52`).

## 2. Database schema

Defined once in `server/app/db.py` with SQLAlchemy `Table` objects; there are **no migration files**. The same definitions produce SQLite (default, `server/shifakinetix.db`; set `DATABASE_URL` to change) and PostgreSQL (`DATABASE_URL=postgresql+psycopg://…`; `server/app/db.py:3`). `make_engine` runs `metadata.create_all` then, if `context_events.answer_seq_before` is missing, an in-code `ALTER TABLE … ADD COLUMN` (`db.py:151-155`), then installs the append-only triggers. DDL below was produced by compiling the SQLAlchemy tables for both dialects (`CreateTable(t).compile(dialect=…)`) and, for SQLite, confirmed against a fresh database (7 tables, 8 triggers; see 06). The PostgreSQL DDL was **not executed locally** (no PostgreSQL); CI `server-postgres` runs the API tests against `postgres:16`.

### 2.1 Server data dictionary (same columns for SQLite and PostgreSQL)

| Table | Column | Type (SQLite / PostgreSQL) | Null | Key / index / default | Meaning (from comments in `db.py`) |
|---|---|---|---|---|---|
| `users` | `id` | VARCHAR(100) | no | PK | user id |
| | `role` | VARCHAR(20) | no | — | `patient` or `doctor` (not constrained by a CHECK; enforced in `store.upsert_user`) |
| | `display_name` | VARCHAR(200) | no | — | |
| | `created_at` | DATETIME / TIMESTAMPTZ | no | default now | |
| `sessions` | `token_hash` | VARCHAR(64) | no | PK | sha256 of the bearer token; the token itself is never stored |
| | `user_id` | VARCHAR(100) | no | FK → users.id | |
| | `created_at`, `expires_at` | DATETIME / TIMESTAMPTZ | no | created default now | session lifetime 12 h (`store.py` `SESSION_HOURS`) |
| `intakes` | `id` | VARCHAR(200) | no | PK | intake id chosen by the phone |
| | `patient_id` | VARCHAR(100) | no | FK → users.id | |
| | `content_version` | VARCHAR(100) | no | — | e.g. `shoulder-2` |
| | `created_at` | DATETIME / TIMESTAMPTZ | no | default now | |
| `answer_events` | `seq` | INTEGER / SERIAL | no | PK autoincrement | order of receipt |
| | `idempotency_key` | VARCHAR(200) | no | UNIQUE | |
| | `intake_id` | VARCHAR(200) | no | FK → intakes.id; index `ix_answer_events_intake_id` | |
| | `question_id` | VARCHAR(200) | no | — | |
| | `answer_json` | TEXT | no | — | the answer as sent |
| | `content_version`, `request_hash` | VARCHAR(100), VARCHAR(64) | no | — | hash of the request, to detect key reuse |
| | `received_at` | DATETIME / TIMESTAMPTZ | no | default now | |
| `context_events` | `seq`, `idempotency_key`, `intake_id`, `content_version`, `request_hash`, `received_at` | as above | no | PK / UNIQUE / FK / index `ix_context_events_intake_id` | |
| | `context_json` | TEXT | no | — | `{regionId, appAnswers, movements}` |
| | `answer_seq_before` | INTEGER | no | default '0' | highest `answer_events.seq` when the snapshot arrived (decides which follow-ups were answered after the evidence) |
| `audit_log` | `id` | INTEGER / SERIAL | no | PK | |
| | `intake_id` | VARCHAR(200) | no | index `ix_audit_log_intake_id`; **no FK** | |
| | `ts` | DATETIME / TIMESTAMPTZ | no | default now | |
| | `cause` | VARCHAR(50) | no | — | what triggered the gate run (e.g. `answer_sync`, `gate_read`, `doctor_report`) |
| | `verdict` | VARCHAR(20) | no | — | |
| | `fired_rules_json`, `matched_answers_json` | TEXT | no | — | |
| | `rule_version` | VARCHAR(100) | no | — | `CONTENT_VERSION` |
| `doctor_actions` | `id` | INTEGER / SERIAL | no | PK | |
| | `intake_id` | VARCHAR(200) | no | index `ix_doctor_actions_intake_id`; no FK | |
| | `doctor_id` | VARCHAR(100) | no | — | |
| | `action` | VARCHAR(50) | no | — | `viewed_doctor_report`, `viewed_audit` |
| | `created_at` | DATETIME / TIMESTAMPTZ | no | default now | |

Differences between the two databases: only the type mapping (`DATETIME` ↔ `TIMESTAMP WITH TIME ZONE DEFAULT now()`, `INTEGER` PK ↔ `SERIAL`) and the trigger mechanism: SQLite — `BEFORE UPDATE`/`BEFORE DELETE` triggers `<table>_no_update|_no_delete` raising `<table> is append-only` (8 triggers); PostgreSQL — function `shifa_append_only()` plus row triggers `<table>_append_only` (UPDATE or DELETE) and statement triggers `<table>_no_truncate` (TRUNCATE) (`db.py:113-138`). Append-only tables: `audit_log`, `answer_events`, `context_events`, `doctor_actions` (`db.py:33`). `users`, `sessions`, `intakes` are normal tables. No other indexes beyond the three listed; foreign-key enforcement in SQLite requires `PRAGMA foreign_keys` which the engine does not set (NOT VERIFIED whether FKs are enforced on SQLite).

### 2.2 Phone SQLite (expo-sqlite; `mobile/src/storage/intakeStore.ts:33-57`), also run with Node's SQLite in tests

| Table | Columns | Key / constraint |
|---|---|---|
| `intake_sessions` | `id TEXT`, `content_version TEXT NOT NULL`, `created_at TEXT NOT NULL DEFAULT now` | PK `id` |
| `intake_answers` | `intake_id TEXT`, `question_id TEXT`, `type TEXT`, `state TEXT CHECK IN ('answered','unknown')`, `value_json TEXT`, `clarified INTEGER CHECK IN (0,1)` | PK (`intake_id`, `question_id`) |
| `intake_outbox` | `id INTEGER AUTOINCREMENT`, `intake_id TEXT`, `payload TEXT`, `attempts INTEGER DEFAULT 0` | PK `id` |
| `intake_content` | `version TEXT`, `questions_json TEXT`, `rules_json TEXT` | PK `version` (bundled content only) |
| `intake_context` | `intake_id TEXT`, `payload TEXT` | PK `intake_id` |
| `intake_sync_state` | `intake_id TEXT`, `identity TEXT`, `last_context TEXT` | PK `intake_id` |
| `intake_event_history` | `id INTEGER`, `intake_id TEXT`, `payload TEXT` | PK `id`; triggers `intake_history_no_update`, `intake_history_no_delete` (append-only) |

PRAGMA `journal_mode = WAL`. No secondary indexes. Schema is created with `CREATE TABLE IF NOT EXISTS`; there is no versioned migration (docs/gate-contract.md: "Older saved intakes cannot be resumed under shoulder-2; start a new assessment … No automatic migration is claimed").

## 3. API endpoints (`server/app/api.py`, 9 routes; list confirmed from `/openapi.json` on a running server)

Auth: `Authorization: Bearer <token>`; token → user by `store.user_for_token` (sha256 lookup, expiry check). 401 `NOT_AUTHENTICATED`; wrong role → 403. Request bodies are untyped (`dict[str, Any]` via `Body(...)`), so `/docs` shows no request schema. Error body: `{"detail": {"code", "message"}}`.

| Method + path | Auth / role | Request | Response |
|---|---|---|---|
| `GET /health` | none | — | `{"status":"ok"}` |
| `POST /auth/dev-login` | none, but 404 unless `SHIFA_DEV_LOGIN=1` | `{userId, role: "patient"|"doctor", displayName?}` | `{token, tokenType:"Bearer", expiresAt, user:{id, role, displayName}}`; 409 `ROLE_CONFLICT` if the user exists with another role. Anyone who can reach a dev-login server can become a doctor |
| `GET /auth/me` | any signed-in user | — | `{id, role, displayName}` |
| `POST /sync/answers` | **patient only** (`PATIENT_ONLY` 403) | `{idempotencyKey, intakeId, contentVersion, answer:{questionId,type,value,state,…}}` | `{status:"stored"|"duplicate", idempotencyKey, intakeId, eventSeq, contentVersion, serverTime, answerValid, gate:{verdict,firedRules}}`; 409 `CONTENT_VERSION_MISMATCH` / `IDEMPOTENCY_KEY_REUSED`; 422 `EVENT_MALFORMED`; invalid answers are stored and acknowledged, the gate then fails closed |
| `POST /sync/context` | patient only | `{idempotencyKey, intakeId, contentVersion, context:{regionId, appAnswers, movements}}` | same acknowledgement without `answerValid` |
| `GET /intakes/{id}/gate` | patient (own intake) or doctor | — | `{verdict, firedRules}`; writes an audit row (`cause: gate_read`) |
| `GET /intakes/{id}/report` | patient (own intake) or doctor | — | patient-safe report: `status` `REFER` (RED_FLAG) / `INCOMPLETE` (CLARIFY) / `READY` (SAFE, with `musclesThatMayBeInvolved`, `cluster`, `guidance`); never a condition name, score or differential (`api.py:182-195`) |
| `GET /intakes/{id}/doctor-report` | **doctor only** (`DOCTOR_ONLY` 403) | — | `{audience:"doctor", label, intakeId, facts, gate, differential[], banner, downstream, narrowing, muscleNote, movementsNotUsed, writeUpBy}`; `differential` is `[]` and `downstream:"blocked_by_gate"` unless the gate is SAFE; inserts a `doctor_actions` row |
| `GET /intakes/{id}/audit` | **doctor only** | — | `{intakeId, ruleVersion, gateRuns[], answerHistory[], contextHistory[], doctorActions[]}`; inserts a `doctor_actions` row |

**Where the differential is restricted to doctors:** (a) server: `Depends(doctor)` on `doctor_report` (`api.py:198`) and `audit` (`api.py:258`); the `doctor` dependency is at `api.py:69-72`; the patient report builder has no differential field (`report.py:27-37`); (b) phone: `validPatientReport` rejects any key outside an allow-list (`reports/validation.ts:29`), `authorizedReport` refuses non-doctor roles (`reports/doctorReport.ts:18`), and the doctor screens are under `app/server/doctor/*`; (c) tests: `test_api.py` (access control), `serverReport.test.tsx`, `doctorReport.test.ts`, live check on 2026-10-14 (patient token → 403 on doctor-report and audit). Not enforced: nothing prevents a patient account from being created as `doctor` through dev-login when that flag is on; in production no other sign-up route exists (NOT FOUND: password, OAuth, registration endpoints).

## 4. Thread / state machines as implemented

There is **no persistent thread or conversation entity** in the database (no thread table, no status column on `intakes`). "Thread" exists only as the agent's `thread_id` argument, set to the intake id.

### 4.1 Supervisor agent graph (`server/app/agent.py`, LangGraph; used by `demo.py` and tests only)

States (nodes): `gate`, `escalate`, `safety_question`, `planner`, tools `ask_question`, `ask_movement`, `narrow`, `rank`, `build_report`; `END`.

Transitions: `START → gate`; `gate →` `escalate` if RED_FLAG; `safety_question` if CLARIFY; `END` if a question is pending or a report exists; else `planner`. `escalate → END`; `safety_question → END`; `planner → <chosen tool>` (choice must be in `allowed_tools(state)`, else replaced by `default_pick`); **every tool → gate** (`agent.py:224`). No edge from planner or any tool to END or to the report that bypasses `gate`. `pending.action` outputs: `escalate`, `ask_question` (with `clarification` flag), `unclear`, `ask_movement`, `show_report`.

### 4.2 Phone flow (`mobile/src/flow/intake.ts`, `app/index.tsx`, `gate/SafetyQuestionnaire.tsx`)

`/` → `language` → `login` → `consent` → `home` (tabs) → `report/intro` → `report/fork` (exact | region | unsure) → `report/body` → `report/confirm` → `report/basics` → `report/danger` (SafetyQuestionnaire) → gate: `RED_FLAG → report/urgent` (stop); `CLARIFY → report/reask` (once) → still CLARIFY → `report/unclear` (stop); `SAFE → report/safe` → `report/movement` (live screen: movements + structure-type + discriminator questions; gate and narrowing re-run after each answer; escalates immediately on a red flag) → `report/result` → optional `report/choice` → `report/doctor` | `report/assistant` (both placeholders). `SafeGuard` (`flow/SafeGuard.tsx`) blocks the movement/result routes unless a saved gate result is SAFE. Live narrowing sub-states: `LiveStatus = narrowing | continue | enough | capped`; outcome `pending | muscle | category` (`narrowing/live.ts`).

### 4.3 Server-side gate states
Verdict computed fresh on every sync, read and report call (`store.run_gate`); nothing is cached. Follow-up resolution (`store.reviewed_followups`): a canonical follow-up counts as answered only if an answer event for it arrived after the context snapshot that raised it (`answer_seq_before`).
