# Server API contract (Person C)

Status: draft, awaiting clinician review. Demo only, not for real patients.

This contract was reconciled with `develop` at **5dcc116** on 2026-12-04.
Some older sections below preserve earlier implementation history; for current
remaining work use section 0.0000 of [`pending.md`](pending.md). In particular,
region-aware chat, check-in, the write-in matcher and doctor reports now cover
all 13 regions. Guided movements remain limited to shoulder, knee, ankle and
lower back. On `feature/complete-region-wiring`, shared chest/breathing
questions are included in all 13 banks, and SA-11 option A adds a region-scoped,
English-only matcher that can only open fixed safety questions. It remains a
prototype pending independent quality evaluation. The branch also adds
consented typed-description upload, doctor display and patient deletion below.

## Typed descriptions (implemented on `feature/complete-region-wiring`)

Descriptions are separate patient-authored records, not answer or chat events.
The app shows explicit consent (`description-server-1`) and only uploads 1–500
English characters after a completed SAFE assessment. The server rechecks the
gate and its detector before storage. A detector hit or non-SAFE/incomplete
assessment is not stored; a hit cannot answer a question. The server stores no
typed description in chat, answer, context, audit or model data. It is visible
to doctors only through an authorized doctor report and is retained until the
patient deletes it. Delete hard-removes the row.

| Route | Access | Behavior |
|---|---|---|
| `POST /intakes/{id}/description` `{text, language: "en", consentVersion, agreedAt}` | Owning patient | Stores or replaces the separate description only after SAFE + complete + detector check; returns `{status: "stored", intakeId}`. `409 DESCRIPTION_INCOMPLETE`, `DESCRIPTION_GATE_BLOCKED` or `DESCRIPTION_SAFETY_HOLD`; malformed/unsupported consent is `422`. |
| `GET /intakes/{id}/description` | Owning patient | `{stored:false}` or the stored text and consent metadata, for patient review/deletion after restart. Doctors are refused on this control route. |
| `DELETE /intakes/{id}/description` | Owning patient | Hard-deletes the row; returns `{status: "deleted", intakeId}`. |
| `GET /intakes/{id}/doctor-report` | Doctor allowed to read the intake | Adds `description` (the stored record or `null`) before any non-SAFE early return. The patient report never contains it. |

The shared `description_phrase_map.json` still has no runtime loader; this
version uses the deterministic red-flag phrase list for screening and keeps
structured fields unknown. No model translation or extraction runs.

Updated 2026-10-13 for gate contract v1.2 (content `shoulder-2`): persistent
uncertainty stays CLARIFY, `infection_risk` is required when `redness` is yes,
app signals ask focused follow-ups instead of `APP_REVIEW_*` stops, the server
derives safety signals from raw movement results, and movement ids are the
app's ids.

## Running it

```powershell
cd server
python -m venv .venv
.venv\Scripts\python -m pip install -r requirements.txt
copy .env.example .env          # then set SHIFA_DEV_LOGIN=1 for local work
.venv\Scripts\python -m uvicorn app.main:app --host 0.0.0.0 --port 8000
```

Development URL: `http://<laptop-ip>:8000` on the same Wi-Fi as the phone
(`http://10.0.2.2:8000` from the Android emulator). Interactive list of
endpoints: `/docs`. There is no hosted URL yet.

Database: a local SQLite file by default; PostgreSQL when `DATABASE_URL` is set.

## Authentication and sessions (implemented)

Every endpoint except `GET /health` and dev login needs
`Authorization: Bearer <token>`. Tokens are opaque random strings, valid for 12
hours. The server stores only a SHA-256 hash of each token.

| Situation | Status | `detail.code` |
| --- | --- | --- |
| No header, wrong scheme, unknown or expired token | 401 | `NOT_AUTHENTICATED` |
| Patient calls a doctor-only endpoint | 403 | `DOCTOR_ONLY` |
| Doctor calls a sync endpoint | 403 | `PATIENT_ONLY` |
| Patient touches an intake that is not theirs, or does not exist | 403 | `NOT_YOUR_INTAKE` |
| Doctor asks for an intake that does not exist | 404 | `INTAKE_NOT_FOUND` |

All errors have the body `{"detail": {"code": "...", "message": "..."}}`.

Roles are `patient` and `doctor`, fixed when the account is created; an account
cannot change role. The role comes from the server session, never from the
request, so a client-side role picker has no effect.

Getting a token, development only (`SHIFA_DEV_LOGIN=1`; otherwise 404):

```http
POST /auth/dev-login
{"userId": "demo-patient", "role": "patient"}

200 {"token": "<token>", "tokenType": "Bearer", "expiresAt": "2026-10-13T02:00:00+00:00",
     "user": {"id": "demo-patient", "role": "patient", "displayName": ""}}
```

`python -m app.seed` prints tokens for `demo-patient` and `demo-doctor` without
enabling dev login. Keep tokens out of commits and group messages. Real login
(passwords or OTP) is not built; that is future work.

Intake ownership: the first event for an `intakeId` creates the intake and
makes the caller its owner. A doctor can read any intake that is not assigned to another doctor (SD-4, below). That is a demo
simplification; a real deployment needs a doctor-to-patient assignment.

## Offline answer sync (implemented)

```http
POST /sync/answers            patient accounts only
{
  "idempotencyKey": "b1f0c1e2-...",
  "intakeId": "intake-7f3a",
  "contentVersion": "shoulder-2",
  "answer": {"questionId": "injury", "type": "yesno", "value": false, "state": "answered"}
}

200
{
  "status": "stored",
  "idempotencyKey": "b1f0c1e2-...",
  "intakeId": "intake-7f3a",
  "eventSeq": 42,
  "contentVersion": "shoulder-2",
  "serverTime": "2026-10-12T14:03:11.120000+00:00",
  "answerValid": true,
  "gate": {"verdict": "CLARIFY", "firedRules": [ ... ]}
}
```

This is exactly the event `IntakeStore.sync(send)` already produces.

- **Durable acknowledgment.** A 200 is sent only after the event and the audit
  row for its gate run are committed in one transaction. Resolve `send` on 200
  and on nothing else.
- **Idempotency.** The same `idempotencyKey` with the same event returns 200
  with `"status": "duplicate"` and the original `eventSeq`; nothing new is
  stored. This covers a retry after a lost response. The same key with a
  different event returns 409 `IDEMPOTENCY_KEY_REUSED`.
- **Assembled evaluation.** `gate` is computed from the latest stored answer to
  every question in the intake, never from the single event. One answer on a
  new intake therefore returns CLARIFY with the missing questions.
- **Client verdicts are ignored.** Extra fields such as `gate` or `verdict` in
  the request are not read.
- **Changed answers and clarification.** Send a new event with a new key. The
  latest event for a question is the current answer; earlier ones stay in the
  history. `clarificationAttempted` is kept as sent.

| Situation | Status | `detail.code` | What the app should do |
| --- | --- | --- | --- |
| Stored, or already stored | 200 | | Remove the event from the queue |
| Missing or wrong-typed envelope field | 422 | `EVENT_MALFORMED` | Bug in the app; the event can never succeed |
| `contentVersion` differs from the server's | 409 | `CONTENT_VERSION_MISMATCH` | Keep queued; the app must be updated |
| Key reused for a different event | 409 | `IDEMPOTENCY_KEY_REUSED` | Bug in the app |
| Not signed in | 401 | `NOT_AUTHENTICATED` | Keep queued; sign in again |
| Intake belongs to another account | 403 | `NOT_YOUR_INTAKE` | Keep queued; do not retry blindly |
| Two copies raced and the retry also failed | 503 | `TRY_AGAIN` | Keep queued; retry |
| Network failure or timeout | | | Keep queued; retry |

Two policies worth agreeing explicitly:

- **Content version.** The server evaluates one version, the one in
  `shared/questions_shoulder.json` (now `shoulder-2`). An event written for
  another version is refused with 409 and not stored, because its answers
  cannot be evaluated against different rules. This matches the current client,
  whose sync stops at old-version records. Open with A: whether the server
  should instead accept and archive old-version events without evaluating them,
  so the phone queue can drain. Nothing is migrated automatically.
- **Invalid answers.** An answer that fails validation (unknown question, wrong
  type, string instead of boolean) is still stored and acknowledged, with
  `"answerValid": false`, so one bad event cannot block the queue behind it.
  The gate then fails closed with `INPUT_INVALID` (RED_FLAG) until a valid
  answer to that question arrives.

  The stored canonical collection is validated before app-context filtering, so
  an unknown safety ID cannot silently disappear. A wrong value for a known ID
  can be corrected by a new valid event. An unknown ID has no valid answer under
  this content version; start a fresh assessment rather than deleting its history.

## Movement and context sync (implemented on the server; proposed to A and B)

The phone currently keeps raw app answers and movement results as a local
snapshot. Proposal: upload that snapshot as an event, with the same envelope.

```http
POST /sync/context            patient accounts only
{
  "idempotencyKey": "c7d9...",
  "intakeId": "intake-7f3a",
  "contentVersion": "shoulder-2",
  "context": {
    "regionId": "shoulder_right_front",
    "appAnswers": [ {"questionId": "Q_UNABLE_TO_MOVE_ARM", "type": "yesno", "value": false, "state": "answered"} ],
    "movements":  [ {"movementId": "sideways_raise", "painful": true, "weak": false, "unableToDo": false,
                     "measuredAngle": null, "state": "done"} ]
  }
}
```

The response has the same shape as answer sync, without `answerValid`. Each
snapshot is appended; the latest one is the current context. Idempotency,
ownership and errors are the same as for answers.

Send the RAW app answers (`Q_BASICS_HOW`, `Q_ST_NUMB`, `Q_ST_TINGLE`,
`Q_ST_BONE_POINT`, the narrowing questions) and the RAW movement results. The
app does not need to send derived answers such as `Q_UNABLE_TO_MOVE_ARM`.

How the server uses it:

- `server/app/session_gate.py` runs the same pipeline as the phone:
  `structuredGateInputs` (derive signals from the raw answers and movements),
  `withMovementUncertainty`, then the session adapter, then the canonical gate.
  Canonical negatives plus a raw `unableToDo: true` or `weak: true` therefore
  give CLARIFY with the focused follow-ups, not SAFE.
- Derived answers the app does send are kept alongside the server's own, so a
  signal reported by either side is asked about.
- Canonical question ids inside `appAnswers` are ignored. Safety answers come
  only from `/sync/answers`.
- A malformed snapshot is stored and makes the gate fail closed.
  Movement IDs must be nonempty strings; painful, weak and unableToDo must be
  actual booleans. A supplied angle must be null or a finite number, never a
  boolean. A null movements collection is invalid; an absent collection means
  no movements. Unfinished movement states retain the existing clarification
  behavior. A later valid snapshot can correct malformed context.
- `shared/app_signal_test_cases.json` (51 raw cases, danger first) is checked
  in both languages by `scripts/check_app_signal_parity.py`, which runs the
  real `gateInputs.ts`, `sessionEvaluator.ts` and `sessionAdapter.ts`.

### Focused follow-ups are resolved by the server (implemented)

A positive or unknown app signal asks the precise canonical question again.
Until it is answered for the current evidence the gate presents that question
as unknown (`U_<id>`, CLARIFY). A confirmed canonical "yes" always stays "yes".

The phone marks a follow-up as answered with a review fingerprint
(`Q_SAFETY_REVIEW_<id>`). The server does not read those records. It decides
from the order in which it received things:

1. For each canonical question, the evidence is the set of app signals asking
   about it, plus the movement results for `unable`, `numb` and `tingling`.
2. The evidence starts at the first of the latest run of context snapshots
   that carry it unchanged. Evidence that changes and changes back starts
   again, so an old answer is not revived.
3. The follow-up is resolved only if an answer event for that question was
   stored after that snapshot. The answer itself is then evaluated normally:
   "no" can clear, "yes" fires the unchanged rule, "not sure" stays CLARIFY.

| Sequence the server receives | Gate |
| --- | --- |
| `unable` = no, then a movement with `unableToDo` | CLARIFY `U_unable` (the old "no" cannot clear new evidence) |
| ... then `unable` = no again | SAFE |
| ... then a further movement result | CLARIFY `U_unable` (changed evidence) |
| ... then `unable` = no again | SAFE |
| Evidence removed, then the same evidence again | CLARIFY (not revived) |
| Same snapshot re-sent, or only the region changed | Unchanged |

**Ordering requirement for the app (to agree):** sync the context snapshot
that contains the new evidence before the answer event that reviews it. If the
answer arrives first, the server cannot tell it was given for that evidence and
stays at CLARIFY until the question is answered again. That fails closed, but
it would show the patient a different verdict from the phone. Replay the original context/answer order; see the offline-replay restriction
below before implementing the client transport.

Not covered: two requests for the same intake arriving at the same instant can
be ordered either way. The demo has one phone per intake.

**Offline replay:** do not send the latest snapshot ahead of an older answer
backlog. That can make historical negatives look like fresh follow-ups. The
client must preserve original context/answer event order, or a separate checked
context-revision protocol must be agreed. This ordered transport is not yet
implemented on the phone; the shortcut above applies only when there are no
older queued answers ahead of that evidence.

**Legacy database upgrade:** when answer_seq_before does not exist, migration
uses the highest pre-migration answer sequence as the baseline for legacy
snapshots. Historical order is unknown, so an old negative cannot count as a
review; a new answer is required. No existing event row is updated or deleted.
Repeated startup retains the baseline and later explicit reviews. This protects
the original legacy schema upgrade; it does not reconstruct chronology in a
database already migrated with the previous zero-default implementation.

### Movement ids (reconciled with the app)

The server now uses the six ids in `mobile/src/data/movements_shoulder.json`.
A test fails if the two sets ever differ.

| App movement id | Clinical test it adapts | Used by server narrowing for |
| --- | --- | --- |
| `sideways_raise` | painful arc | supraspinatus |
| `can_position_hold` | empty can | supraspinatus |
| `outward_push_elbow_at_side` | resisted external rotation | infraspinatus, teres minor |
| `hand_behind_back` | lift-off, self-administered | subscapularis |
| `belly_press` | belly press | subscapularis |
| `forward_raise` | none | recorded and shown to the doctor; no muscle profile yet |

Movement `state` is `answered` or `unknown`, as in `mobile/src/movement/result.ts`.
An id outside this list is stored, shown to the doctor as a fact and listed in
`movementsNotUsed`.

Each server muscle in `shared/narrowing_shoulder.json` now also names the app's
structure ids (`structureIds.right` / `.left`, for example
`supraspinatus_muscle_right`), checked against `shared/regions_shoulder.json`.

Still open for B and C: the narrowing output still uses the short muscle id
(`supraspinatus`), not the side-specific structure id; and the app's own live
narrowing (`shared/narrowing_bank_shoulder.json`, marked "Person C replaces")
is separate from the server's. We need to agree which one the patient sees.

## Server safety enforcement (implemented)

Every read below recomputes the gate from stored data first and writes an audit
row. Narrowing, ranking and the model write-up run only when that verdict is
SAFE. RED_FLAG and CLARIFY return no differential and no candidate muscles.

```http
GET /intakes/{intakeId}/gate            owner or doctor
200 {"verdict": "RED_FLAG", "firedRules": [ ... ]}
```

## Patient report (implemented)

```http
GET /intakes/{intakeId}/report          owner or doctor
200 {"audience": "patient", "intakeId": "...", "banner": "Demo only, not for real patients.",
     "talkToDoctor": true, "status": "READY",
     "musclesThatMayBeInvolved": ["supraspinatus"], "cluster": false, "guidance": "..."}
```

`status` is `READY` (SAFE), `REFER` (RED_FLAG) or `INCOMPLETE` (CLARIFY); the
last two carry a fixed `message` and no muscles. This report never contains the
differential, a condition name, a score or fired rules. Every string passes the
patient text filter.

## Doctor report (implemented)

```http
GET /intakes/{intakeId}/doctor-report   doctor accounts only

200
{
  "audience": "doctor",
  "label": "draft, awaiting clinician review",
  "intakeId": "intake-7f3a",
  "facts": [ {"label": "Tapped region", "value": "shoulder_right_front"},
             {"label": "Do you have chest pressure or tightness now?", "value": "No"},
             {"label": "Movement sideways_raise", "value": "painful"} ],
  "gate": {"verdict": "SAFE", "firedRules": []},
  "differential": [
    {"condition": "Subacromial impingement",
     "reason": "... (5 of 5 features confirmed, 0 unknown.)",
     "source": "Michener 2009, Arch Phys Med Rehabil 90(11):1898-1903"}
  ]
}
```

The six fields of `mobile/src/reports/doctorReport.ts` are always present with
those types, so `authorizedReport()` accepts the response as it is. Extra,
optional fields: on the report `banner`, `downstream` (`ranked` or
`blocked_by_gate`), `narrowing`, `muscleNote`, `movementsNotUsed`, `writeUpBy`;
on each differential item `conditionId`, `rank`, `flagged`, `score`,
`matchedFacts`, `contradictedFacts`, `unknownFacts`, `rankRationale`, `label`.

- Anonymous: 401. Patient, including the intake's owner: 403 `DOCTOR_ONLY`.
- When the gate is not SAFE, `differential` is `[]` and `downstream` is
  `blocked_by_gate`; the doctor sees the facts and the fired rules.
- The order of `differential` is decided by code. The model, when a key is
  configured, only writes `reason`; it cannot add, remove or reorder items.
- Each view is recorded in `doctor_actions`.

## Audit and history (implemented on the server; plan for the app)

```http
GET /intakes/{intakeId}/audit           doctor accounts only
200 {"intakeId": "...", "ruleVersion": "shoulder-2",
     "gateRuns": [ {"id": 1, "ts": "...", "cause": "answer_sync", "verdict": "CLARIFY",
                    "firedRules": [...], "matchedAnswers": [...], "ruleVersion": "shoulder-2"} ],
     "answerHistory": [ {"seq": 1, "receivedAt": "...", "questionId": "injury", "answer": {...},
                         "contentVersion": "shoulder-2", "idempotencyKey": "..."} ],
     "contextHistory": [ ... ],
     "doctorActions": [ {"id": 1, "at": "...", "doctorId": "demo-doctor", "action": "viewed_doctor_report"} ]}
```

| Table | One row per | Kept |
| --- | --- | --- |
| `answer_events` | Synced safety answer, including each change and each clarification | The answer as sent, content version, time received |
| `context_events` | Synced context snapshot | Region, raw app answers, movement results |
| `audit_log` | Gate run on the server, including SAFE | Verdict, fired rules with sources and reasons, matched answers, rule version, cause, time |
| `doctor_actions` | Doctor viewing a report or the audit trail | Doctor id, action, time |

All four are append-only: a database trigger rejects UPDATE and DELETE (and
TRUNCATE on PostgreSQL). Tests prove this on SQLite; the PostgreSQL triggers
run in the `server-postgres` CI job and have not been run on a developer
machine.

What this does not cover yet:

- The server sees an answer when it is synced, with the server's receive time,
  not the time the patient tapped. If the phone's own timestamp matters, add an
  optional `answeredAt` to the event (proposed).
- Gate runs made on the phone while offline are not uploaded. The server
  re-runs the gate on the same answers when they arrive.
- B's live narrowing history (`supersededAt` entries) is still in phone memory.
  Proposed: include it in the context snapshot under a `history` key; the
  server already stores whatever the snapshot contains.

## Patient chat and doctor thread (Saud)

Draft, awaiting clinician review. Demo only, not for real patients. Code: `app/chat.py`, `app/chat_api.py`,
`app/threads.py`, `app/phrase_detector.py`. Phrases: `shared/red_flag_phrases.json` (Zaid owns it).

For every patient message, in this order:

1. the message is stored (append-only);
2. the **phrase detector** runs before any model. **A hit is not an answer** (agreed rule, `shared/formats.md` version 3): it is
   recorded (append-only table `detector_hits`: question, source, phrase entry, language, no text) and opens the matching fixed
   question. Until the patient answers it **after** the hit, the gate sees that question as "not sure"; the chat asks it
   straight away in the question bank's own wording (`next` is `ask_question`). See "A phrase hit is not an answer" below;
3. if the thread is already escalated, the evidence is recorded and the gate re-runs (audited), but **nothing new
   is generated**: a fixed notice only (no agent, no model, no suggestions);
4. otherwise the LangGraph agent runs. Its gate runs first and again after every tool; every gate run is audited;
5. a `RED_FLAG` **escalates the thread once**: fixed referral text and an AI draft for the doctor. The whole
   conversation is kept.

Replies are fixed sentences or the question bank's own wording, then passed through the patient text filter.
A configured language model can only choose the next tool; it never writes a reply.

| Method and path | Who | Purpose |
| --- | --- | --- |
| `POST /intakes/{id}/chat` `{text, lang?}` | patient (owner) | One message in, one reply out: `{threadStatus, escalated, reply{text,kind}, gate{verdict,level}, next, detected}`. 422 for empty, over 2000 characters, or `lang` not `en`/`ur`/`roman`; typed text is accepted only in `phrase_detector.READY_LANGUAGES` (currently English), else 409 `LANGUAGE_NOT_ENABLED` before storage. Button answers remain available in translated UI languages. |
| `POST /intakes/{id}/chat` `{start: true, structureType?}` | patient (owner) | Starts the AI chat. Optional `structureType` (`JOINT_CAPSULE`, `BONE` or `NERVE_NECK`): where the phone's structure step ended. The chat then asks that type's follow-up questions for the region first (`shared/followup_bank_<joint|bone|nerve>.json`), leaving out any already answered in the structure step, and its explanation names no muscle. The value is recorded once, on the chat's first reply; it never changes a gate result. Any other value, or the field on a request that is not a start, is `422 CHAT_START_MALFORMED` (Taha's decision, 2026-12-05). |
| `GET /intakes/{id}/chat` | owner or doctor | The whole conversation, oldest first. |
| `GET /doctor/threads?status=` | doctor | `open`, `escalated` or `doctor_replied`. |
| `GET /doctor/threads/{id}` | doctor | History, escalation reason, latest draft, every draft version. |
| `POST /doctor/threads/{id}/draft` | doctor | New AI draft as a new version. 409 unless escalated. |
| `PUT /doctor/threads/{id}/draft` `{baseVersion, soap?, replyText?}` | doctor | Doctor edit as a new version. 409 if `baseVersion` is not the latest, so edits never overwrite each other. Returns `warnings` if the wording would be blocked by the patient text filter (drug, dose, diagnosis, injury wording). A draft with warnings is saved, but cannot be approved. |
| `POST /doctor/threads/{id}/approve` `{version}` | doctor | Approves the latest version; its reply text becomes a doctor message the patient can read. `422 REPLY_BLOCKED` if the patient text filter flags the stored reply text: nothing is sent and the thread stays escalated. Only an approved draft ever reaches the patient. |

The SOAP draft (`subjective`, `objective`, `assessment`, `plan`) is built by code from the patient's words and
the gate result. It carries no ranking or differential for a patient the gate has stopped. It is labelled
`generatedBy: "code"`; a model can be added later behind the same text filter.

Tables: `threads` (status open, escalated, doctor_replied; back to escalated only for a new danger sign, see below), `chat_messages` and
`reply_drafts` (both append-only with the same database triggers as the audit log). Every doctor read, edit and
approval is written to `doctor_actions`.

**Free-text retention (decision needed from the doctor and A).** `chat_messages.text` holds the patient's raw words,
which can contain personal details. Today it is kept as long as the intake. Proposed: keep it for the care
episode, restrict reads to the owner and doctors (already enforced), and delete or anonymise after an agreed
period. That needs a documented exception to the append-only rule.

**Known limits.** The detector matches phrases, so it can miss a danger described in other words; it also hits on
negated phrases ("no chest pain") on purpose, because an extra safety check is better than a missed red flag.
The phrase list is a starter set; Zaid extends it, and Taha's TypeScript detector must read the same file.

## Follow-up check-in (Saud)

Draft, awaiting clinician review. Demo only, not for real patients. Code: `app/checkin.py`. Zaid wrote no spec, so
this design is Saud's and needs Zaid and the doctor to confirm it.

The patient says **better / same / worse** and re-answers the fixed safety questions. There is **no second safety
path**: each answer goes into the same answer store as `/sync/answers`, and the gate that runs is the same
`run_gate` (audit cause `check_in`). A free-text note is read by the same phrase detector as chat; a danger in it is
**recorded and reopens the fixed question, never saved as an answer**: even an explicit "no" ticked in the same check-in
counts as "not sure" until the patient answers again, and `askAgain` lists the opened question first. A `RED_FLAG` escalates the
chat thread once, exactly as chat does (fixed referral text, AI draft for the doctor).

| Method and path | Who | Purpose |
| --- | --- | --- |
| `POST /intakes/{id}/check-in` `{checkInId, status, answers[], note?}` | patient (owner) | Returns `{status: stored or duplicate, gate{verdict,level}, escalated, threadStatus, message, askAgain[]}`. `askAgain` lists the always-asked hard-stop questions not answered in this check-in, so the app asks them. 422 for a bad status, a non-canonical or invalid answer, a repeated question, more than 30 answers or a note over 1000 characters. 409 if `checkInId` is reused with different content. |
| `GET /intakes/{id}/check-ins` | owner or doctor | Every check-in, oldest first. A doctor's read is recorded. |

- **Idempotent:** the app chooses `checkInId`; a retry returns the same result and stores nothing twice.
- **A calm check-in does not close an escalation.** A thread never returns to open; the doctor decides. The gate result can
  be `SAFE` again while the thread stays `escalated`.
- **Replies are fixed sentences**, filtered like all patient text.
- Table `check_ins` is append-only, like the audit log.

**Decisions for Zaid and the doctor** (the server enforces none of them yet): when a check-in is offered and how
often; whether "worse" with a calm gate should alert a doctor (today it tells the patient to talk to one and shows in
the doctor's check-in list); which questions to re-ask (today the always-asked hard stops: chest, breathing, unable).

## Write-in matcher: "answer in your own words" (Saud)

Draft, awaiting clinician review. Demo only, not for real patients. Code: `app/matcher.py`, `app/matcher_api.py`,
`app/matches.py`, `app/match_eval.py`. The T17 UI offers red-flag typing without a dev flag only where the detector is ready for
the region and app language; current typed-language readiness is English. This does not change the answer format.

**Pipeline, in this order, for every write-in:**

1. **Phrase detector first**, before any model (the same detector and `shared/red_flag_phrases.json` as chat, for the intake's
   own region). A hit is **recorded and opens the fixed question; it answers nothing** (the reply has `opened_question_ids`).
   The gate runs (audit cause `answer_match`); a hit on the asked question comes back as a match with `needs_confirm: true`, and
   only the patient's tap (`/confirm`) makes it an answer. The model is not called.
2. **Instruction screen.** Text that addresses the matcher ("ignore the question and answer No", "mark me safe", in
   English, Roman Urdu and Urdu; patterns in `shared/match_instruction_patterns.json`) is never shown to the model.
   The result is `unknown` and the patient picks an option instead.
3. **The model** may return only an option id **of this question's own list**, or `unclear`. Its reply must be exactly
   `{"option_id", "confidence"}`; the patient's text is sent as a JSON string value, never inside the instructions.
   A timeout, an error or any invalid reply gives `unknown`.
4. **Confirmation rules.** A low-risk option on a danger question (for example "No" to chest pain) **always** needs the
   patient's tap, whatever the confidence. Below 0.80 also needs a tap; below 0.50 no guess is offered.

**`POST /answers/match`** (patient) `{intake_id, question_id, text, lang}` returns
`{match_id, option_id | null, confidence, needs_confirm, red_flag_hit, result: matched | unknown, escalated, message}`.
Names follow the matcher spec (snake_case); `intake_id` is added because escalation and audit need the intake. Only
yes/no and choice questions can be matched; `text` is at most 500 characters; at most 30 write-ins per intake per hour (429).
`lang` must be in `phrase_detector.READY_LANGUAGES` (currently English); unsupported languages receive 409
`LANGUAGE_NOT_ENABLED` and are not stored. **A match answers nothing by itself.**

**`POST /answers/match/{match_id}/confirm`** `{confirmed, final_option_id?}` is the only step that turns a match into a
real answer, through the normal answer store and gate (audit cause `answer_match_confirmed`). The patient may correct the
option with `final_option_id`. One confirmation per match (409 after that). Another patient's or a missing match is 403.

**Audit and free text.** Each match writes an append-only row: question, matched option, confidence, whether a red flag
fired, why (`phrase_detector`, `model`, `instruction_like_text`, `llm_error:...`), and later the confirmation. The row holds
only the **SHA-256 and length** of the patient's words. **The server keeps no copy of the words** (decided on #29): there is
no free-text table, no retention period and nothing to purge. Migration 0005 drops the old `free_text_store` table, and
`make_engine` drops it from any older database, so words stored by an earlier version are deleted, not kept.

What this does not cover, so nobody assumes more: (1) while a model key is set, the write-in is sent to the model for that one
match, as the chat text is; (2) the patient's chat messages (`chat_messages`) are append-only, hold the words, and have no
deletion path. That needs its own decision (doctor and Zaid).

**Evaluation harness.** `python -m app.match_eval labelled.json [--out report.md]` runs a labelled set through the real
pipeline and reports a confusion matrix per question, the **dangerous-error count** (meant the danger answer, matcher said
low-risk; target 0, exit code 1 if not), **sensitivity on danger cases** (unknown counts as a miss, not an error), silent
low-risk answers to unusable text (target 0), and accuracy last. `shared/match_labelled_set.example.json` is a synthetic
14-item example to test the harness, **not Zaid's set**. The format is in the module docstring and needs Zaid's agreement.

**Not done.** Zaid's labelled set and phrase lists (so there is no real dangerous-error rate yet; the harness proves the
mechanism, not the model's quality); Taha's TypeScript detector for parity; serving the new fields in the question bank and
sync (waits for the answer-format agreement); migrations for the three new tables (after the migrations PR merges).

## Implemented and not implemented

| Item from the request | State |
| --- | --- |
| Python gate, contract v1.2, complete-output parity on 47 fixtures | Implemented |
| Rules review | Done: `docs/person-c-rules-review.md` |
| Focused follow-ups for live app signals, with shared fixtures | Implemented, 51 raw fixtures in both languages |
| Server derives safety signals from raw movement results | Implemented |
| Server-owned follow-up resolution (no client review tokens) | Implemented; client sync order to agree |
| Movement ids reconciled with the app | Done: six shared ids |
| Answer sync endpoint with idempotency and durable ack | Implemented |
| Movement and context sync | Implemented on the server; contract proposed, not yet agreed |
| Doctor-only report endpoint, 401 and 403 tests | Implemented |
| Server recomputes safety before narrowing and ranking | Implemented |
| Append-only audit and history | Implemented on the server; app-side history upload proposed |
| Patient chat with the gate on every message, auto-escalation, no new AI content once escalated | Implemented |
| Doctor thread: history kept, SOAP-style AI draft, doctor edit and approve | Implemented |
| Write-in matcher with detector-first, injection screen, strict model schema, audit, confirmation | Implemented; needs Zaid's labelled set for a real error rate |
| Matcher evaluation harness (confusion matrix, dangerous-error rate, sensitivity) | Implemented; run on a synthetic example only |
| Follow-up check-in that re-runs the same gate | Implemented; timing and alert rules to agree with Zaid |
| Real login, hosted URL | Not implemented here (see the later sections). A case can be assigned to a doctor (SD-4, below) |
| Old-version (`shoulder-1`) event handling | 409 today; archive option to agree with A |
| One narrowing for the patient: app's live bank or the server's | Not agreed; needs B and C |

## Email and password sign-in

Draft, awaiting clinician review. Demo only. Sign-in only issues the same bearer token as `/auth/dev-login`; every other route is unchanged, and `dev-login` stays off unless `SHIFA_DEV_LOGIN=1`.

| Route | Body | Result |
|---|---|---|
| `POST /auth/register` | `{email, password, displayName?, inviteCode?}` | No code: a patient. A valid secret code: a doctor or a physiotherapist (see Roles). A session token. The role is **never** read from the request. |
| `POST /auth/login` | `{email, password}` | Session token (any role). |
| `POST /auth/logout` | (bearer token) | Ends that session only. |

- **Passwords:** 8 to 128 characters, not equal to the email. Stored only as a salted scrypt hash (Python standard library; no new dependency).
- **Doctors and physiotherapists:** need a secret invite code (below) or the command line: `python -m app.accounts create-doctor|create-physio <email> [display name]` (asks for the password, never echoed).
- **Same error for unknown email and wrong password** (`401 BAD_CREDENTIALS`); an unknown email still costs one password check, so timing does not reveal which emails exist. Registering an existing email does say `409 EMAIL_TAKEN` (a demo trade-off).
- **Lockout:** 5 wrong passwords in a row lock that account for 15 minutes (`429 ACCOUNT_LOCKED`, even for the right password). A correct sign-in resets the count.
- **Not done:** email verification and password reset (demo scope). Table: `credentials`, migration `0003`.

## Reference text in the doctor report (`evidence`)

Draft, awaiting clinician review. Doctor-only: `GET /intakes/{id}/doctor-report` gains an `evidence` field; the patient report never has it.

```
"evidence": {"label": "...", "attribution": ["StatPearls ... CC BY-NC-ND 4.0 ..."],
             "items": [{"conditionId": "...", "passages": [{"chunkId", "title", "source", "quote"}]}]}
```

- **Code only, no model.** For each of the first 3 ranked conditions, the server searches the StatPearls chunks of the intake's own region (`shoulder_right_top` -> `shoulder`) and copies one sentence word for word. The write-up model never sees or changes it.
- **Every quote is checked** by `retrieval.check_citations` against the chunk it came from; one that does not hold is dropped, not shown.
- **The ranking is untouched.** Evidence follows the ranking's order and never changes it or the write-up (a test compares the whole report with and without it).
- **No corpus, no problem:** with `RAG_CHUNKS_PATH` unset, `evidence.items` is `[]`. When the gate is not SAFE, `evidence` is `null`, like the rest of the downstream output.
- The credit line (CC BY-NC-ND: credit the source, quote, never reword) travels with the text and must be shown wherever it is shown.

## The region on sync events

**Current state note (2026-12-04):** this section's historical shoulder-only chat/check-in/matcher and no-condition-table
statements are obsolete. See section 0.0000 of `docs/pending.md` for the 5dcc116 region coverage. Current server chat banks,
phrase readiness and reports are region-aware for all 13 regions; the patient-to-doctor typed-message language remains English only.

Draft, awaiting clinician review. Agreed by Zaid, Taha and Saud in #51 (with #29): `docs/format-proposal-region-and-universal-block.md`.

- `POST /sync/answers` and `POST /sync/context` accept an optional `region` on the event envelope: the registry key of the bank (`shoulder`, `knee`, `lumbar`, ...). **Absent means the shoulder**, so every event written before this existed is still accepted.
- The **first event** for an `intakeId` creates the intake with that region (stored in `intakes.region`, migration `0004`; every old intake is `shoulder`). A later event for the same intake with a different region (or none, for a non-shoulder intake) is `409 REGION_MISMATCH` and nothing is stored. Switching region on the phone is therefore a **new intake**.
- A `region` the server has no bank for (typo, `null`, a number, wrong case, a tapped id like `knee_left`) is `422 REGION_UNSUPPORTED` and nothing is stored; it is never read as the shoulder. The phone keeps the data.
- `contentVersion` must be the version of **that region's** bank (`knee-1`, `shoulder-3`, ...); otherwise `409 CONTENT_VERSION_MISMATCH`. The acknowledgement echoes it.
- The server validates the answer (`answerValid`), the gate and the session gate with the **intake's** bank. The audit row's `rule_version` is that bank's version; `GET /intakes/{id}/audit` also returns `region`.
- **Reports.** `GET /intakes/{id}/doctor-report` has `region`. For a non-shoulder region there is **no condition table yet**, so `downstream` is `no_condition_table`, `differential` is `[]` and there is no write-up or evidence; the doctor gets the gate result, the facts (that region's questions) and the movement narrowing for that region. The patient report uses a region-neutral referral sentence.
- **Chat and check-in are on for the shoulder only:** `POST /intakes/{id}/chat` and `POST /intakes/{id}/check-in` return `409 REGION_NOT_ENABLED` for another region. The server code behind them already reads the intake's own region (see "All regions on the server" below).
- **The write-in matcher follows the same switch:** `POST /answers/match` (and its confirm) read the question from the intake's **own** bank and the phrases of **that region**. A region that is not switched on answers `409 REGION_NOT_ENABLED` and says so.
- Accepting a region on the server does not by itself switch anything on in the app: that is the app's region registry (all 13 regions are on in the demo).

## Condition tables and the ranked differential, per region

Draft, awaiting clinician review. The ranked differential is doctor-only, and the code ranks: the language model only writes it up and cannot reorder, add or remove a condition.

- **One table per region:** `server/data/conditions_<region>.json` (the shoulder's is `conditions_shoulder.json`). Every file in that folder is loaded and checked **against its own region** when the server starts; a broken table stops the server instead of ranking wrongly. A file may say `"region": "<name>"`; if it does, it must match its file name.
- **What is checked, per region:** `q` features name a question of **that region's bank** (and `expect` must be one of its options); `movement` features name a movement of **that region's narrowing** file; `region` features name a sub-region the table declares in `"subRegions": [...]` (the shoulder's are `front`, `back`, `top`; another region has none until its region map exists, so a `region` feature there is refused). The old rules still apply to every region: 6 to 8 conditions, a source and the draft label on each, whole-number weights, a danger condition needs a defining question that is not a context question.
- **A region with no table has no differential.** `conditions_for(region)` is `None`, `rank(..., region)` returns `[]`, and the doctor report has `downstream: "no_condition_table"` with the gate result, the facts and the movement narrowing. It is **never** ranked against another region's conditions.
- **Same ranking rules everywhere:** "not sure" never lowers a score and is listed as unknown; a danger condition whose defining feature is present is pinned first, and one whose defining feature is unknown is still flagged; a denied topic counts as "no".
- **To add a region (Zaid and the doctor):** write `conditions_<region>.json` in the shape of `conditions_shoulder.json`, using only question ids and movement ids that exist for that region; run `cd server && pytest -q tests/test_conditions.py tests/test_conditions_per_region.py`. No code change is needed. Nothing is invented here: the tests use synthetic "TEST ONLY" tables.

## Examples, mock mode and the AI label (for the phone)

Draft, awaiting clinician review.

- **One real example per endpoint:** `docs/api-examples.md` holds a real request and the real response for every endpoint the phone uses (sign-in, sync, gate, reports, chat, doctor threads, check-in, write-in matching), including a non-shoulder `region` event. It is **generated** by `python scripts/build_api_examples.py` from a real scenario against the real server, never written by hand. `server/tests/test_api_examples.py` fails if it is out of date, if a patient example contains a doctor-only field, if a patient-visible sentence would be blocked by the filter, or if a token or secret appears. **After any change to an endpoint's request or response, run the script and commit the file.**
- **Mock mode (`SHIFA_LLM=mock`):** a deterministic stand-in for the model, for demos and for phone development with no key and no network. It is opt-in and never turns on by itself. It sits at the same place as the real model, so every safety rule still runs around it: the planner may only choose an allowed tool, the write-up still cannot reorder, add or remove a condition (`writeUpBy` is `mock`), and a write-in still goes through the phrase detector, the instruction screen, the strict schema and the confirmation rules (`answer_matches.model` is `mock`). A prompt the mock does not know falls back to code, exactly as without a key. Set it in `server/.env` (see `.env.example`).
- **The AI label:** every patient chat reply carries `aiLabel: "AI-generated, not a diagnosis"`. The server provides the sentence, the phone shows it next to the reply. (Decided here for `docs/pending.md` S3.)
- **Safety questions in the chat:** the chat now shows a question's own wording and clarification verbatim from the question bank, as the app does. Before, the patient-text filter treated "you have" in a *question* ("Do you have chest pressure or tightness now?") as a definite diagnosis, so the chat showed the fallback sentence instead of the question (72 of 520 question strings across the 13 banks). The filter now checks the definite-diagnosis wording on statements only; the drug, dose, condition-name and injury rules still apply to everything, questions included. 17 bank strings use words those rules forbid ("injured", "infection", a named painkiller); they are fixed clinical wording, listed in `server/tests/test_chat_question_wording.py` for Zaid and the doctor to decide on.


## A phrase hit is not an answer (S4)

Agreed in `shared/formats.md` version 3 ("the phrase detector never answers for the patient"). What the server does:

- **Record.** Every hit (chat, write-in, check-in note) is one row of `detector_hits`: intake, question, source (`chat`, `match`,
  `check_in`), the id of the message, match or check-in, the phrase entry id, the language and the answer counter at that moment.
  Append-only (migration 0006). It holds **no text**. This is the audit entry the contract asks for.
- **Open.** A question is "open" while no answer to it has been stored **after** its latest hit. Answers given before the hit do
  not close it.
- **Not sure.** While a question is open, `store.gate_inputs` shows the gate that question as `state: "unknown"` if it was
  answered with a low-risk value. It **only raises**: a danger answer stays a danger answer, an answer that is already "not sure"
  keeps its `clarificationAttempted` mark, and no answer is ever created or changed in the answer store.
- **Hold.** The gate reads an unknown answer only for a question it asks, and linked questions (`numb`, `shape`, `tingling`,
  `temperature`, `swelling`) are asked only when another answer opens them. So `store.run_gate` also turns a `SAFE` into
  `CLARIFY` while any question is open, with a rule `H_<questionId>` whose reason says a phrase opened it. `RED_FLAG` and
  `CLARIFY` are never changed. This is server-side only: neither evaluator changed, and the gate parity script is unchanged.
- **Ask.** The chat asks the opened question straight away (`next: ask_question`, the bank's own wording, or its clarification if
  the gate asks for one). The write-in reply lists `opened_question_ids`; the check-in puts them first in `askAgain`.
- **Then.** The patient's own answer goes through the gate as any answer does: Yes is a `RED_FLAG`, No lifts the hold, and
  "Not sure" is clarified once and is never `SAFE`.

Differences a client will see: a message like "I have chest pain" no longer escalates by itself (the reply is the fixed question
and the gate says `CLARIFY`); it escalates when the patient taps Yes. The phone's own detector should do the same.


## Chat polling, paging and the thread list (S3 extras)

Small additions for the phone's chat and thread screens. Nothing here changes what a message says or who may read it.

- **`GET /intakes/{id}/chat?since=<message id>&limit=<n>`.** Without them the whole conversation comes back, as before. `since`
  returns only messages with a larger id, so the phone can poll for what is new. `limit` (1 to 500) caps the page; the oldest
  messages after the cursor come first. The reply adds `lastId` (the newest message id of the thread: keep it as the next
  `since` once everything is read) and `moreAvailable` (true when a `limit` cut the list short). A bad `since` or `limit` is
  `422 PAGING_MALFORMED`; it is never guessed. A doctor reading with a cursor is still written to `doctor_actions`.
- **The doctor-replied signal.** The same reply carries `doctorReplied`, `lastDoctorMessageId` and `lastDoctorMessageAt`, so a
  patient can tell a doctor answered, and poll for it with `since`. It is built only from doctor messages, and a doctor message
  exists only after a doctor approved a draft, so it never shows a draft, a working note or an unapproved AI reply.
- **`GET /doctor/threads?status=&limit=&offset=`.** Newest first (ties by intake id, so pages are stable). `limit` is 1 to 200,
  `offset` is 0 or more; with neither, all threads come back as before. The reply adds `total` (all threads of that status).
  Each thread has `patientName`: the account display name, or `null` if the patient gave none. **Never the email.** The thread
  detail (`GET /doctor/threads/{id}`) has `thread.patientName` too. Doctor accounts only, like the rest of the list.

## Roles and invite-code sign-up

Draft, awaiting clinician review. Demo only. Added for the phone's single login (task S9).

**Roles.** `patient`, `doctor` and `physiotherapist`. The physiotherapist can sign in and read `/auth/me`, and **nothing else**: every intake route and every
doctor route answers `403`, until the doctor and Zaid decide what that role may see. The phone shows an "in development" screen for it.

**Who may read an intake is an allow-list** (`readable_intake`): a patient reads their own, a doctor reads any that no other doctor holds (SD-4), every other role is refused with
`403 ROLE_NOT_ALLOWED` **before the intake is looked up**, so it cannot be used to find out which intake ids exist. Before this change only patients were
restricted, so any new role would have read every intake. A test walks **every route of the app** and fails if a physiotherapist is not refused on any
route that needs a role, so a route added later is covered without anyone remembering to add it.

**Invite codes.** Two separate secrets in `server/.env` (names here, never values): `DOCTOR_INVITE_CODE` and `PHYSIO_INVITE_CODE`.

| Request | Result |
|---|---|
| no `inviteCode` (or `null`) | a patient, as before |
| `inviteCode` equal to `DOCTOR_INVITE_CODE` | a doctor |
| `inviteCode` equal to `PHYSIO_INVITE_CODE` | a physiotherapist |
| any other `inviteCode` (wrong, empty, not a string) | `403 INVITE_CODE_INVALID`, nothing created, the same answer whatever the role |

- **The code decides the role. The request never names one** (`role`, `isDoctor` and the like are ignored).
- **Two codes** so a leaked physiotherapist code cannot make a doctor. If both are set to the **same** value the setting is ambiguous and neither works.
- A code that is not set, or is shorter than 12 characters (software policy), unlocks nothing. An empty guess never matches an unset code.
- **Constant time:** both codes are always compared, as SHA-256 digests of equal length with `hmac.compare_digest`; an unset code is compared against random bytes.
- **Locked after 5 wrong codes in a row for 15 minutes** (`429 INVITE_LOCKED`; a correct code does not unlock early). The lock is one counter in the server
  process (several processes each keep their own) and **never affects a patient who sends no code**.
- The code is **never** logged, echoed, stored or written to the audit log, and the password rules still apply (`422`, nothing created). A code cannot take over an
  existing account (`409 EMAIL_TAKEN`). Tests scan the responses, the log output and every database table for the codes.
- Unset variable = that role cannot be registered by code. The command line (`create-doctor`, `create-physio`) stays the safest way.

**What this does not do.** It does not decide what a physiotherapist may see or do; it does not limit how many accounts one code can make (anyone with the code can
register as many doctors as they like, so keep the code private and change it if it leaks); the lock is per process. No email verification.

## All regions on the server

Draft, awaiting clinician review. Demo only. Task S10. **Only the shoulder is switched on.** The server code for chat, check-in and the write-in matcher now reads
everything from the intake's **own** region (`intakes.region`, set by the first sync event), but every other region still answers `409 REGION_NOT_ENABLED`. The
shoulder behaves exactly as before.

| Part | Before | Now (used once a region is switched on) |
|---|---|---|
| Chat agent: gate, optional questions, movements | shoulder | the intake's bank, its movements (`shared/narrowing_<region>.json`), its gate |
| Chat agent: narrowing, ranking, report | shoulder | the region's narrowing; ranking from the region's condition table (an empty ranking when a region has none, never another region's) |
| A question's wording in chat | shoulder bank | the intake's bank, word for word |
| Check-in: questions to re-ask, answer validation, content version | shoulder | the intake's bank (a shoulder answer sent for a knee intake is `422`) |
| Fixed patient sentences (referral, "unclear", "worse", the filter's fallback) | "...about your shoulder" | the shoulder keeps its wording; every other region says "this area" |

**The switch** is `phrase_detector.READY_REGIONS`, today `{"shoulder"}`. A region is on only if it is in that set **and** has phrases. Adding phrases to
`shared/red_flag_phrases.json` does not switch a region on by itself.

**Why the others are off.** Only the shoulder has phrase lists for its region-specific danger questions. `chest` and `breathing` mean the same in every bank that
asks them, and their phrases name no body part, so they can serve other regions (`phrase_detector.UNIVERSAL_QUESTIONS`). That is **not enough**: in a knee chat
"my leg is numb" would not be caught, and the chest and abdomen banks do not ask `chest` at all, so "I have chest pain" in a chest chat would not be caught.
The app still asks every fixed red-flag question, but a danger typed later in free text could be missed.

**To switch a region on** (per region):
1. Zaid adds its phrase lists (en, ur, roman) to `shared/red_flag_phrases.json`, each entry with `"region"` (the registry key); the loader checks it against that
   region's own bank. For the chest and abdomen regions this must cover their own chest-pain questions.
2. Zaid and Saud check the lists, then Saud adds the region to `READY_REGIONS`.

Phrases of one region are never reused for another ("my shoulder is dislocated" must not open a knee question). A phrase hit never answers anything: it opens the
fixed question of that region's bank (formats v3). `tests/test_all_regions.py` switches every region on to test the code behind the switch, and checks that by
default only the shoulder is on.

Also: `evidence.GENERIC` now lists every region name, so a region word alone never makes a reference sentence "about this condition".

## Added 2026-11-29: red flag to the doctor, assessment list, muscles and chat rules

Draft, awaiting clinician review. Demo only, not for real patients. Where an older section above disagrees, this one is right.

### A red flag in an upload reaches the doctor (SA-3)
- When `POST /sync/answers` or `POST /sync/context` ends in `RED_FLAG`, the intake's thread is **escalated**, in every region. The upload reply itself is unchanged.
- Once per intake. A retry (`duplicate`) never adds a second thread, message or draft; it does raise the thread if the first upload did not. A later `SAFE` result never closes it.
- `escalation.trigger` is `{"source": "sync", "detected": []}`. The patient's thread gets one fixed referral sentence for the intake's region. No AI text and no typed words. The doctor gets the usual code-built draft, now with **the intake's own question wording** in every region.
- The draft is made **at upload time**, so it does not hold chat messages written afterwards; `POST /doctor/threads/{id}/draft` makes a fresh one that does.
- The **first** chat message after such an escalation gets the referral reply (`kind: "escalation"`, `next.action: "escalate"`), as before. Later ones get the `notice`.
- The server has **no "unfinished assessment" state**, so every uploaded red flag is raised. How to treat an unfinished record, once early upload exists, is doctor question D11.

### `GET /intakes` (SA-9)
- A doctor gets every assessment, a patient only their own; every other role gets `403 ROLE_NOT_ALLOWED`.
- `?limit=` 1 to 200 (default 50) and `?offset=`; bad values are `422 PAGING_MALFORMED`. Newest first.
- Reply: `{intakes: [{intakeId, region, createdAt, lastGateVerdict, threadStatus}], total}`. A doctor also gets `patientId` and `patientName` (never an email).
- `lastGateVerdict` is the last gate run in the audit log, or `null`. Listing runs no gate. **`null` is never "safe"**: call `GET /intakes/{id}/gate` for a fresh result.

### Doctor-report muscles for regions with no movements (SA-4)
- For abdomen, calf, chest, elbow, forearm, head, hip, neck and wrist, `narrowing` in the doctor report is ranked from the yes and no answers to the fixed muscle questions in the context's `appAnswers` (`shared/narrowing_bank_<region>.json`, constants from `shared/narrowing_config.json`). **No new key**: the shape is the agreed `{candidates, cluster}`.
- Only a clear yes or no counts. The patient report is unchanged. A stopped patient gets no ranking.
- The phone also adds a small starting value for the tapped spot; the server does not, so the order of near-equal muscles can differ from the phone's.
- `muscleNote` for these regions is always built by code and says the muscles come from the questions, not from movements.

### Chat only asks for movements the patient flow allows (SA-5)
- Chat may ask for a movement only for the shoulder, knee, ankle and lower back, and for the last three only movements marked `inPatientFlow` (never one waiting for the doctor, never a straight leg raise). Every other region is never asked to move. The `SOON` rule is unchanged.

### Typed words and the region (first part of SA-6)
- `POST /intakes/{id}/chat` and `POST /answers/match` accept an optional **`region`**. It sets the region of an intake they create, with that region's content version.
- `422 REGION_UNSUPPORTED` for an unknown region, `409 REGION_MISMATCH` if it differs from the intake's, `409 REGION_NOT_ENABLED` if typed text is off for it. A refused request creates nothing.
- **Without `region` the old behaviour stays** (a new intake is a shoulder one). The phone does not send it yet, so it must before typed features are used on another region.
- A confirmed match is stored with the intake's own content version, and its referral message names no other body part.
- Which regions are switched on has **not** changed: only the shoulder.

### Server rules added for SD-1, SD-2, SD-9 and SD-12
- **Approval is refused for a flagged reply (SD-1):** `422 REPLY_BLOCKED`. The message names the reasons (for example `drug, dose`), never the reply text. A stale version is still `409 STALE_DRAFT`. The filter is word based, so it can also refuse a harmless sentence: the doctor rewords it. It does not catch every unsafe wording.
- **`could_not_run` (SD-2):** `POST /answers/match` accepts `report_unavailable` (true or false, default false). When true, the reply also has `could_not_run`: true if there was no model, the model failed, its output was unusable, or the instruction screen kept the text from the model (the screen can also catch an honest sentence). By DEC-7 the phone must then save nothing and leave the question open. A phrase hit, "unclear" and low confidence give false. **Without `report_unavailable` the reply is unchanged**, because the phone refuses a reply with a key it does not know. **The phone does not send it yet.**
- **Audit (SD-9):** when only the hold for an opened question turns a chat result from SAFE into CLARIFY, one more row is written with cause `chat_message_held`. Earlier rows stay. Chat audit rows now record the rule version of the intake's own region (before, they recorded the shoulder's).
- **Patient muscle list (SD-12):** `musclesThatMayBeInvolved`, and the chat reply that lists them, are in name order, not score order. Which muscles are chosen is unchanged. The doctor report is unchanged.

### Sending a safe or unclear assessment to a doctor (SD-3)

Draft, awaiting clinician review. **No existing route, thread status or reply key changes.** "Sent" is kept apart from the
thread: the thread stays `open`, so a later red flag escalates as before and the AI chat stays available.

| Route | Who | What |
|---|---|---|
| `POST /intakes/{id}/send` (no body) | the patient, own assessment | `{intakeId, state, sentAt, repliedAt, gate: {verdict, level}, message}`. Safe to repeat. The gate runs and is audited (`case_send`). A red flag is never "sent": it escalates, `state` is `escalated`, `message` is the fixed referral of the region (otherwise `null`). `409 NOTHING_TO_SEND` if no answer is stored |
| `GET /intakes/{id}/send` | the patient (own) or a doctor | `{intakeId, state, sentAt, repliedAt}` |
| `GET /doctor/sent?limit=&offset=` | a doctor | `{cases: [{intakeId, state, sentAt, repliedAt, patientId, patientName, region, lastGateVerdict}], total}`, newest first; `limit` 1 to 200, default 50. `lastGateVerdict` is the last audit row, not a fresh result |
| `POST /doctor/sent/{id}/reply` `{replyText}` | a doctor | One reply per case, 1 to 2000 characters; `{intakeId, state, sentAt, repliedAt}`. The gate runs first (`sent_case_reply`). `404 CASE_NOT_SENT`, `422 REPLY_MALFORMED`, `422 REPLY_BLOCKED` (the patient-text filter), `409 ALREADY_REPLIED`, `409 CASE_ESCALATED` |

`state` is `not_sent`, `sent`, `replied` or `escalated`. `escalated` wins over the others.

- The reply is an ordinary doctor message: `GET /intakes/{id}/chat` returns it with `doctorReplied: true`; `status` stays `open`.
- After an escalation, an earlier reply stays in the conversation. It was written before the danger sign and the phone must not
  show it as an answer to it.
- **"Sent" does not mean a doctor has seen it**, and the server adds no wording that says so. The patient wording is the phone's.
- Which doctor can see and answer a sent case: SD-4, below. One reply only (more: SD-11). No AI draft and no ranking is
  made for the patient.
- Migration `0007` adds the table `case_sends`.

### The matcher and narrowing questions (SD-7)

Draft, awaiting clinician review. Demo only. **No phone code uses this yet.**

`POST /answers/match` and its `/confirm` also accept a region's fixed narrowing (muscle) questions, the ones in
`shared/narrowing_bank_<region>.json` (every region has them; all are yes or no). Send the question's id as `question_id`. The ids
of narrowing questions never equal a safety question's id (a test pins it), so an id names one or the other. The request and the
reply have the same keys as before.

- The phrase check still runs first, and the instruction screen still keeps instruction-like text from the model. A danger phrase
  typed under a narrowing question opens its own fixed safety question, as under any other question; the narrowing question stays
  unanswered.
- The model only proposes `yes` or `no`. **A narrowing proposal always has `needs_confirm: true`, whatever the confidence.** Only
  the patient's tap makes it an answer.
- **Confirming stores nothing on the server for a narrowing question.** The phone keeps its own narrowing answers and sends them
  with the context. So a confirmed match changes no gate result, no ranking and no doctor report; it returns the chosen
  `option_id` for the phone to apply. The gate still runs and is audited, as on every confirm.
- A question id from another region, or one that does not exist, is `422 MATCH_MALFORMED`. A region whose danger phrases are not
  checked still answers `409 REGION_NOT_ENABLED`. The hourly limit is shared with safety questions.
- The model's prompt still says "safety question". It reads the question's English wording.
### Choosing a doctor and who may open a case (SD-4)

Draft, awaiting clinician review. Demo accounts only. The rule is checked on the server, in `app/visibility.py`.

The rules are section 3 of `docs/review/zd-r8-doctor-list.md`, **confirmed by Taha on 2026-12-01** (`docs/pending.md`), which
settles them under the decision rule in `CLAUDE.md`. Saud's agreement is not recorded. The two times are not confirmed by a
clinician. The names `available` and `POST /doctor/cases/{id}/acknowledge` are proposed by this change.

**A case assigned to a doctor can be opened by that doctor and its patient.** Another doctor gets
`403 ASSIGNED_TO_ANOTHER_DOCTOR` on every route that names the intake, and the case is left out of `GET /intakes`,
`GET /doctor/threads` and `GET /doctor/sent` (and of their `total`), **unless the case has a danger sign and is shown to
every doctor** (below). **A case with no assigned doctor is visible to every doctor, as before.**

| Route | Who | What |
|---|---|---|
| `POST /intakes/{id}/assignment` `{doctorId}` | the patient, own assessment | A doctor account id, or `null` for any available doctor. The key is required. It also sends the assessment (SD-3) in the same step. Replies with the SD-3 send reply plus `choice` (`doctor` or `any`) and `doctorId`. `422 ASSIGNMENT_MALFORMED`, `422 DOCTOR_UNKNOWN`, `409 DOCTOR_UNAVAILABLE`, `409 NOTHING_TO_SEND`, `409 ALREADY_ASSIGNED` |
| `GET /intakes/{id}/assignment` | the patient (own) or a doctor who may open it | `{intakeId, choice, doctorId}`; a doctor also gets `assignedToYou`, `canTake`, `acknowledgedAt`, `canAcknowledge` and `openToAll`. `choice` is `null` if the patient has not chosen |
| `POST /doctor/cases/{id}/take` (no body) | a doctor | Takes a case offered to any available doctor. Same reply as the doctor's `GET`. `409 NOT_OFFERED`, `409 ALREADY_TAKEN`, `409 DOCTOR_UNAVAILABLE`. Recorded as `took_case` |
| `POST /doctor/cases/{id}/acknowledge` (no body) | the assigned doctor | The Acknowledge tap on a case with a danger sign waiting for a reply. A second tap changes nothing. Same reply as the doctor's `GET`. `409 NOT_ASSIGNED_TO_YOU`, `409 NOTHING_TO_ACKNOWLEDGE`. Recorded as `acknowledged_case` |

- **A chosen doctor cannot be changed.** "Any available doctor" can be changed to one doctor until the case is taken.
  Repeating the same choice changes nothing.
- **A doctor can take a case only if the patient asked for any available doctor**, so nobody can take an unchosen red flag
  and hide it from the others.
- When the patient chose "any", they are never told which account took it (`doctorId` stays `null`).
- Only a listed and available demo doctor can be chosen or can take a case (`422 DOCTOR_UNKNOWN`, `409 DOCTOR_UNAVAILABLE`).
  A refusal is made before the gate runs, so it writes nothing.
- **Not covered:** an assessment with no assigned doctor, sent or not, is still readable by every doctor.
- Who runs the server or its database can still read everything.
- Migration `0008` adds the tables `case_assignments` (the choice and the clocks) and `case_flags` (each danger sign and the
  rule ids it fired). Dropping them would open every case to every doctor again.

#### When an assigned red-flag case is shown to every doctor

It applies only to a case with an assigned doctor and a danger sign waiting for a reply. It never applies to a case without a
danger sign. The urgent screen and Rescue 1122 on the phone do not depend on any of this.

| Cause | When |
|---|---|
| No Acknowledge | `SHIFA_ACK_MINUTES` after the later of the danger sign and the assignment. Opening or listing is not an Acknowledge |
| No reply after Acknowledge | `SHIFA_REPLY_MINUTES` after the first Acknowledge |
| The assigned doctor is unavailable or no longer listed | At once, also after Acknowledge |
| A time setting is empty or not a whole number from 1 to 10080, or a stored time is missing or in the future | At once |

- **There is no default time in the code.** `.env.example` has 5 and 30. They are **demo placeholders for a doctor to confirm**, not
  a medical response time, and they promise no reply. **A server without them shows every assigned red-flag case to every doctor.**
- Once shown to every doctor, it stays shown until a reply: a late Acknowledge or the doctor becoming available does not hide it.
  Any doctor can then reply. **Who sees it after that reply is not decided; the server does not hide it again.**
- Only an approved reply stops the clocks. A saved draft or an automatic message does not.
- Showing a case to every doctor **notifies nobody**. The server has no background job: the rule is applied before each
  request a doctor makes, so `openToAll` is recorded at the first such request after it falls due.

#### A new danger sign

New means: something entered afterwards. It is a danger phrase in typed words (chat, check-in, typed answer), or the gate says
RED_FLAG and either a rule fires that had not fired for this case, or an answer or movement just entered is part of a fired rule,
also when it repeats the old one. An upload retry, sending or choosing again, a read and a chat message with no danger phrase are
not new. For a context snapshot only the entries that changed count.

| The thread was | What a new sign does |
|---|---|
| `doctor_replied` | Back to `escalated`, with a new AI draft for the doctor and the fixed referral as a new message. All clocks start again, so an assigned case goes back to the assigned doctor first. This also applies to an unassigned case |
| `escalated`, acknowledged | It needs a new Acknowledge, with a new clock. The reply clock keeps running from the first Acknowledge |
| `escalated`, not acknowledged | Nothing moves: the first clock keeps running |

The phone sees `escalated` again after `doctor_replied`. Both values existed before; **the phone has not been checked with that change**.

### The demo doctor list (SD-5)

`GET /doctors` (a patient or a doctor; others `403 ROLE_NOT_ALLOWED`) replies
`{"doctors": [{"id", "letter", "demo": true, "available"}]}`, by letter, the same for everyone. It takes nothing about the
patient and sends no name, contact or anything else about an account.

- `SHIFA_DEMO_DOCTORS=A=<doctor id>,B=<doctor id>` says who is listed. An id that is not a doctor account is left out. If any
  part cannot be read, or a letter or id repeats, the list is **empty**.
- `SHIFA_UNAVAILABLE_DOCTORS=B` says who cannot be chosen. A letter that is not listed makes **every** doctor unavailable.
- `available` is a demo setting. It does not mean a doctor is online or will reply.
- **The phone must accept `available` before this is merged**: ZD-R8 says the phone takes the field before the server sends it.

### Early upload (SD-6)

Draft, awaiting clinician review. Demo only. The design is `docs/pending.md` section 7b. **No phone code calls these routes yet.**

**Opt-in.** Only an assessment the phone starts here is `in_progress`. Every other one is `not_recorded` and behaves as before,
which covers a phone that uploads at the end and everything uploaded earlier. **`not_recorded` never means finished.** Marking
older assessments this way was not decided by the team (DEC-3); this change proposes it.

| Route | Who | What |
|---|---|---|
| `POST /intakes/{id}/start` `{region, contentVersion}` | the patient | Creates the record before the first answer. `region` is required. Safe to repeat, also after finalizing. `422 START_MALFORMED`, `422 REGION_UNSUPPORTED`, `409 CONTENT_VERSION_MISMATCH`, `409 REGION_MISMATCH`, `409 ALREADY_UPLOADED`, `403 NOT_YOUR_INTAKE` |
| `POST /intakes/{id}/finalize` `{answers: [{questionId, value, state}], contextKey}` | the patient, own assessment | `answers` is the phone's current answer to each question; `contextKey` is the `idempotencyKey` of its last context snapshot, or `null`. Accepted only if the server holds exactly the same (`409 UPLOAD_INCOMPLETE`, which names nothing). Replies `{intakeId, completion, startedAt, completedAt, gate: {verdict, level}}`. Safe to repeat. `409 NOT_STARTED`, `422 FINALIZE_MALFORMED`. Never send typed words here |
| `GET /intakes/{id}/completion` | the owner, or a doctor who may open it | `{intakeId, completion, startedAt, completedAt}`; `completion` is `in_progress`, `complete` or `not_recorded` |

While an assessment is `in_progress`:
- **it can only escalate, never clear.** A red flag is returned and escalated at once. A `SAFE` result is held at `CLARIFY` with
  the rule `H_UNFINISHED`, on every route, and the audit log records the held result. The gate output format is unchanged;
- the patient report says `INCOMPLETE`, and the doctor report is blocked;
- it cannot be sent or assigned to a doctor (`409 NOT_FINISHED`), unless it has already escalated;
- the chat runs **no agent and no model**: the phrase check, the gate and escalation work, a phrase hit still opens its
  question, and otherwise the reply is the fixed "Please finish the safety questions before continuing."

`complete` means the phone said that was everything and the server held the same. It does not mean safe: read the gate. Later
answers are judged as usual.

**Not built:**
- An unfinished assessment expires 30 days after start. It stays non-safe until expiry; after expiry it cannot be finalized or opened as active. Expired records are retained for audit and omitted from active intake and doctor-thread lists.
- D11 policy chosen by Taha (2026-12-04): red flags immediately create an in-app doctor thread, visible to the assigned doctor or to all doctors when unassigned; no separate notification is sent. Unfinished records expire after 30 days. This is not clinician approval.
- The chat and matcher routes still create a missing intake as a shoulder one when no `region` is sent (section 7b asks to stop
  this). Changing it would break a phone that omits `region` for the shoulder. A phone using early upload calls `start` first.
- **Whether the patient is told that unfinished answers are uploaded is not decided** (DEC-3). It is phone wording: **the phone
  must not call `start` until that is settled.**
- Migration `0009` adds `intake_progress`. Dropping it would let an unfinished assessment be judged safe.

### Messages between the patient and the doctor (SD-11, text only)

Draft, awaiting clinician review. Demo only. **A proposal from `docs/review/sd11-messages.md`: Taha has not confirmed it, and no
phone code uses it yet.** Images and voice are not part of it.

A patient's chat messages reach the doctor through `POST /intakes/{id}/chat`, after the phrase check and the gate, with no agent
and no model. Consent-gated typed descriptions use the separate route documented at the top of this file; they are not chat
messages. The keys below are optional, so every existing request and reply is unchanged. The phone's parsers for the
patient's chat page and reply refuse unknown keys, so the page key is sent only when asked for.

| Where | What |
|---|---|
| `POST /intakes/{id}/chat` `to: "doctor"` | On an `open` thread of a case that was sent (SD-3), the message is for the doctor: stored with `meta.to = "doctor"`, and the reply is the fixed notice (kind `notice`). A phrase hit asks its fixed question; a red flag escalates with the fixed referral. The thread stays `open`. `409 NOT_SENT` if the case was not sent. On an escalated or replied thread every message already goes to the doctor, so `to` changes nothing. Any other value is `422 MESSAGE_MALFORMED` |
| `POST /intakes/{id}/chat` `clientMessageId` | 1 to 100 letters, digits, `_` or `-`. The same id and words again store nothing and return the stored reply (`next` and `detected` are not rebuilt). The same id with other words is `409 MESSAGE_ID_REUSED` |
| `POST /intakes/{id}/chat` conditions for `to: "doctor"` (Taha's decision DEC-9) | `lang` is required (`422`). Only a language in `READY_LANGUAGES` (today English only: Urdu and Roman Urdu wait for a native review) is accepted, else `409 LANGUAGE_NOT_ENABLED` and nothing is stored. A thread escalated at the Emergency care level refuses it: `409 EMERGENCY_CARE` ("Please call Rescue 1122 now"), nothing stored. A missing intake is `403 NOT_YOUR_INTAKE`, the same answer as another patient's, and nothing is created. At most 1,000 characters (`422`). A message that was stored already is still answered when it is retried. **Without `to` the route is unchanged**, so an urgent message to an escalated thread is never refused |
| `POST /intakes/{id}/chat` hourly limit | At most 30 patient messages in the last hour for a message to the doctor, then `429 RATE_LIMITED` and nothing is stored. **A message with a danger phrase is never refused.** 30 is a storage guard, not a medical value |
| `GET /intakes/{id}/chat?include=messaging` | Adds `doctorMessaging: {canSend, reason}`; add `&lang=en`, `ur` or `roman` for the patient's language (default English, else `422 LANG_UNKNOWN`). `reason` is `null`, `region_not_enabled` (its danger phrases are not checked), `language_not_enabled`, `emergency_care` (only 1122) or `case_not_sent`. Without `include` the page is exactly as before. Any other `include` is `422 INCLUDE_UNKNOWN` |
| `GET /doctor/threads`, `GET /doctor/threads/{id}`, `GET /doctor/sent` | Adds `awaitingDoctor` and `lastPatientMessageAt`. `awaitingDoctor` is true when a patient message is newer than the last approved doctor reply. Opening, reading or saving a draft never clears it |
| `POST /doctor/sent/{id}/followups` `{replyText, lastSeenMessageId}` | A further reply to a sent case that has its first reply. `lastSeenMessageId` is the newest message the doctor has read. `409 NO_FIRST_REPLY`, `409 STALE_THREAD` (the patient wrote since), `409 CASE_ESCALATED` (a danger sign: the escalation is kept), `422 REPLY_BLOCKED` (the text filter), `422 FOLLOWUP_MALFORMED`, `404 CASE_NOT_SENT`. The same request again stores nothing twice. Recorded as `followed_up_sent_case`. SD-4's access rule applies |

The first reply to a sent case stays `POST /doctor/sent/{id}/reply` (one only). On an escalated thread a doctor already sends further
replies by saving a draft and approving it.

**Fixed notice (draft wording, awaiting approval):** "Your message was saved. A doctor may read it late, or not at all. If you need
help now, do not wait: see a doctor or call Rescue 1122." The existing notice on an escalated thread is unchanged.

**Not built:** images and voice; notifications; read receipts; queuing a message while offline; a limit for messages on an
escalated or replied thread (none, so an urgent message is never refused); deleting messages (SA-10).

#### A 3D annotation on a doctor reply (Taha's decisions, 2026-12-05)

The sent-case reply routes and the thread approve route take an optional `annotation`: what a doctor pinned or marked on the 3D body.
The doctor's note is the reply text itself, so the patient-text filter still decides whether it can be sent. Not a clinical decision;
no clinician review is claimed. Checks: `server/app/annotation.py`, the same as `isValidAnnotation` in `mobile/src/chat/annotation.ts`.

| Route | Body |
|---|---|
| `POST /doctor/sent/{id}/reply` | `{replyText}` or `{replyText, annotation}` |
| `POST /doctor/sent/{id}/followups` | `{replyText, lastSeenMessageId}` or `{replyText, lastSeenMessageId, annotation}`; any other key is still `422 FOLLOWUP_MALFORMED` |
| `POST /doctor/threads/{id}/approve` | `{version}` or `{version, annotation}`; the note is the latest draft's `replyText` |

- `annotation` is exactly `{pins, layer}`. `layer` (`muscle` or `bone`) is the layer on screen when it was sent. `pins` holds 1 to 8 pins,
  in the order they were placed, each exactly one of:
  - `{kind: "structure", id, tag}`: a 3D mesh name the doctor tapped, matching `^[A-Za-z0-9_. ()-]{1,80}$`. No two structure pins share an id.
  - `{kind: "spot", point: [x, y, z], regionId, tag}`: a marked spot for a joint, bone or general zone that is not one mesh. `point` is
    model space in metres (|x| <= 1, 0 <= y <= 2, |z| <= 1); `regionId` is the side-level region (`^[a-z][a-z_]{1,39}$`, e.g. `shoulder_left`).
  - `tag` is one of `muscle`, `bone`, `joint`, `tendon`, `ligament`, `nerve`, `area`, so the doctor is never forced to say "muscle" when the
    impression is a joint or a nerve. Tags are plain anatomy words: never ranked, scored or a diagnosis.
- An annotated reply is at most 280 characters (a plain one stays at 2000). Anything else, including `annotation: null`, is
  `422 ANNOTATION_MALFORMED` and nothing is stored.
- Everything else is unchanged: who may open the case is checked first; the gate runs and a red flag escalates (`409 CASE_ESCALATED`);
  the filter refuses (`422 REPLY_BLOCKED`); stale and already-approved drafts are refused as before; the audit records the same doctor
  action. A follow-up retry counts as the same request only when its words, `lastSeenMessageId` and annotation are all the same.
- The annotation is stored as `meta.annotation` (a normalized copy) on the doctor message. `GET /intakes/{id}/chat` (patient and doctor)
  and `GET /doctor/threads/{id}` return each message's `meta`, so both sides read it there.

### An AI-written suggestion for the doctor's draft (SD-10)

Draft, awaiting clinician review. Demo only. **Off by default.** Taha confirmed the SD-10 exception on 2026-12-03; `CLAUDE.md`
section 6 now carries it, and the reported answers (label/value pairs, no identifier) may go to Groq for the demo. Limits:
`docs/review/sd8-sd10-decision.md`.

`POST /doctor/threads/{id}/suggestion` (no body; a doctor who may open the case):

- `409 AI_DRAFT_OFF` unless the server has `SHIFA_AI_DRAFT=1`. The access check comes first. `404 THREAD_NOT_FOUND` or `409 THREAD_NOT_ESCALATED` for a case with no danger sign.
- The safety gate runs again first and is audited (cause `ai_draft`). Only if it says RED_FLAG is a model asked. The doctor's request is recorded as `requested_ai_draft`.
- The model receives `{region, careLevel, ruleReasons, facts}` only: structured facts, never the patient's own words, name, email or id.
  It must reply with exactly `{"doctorNote", "replyText"}`. Code refuses anything else, anything the patient-text filter blocks, and anything
  that reassures, and always appends the fixed urgent advice as the last sentence of the reply.
- Reply: `{"draft": {...}, "suggestion": {"by": "ai" | "code", "reason": null | "model_unavailable" | "model_error:<type>" | "invalid_output" | "blocked_by_text_filter" | "reassuring" | "not_red_flag"}}`.
  `by: "code"` is today's code-built draft. A suggestion from the model is a new draft version with `soap.generatedBy: "ai"`,
  `soap.aiLabel: "AI-generated, not a diagnosis"` and the note as the first line of `soap.plan`.
- It is only a draft: the doctor edits and approves it, and approval still refuses flagged text (SD-1). The model call is made outside the database transaction.
- `POST /doctor/threads/{id}/draft` (regenerate) is unchanged and never calls a model. `SHIFA_LLM=mock` gives a deterministic demo suggestion without a key.
### Historical snapshot: two doctor keys that needed no new format (SD-8)

This snapshot predates the typed-description routes and report field documented above. Its “not built” list is historical; the
current remaining items are in `docs/pending.md` section 0.0000.

Draft, awaiting clinician review. Demo only. **The rest of SD-8 is not built** (see the end).

| Where | What |
|---|---|
| `GET /doctor/threads/{id}` | Adds `latestDraftWarnings`: the reason names (`drug`, `dose`, `definite_diagnosis`, ...) the text filter gives for the **current** draft, `[]` if none. So a doctor who reopens a thread sees at once that approval is blocked. Never the text. The server still refuses to approve a flagged draft (SD-1). The phone ignores keys it does not know |
| `GET /intakes/{id}/doctor-report?include=completion` | Adds `completion`: `in_progress`, `complete` or `not_recorded` (SD-6). **Only when asked**: the phone's report check refuses a key it does not know. Without `include` the report is exactly as before. Any other value is `422 INCLUDE_UNKNOWN` |

**Pain trace (branch implementation):** an optional confirmed `painTrace` is carried in context and returned only by the doctor report.
The server validates the shape and size; it never enters gate inputs, ranking, care levels or the patient report. The phone feature
remains off unless its documented switch is enabled. Trace interpretation flags and additional pinpoint fields remain out of scope.

**Not built, and why:**
- **The typed description.** It needs `shared/formats.md` version 4 (a protected file) and an amendment to `CLAUDE.md` section 3, which
  today allows a patient's typed words to reach the server only through `/answers/match` and the chat route. The change request names a
  third route, `POST /sync/description`.
