# Pending work: what is left, who does it, and how

DEMO_FREEZE: ____-__-__ (Taha fills in)
CONTENT_DUE: ____-__-__ (Taha fills in)

> Demo only, not for real patients. Everything here is "draft, awaiting clinician review". Nothing is validated or approved.
> Current snapshot: section 0.000000 (2026-12-06, `develop` ce61241) is the newest; the rest was checked against `develop` at **5dcc116** (2026-12-04). This file previously described a much earlier tree; its
> historical sections are retained for context, but the current-state update in section 0.0000 takes precedence over any older
> status claim below it. The working branch for the follow-up implementation was created from this `develop` commit.
> Work intentionally excluded from this update: phone checks, native-language testing, final freeze, review backlog, and GitHub
> CI/CD billing checks. Their open status is not changed by this document update.
> Team decision (2026-11-28): this is a demo with no real patients, so **doctor review is not required to show a region or a
> feature**; content stays labelled draft. Older text that says a region waits for the doctor is history.
> Each task block has a **Status** line. DONE means merged to `develop` unless it says the PR is open. DONE does not mean reviewed, tested on a phone or checked by a doctor.

## 0. MASTER LIST: current work and historical task notes. Work from section 0.0000.

Draft, awaiting clinician review. Demo only, not for real patients.

**This section replaces every earlier "what is left" and "what to do now" list** (sections 4, 7, 7a and the order of work in 7b).
Those sections stay below for detail and history. Where they disagree with this section, this section is right.
A new piece of work is added **here**, or it is not tracked.

### 0.000000 Merges up to `develop` ce61241 (2026-12-06). Read this first

Draft, awaiting clinician review. Demo only, not for real patients. Merged on Taha's instruction. **Not reviewed by another member and not tried on a phone.**

**Merged since 5dcc116 (64 commits):** #170 (`fix/manual-test-workflow`, section 0.00000), #171, #172, #173, #175, #177, #178, #179, #180, #181, #182 and **#183** (`feature/taha-demo-bugfixes`, merge commit ce61241; branch kept). #174 was merged and then reverted by #176. #169 is not re-checked here.

**What #183 added (Taha's decisions in CLAUDE.md sections 3, 4 and 7):** the "Demo only" strips are removed from the app screens (the sign-in, sign-up and privacy text keep the demo wording); chats stay where the reader scrolled; the doctor conversation opens on its own page; a Home button on every check step; the doctor chat looks like the AI chat; a pinned message box; report and history; the SOAP draft gate; the doctor name on My Care cards; readable write-up cards on the doctor report; light haptics on answer chips and Send and a success pulse on a safe routine result (guarded, optional); layer toggle, phase glide and target angle label on the movement view.

**Checks run locally on #183 (2026-12-06), NOT a CI pass:** mobile `tsc --noEmit` clean; mobile Jest 137 suites, 3166 tests passed; server `pytest` 6888 passed, 22 skipped; `ruff check .` (from `server/`) passed; `check_gate_parity.py` passed for all 13 regions. **Not run:** PostgreSQL tests, Docker build, `check_app_signal_parity.py`, `check_mobile_sync.py`, `test:storage`, lint.

**GitHub CI did not run on #183.** All five jobs (`mobile`, `offline-storage`, `server`, `server-postgres`, `gate-parity`) were refused in 3 seconds: "recent account payments have failed or your spending limit needs to be increased". Branch protection is not available on this plan, so the merge was not blocked. TEAM-2 (billing) is still open.

**Still open (nothing below is claimed done):**
- Billing fix, then a green CI run on `develop`.
- Phone checks D1 to D46 and the demo flow record (TA-3 / TH-6); every screen change above, the doctor redesign, the movement transitions and the new haptics are unchecked on a phone.
- TEAM-3 review backlog: #99 to #109, #129 to #141 and #170 to #183 have no recorded review by another member. Ask Saud what his two fixes to #129 were. Gate-folder or answer-model changes need Zaid AND Saud.
- SA-11: independent sentence set and evaluation run.
- Pain trace stays off. T22 description sender is blocked on SD-8. The depth selector is not implemented. TA-8 release APK is not built.
- Native-language work (ZD-8: 11 held rows; Urdu text of the safety questions is a machine-written draft) and everything in 0.7 that needs a doctor or another outside person.
- `DEMO_FREEZE` and `CONTENT_DUE` (top of this file) are blank for Taha.

### 0.00000 Workflow fixes on `fix/manual-test-workflow` (2026-12-05; merged into `develop` as #170, not reviewed, not phone-checked yet)

Draft, awaiting clinician review. Demo only. Decisions below are Taha's (CLAUDE.md section 3); no other member's agreement is recorded.

- **AI chat ended in "talk to a doctor" after its questions.** Three causes, all fixed on the server: the explanation said "if you
  have ...", which the patient filter blocks as a diagnosis, so the whole explanation became the fallback (`chat.py WARNING_SIGNS`);
  the agent passed the app's own answers (fork, basics, structure, muscle) to `rank()`, which refused them, and the chat failed
  closed into an escalation of a SAFE, ROUTINE case (`agent.py rank_node`, now only bank answers, and an unrecognised tapped id is
  retried without it, as the doctor report does); and the Q&A prompt told the model to refuse all self-care. Taha's decision: general
  self-care guidance is allowed on SAFE/ROUTINE (CLAUDE.md). Non-movement regions now get question-based muscles in the chat too.
- **AI chat and doctor on the same assessment.** The doctor-conversation notice is marked `to: doctor`, so the AI chat no longer
  resumes from it; the phone's AI chat hides doctor-side messages. The doctor report has a new `aiChat` field (patient and AI
  messages, oldest first) shown as "Patient's AI chat" (server `chat.ai_chat_history`, phone `validation.ts`, `DoctorReportScreen`).
- **Doctor list empty / "not sent".** `SHIFA_DEMO_DOCTORS` was not set, so `/doctors` was empty (set locally to `A=demo-doctor`;
  `.env.example` documents it). The urgent screen used the offline fixture list, whose confirm always failed; it now uses the server
  list. A choice on a red-flag case is reported as `escalated` ("already on the doctors' list"), never as sent and no longer as a
  failure. `ConnectDoctor` keeps the "Open conversation" link, the sent confirmation and the inline conversation, and no longer sends
  `to: doctor` (the server refuses that at the Emergency level).
- **Muscle narrowing on the 3D body outside the shoulder.** In regions with few structure-type questions, plain answers ended the
  structure step as "unclear" before any muscle question. Taha's decision: an answered-but-unclear structure step continues to the
  muscle questions; only "Not sure" throughout still ends unclear, and a clear bone/joint/nerve lead still ends the step. The still
  body now frames the possible muscles (`Body3D focusTint`), and a tapped bone keeps its layer when there are no candidates.
- **Joint, bone and nerve follow-up banks (partly written, 2026-12-05):** `shared/followup_bank_joint.json`, `_bone.json`,
  `_nerve.json`, one section per region. Zaid's sourced questions (PR #171) are split by region: a question taken from a
  structure bank goes to every region whose structure bank asks it, with that region's wording and weights and its own id
  (`Q_<CAT>_<REGION>_<IDEA>`, `structureQuestionId` names the original).
  - **Placed and filled (Zaid, agreed with Taha, 2026-12-05):** the three new questions are placed (`placedFrom` names the
    original): morning stiffness in shoulder, elbow, wrist, hip, knee, ankle; pain building over weeks in hip, knee, calf,
    ankle; pain spreading into an arm or leg in neck, lumbar and every arm and leg region. New sourced questions fill neck
    joint (NHS cervical spondylosis), chest nerve (StatPearls intercostal neuralgia) and abdomen nerve (AAFP 2018 abdominal
    wall pain). Abdomen joint and forearm joint are left empty on purpose, with a note. Zaid wrote the Roman Urdu of the three
    new questions (the Urdu script follows it) and checked the three sources; weights are software policy. All draft, awaiting clinician review.
  - **More questions (Zaid, 2026-12-05):** lumbar joint (morning stiffness that eases with movement, NHS ankylosing
    spondylitis) and head nerve (sudden electric-shock face pain, NHS trigeminal neuralgia). Each was checked against the
    region's safety, structure, narrowing, chat and follow-up questions, so it is not asked elsewhere. Not added because
    every sourced option is already asked elsewhere: chest joint (pressing a rib, near the breastbone, turning the trunk),
    head joint (jaw clicking, locking and pain when eating are safety questions), bone after an injury in the arm regions,
    chest and neck (the safety questions ask about a fall or accident). No non-repeating source found yet: bone for
    shoulder, elbow, wrist, forearm, neck, lumbar, chest, abdomen, head; calf joint. Zaid wrote the Roman Urdu of the two new
    questions (the Urdu script follows it); the supporting NHS lines are quoted in `sourceSection`.
  - **Agreed with Taha:** a follow-up that repeats a structure question (`structureQuestionId`) is not asked again; the
    structure-step answer is reused.
  - **Asked in the AI chat (Taha's decision, 2026-12-05):** when the structure step ends on a joint, bone or nerve, the result
    screen no longer shows "This may not be a muscle problem"; the AI panel starts the chat with `structureType` and the chat
    asks that type's questions for the region that the patient has not already answered in the structure step
    (`structureQuestionId`), then its own questions, then its explanation (no muscle named) and Q&A. The answers are in the
    doctor report's AI chat. A region with an empty section for the type goes straight to the chat's own questions.
    Code: `server/app/chat_questions.py` (`followup_questions`), `chat.py`, `chat_api.py`, `agent.py`; mobile
    `handoff/AiPanel.tsx`, `care/chatApi.ts`, `narrowing/live.ts` (`followupType`). Tests: `server/tests/test_chat_followups.py`,
    mobile `assistantIntake`, `careChatApi`, `structureType`, `narrowingUx`.
  `server/tests/test_followup_banks.py` checks coverage and that every written question has a source, the label and no TODO left.
- **Flow order (Taha's decision):** pain trace and typed description before the red-flag questions (CLAUDE.md section 3).
- Tests changed to match these decisions: `test_chat.py` (prompt rules), `liveDirectory`, `painExtent`, `describeRoute`,
  `doctorRoute`, `caseAssignment`, `safetyQuestionnaire`, `structureType`, `narrowingUx`. New: `server/tests/test_chat_workflow.py`,
  `mobile/__tests__/narrowingAllRegions.test.ts`.

### 0.0000 Current state checked on `develop` 5dcc116 (2026-12-04), plus `feature/complete-region-wiring`

This is the current baseline for remaining implementation work. It supersedes stale status and dependency claims in older sections
of this file. The follow-up implementation branch is based on this commit; items explicitly called branch changes are not part of
`develop` 5dcc116. “Built” means present in the stated snapshot; it does not mean phone-checked, reviewed, or clinically
validated. Demo only; content remains draft. The branch changes are on `feature/complete-region-wiring`; PR #169 is open against `develop` and not merged.

**Region coverage already present:** the region registry and end-to-end assessment flow cover all 13 regions. Guided movements
remain limited by design to shoulder, knee, ankle, and lower back. The server has region-specific chat question banks and its
red-flag phrase detector is enabled for all 13 (`server/app/chat_questions.py`, `server/app/phrase_detector.py`); detector-backed
typed messaging is language-gated in both mobile and server, with English enabled (`READY_LANGUAGES`). The mobile and server report/narrowing routes are present for
all 13. In the nine regions without guided movements, doctor-only muscle narrowing uses fixed question answers
(`server/app/question_muscles.py`, `server/app/api.py`, `server/tests/test_question_muscles.py`); movement regions continue to
use movement results. Server question-based narrowing does not include the phone's tapped-spot starting value.

| Workstream | Status (baseline plus branch changes) | Remaining implementation |
|---|---|---|
| Safe/unclear doctor handoff and reply (PT-1 / SD-3) | Built in `develop` | Server and phone send/reply flows are present (`server/app/case_send.py`, care send/reply); do not carry forward PT-1's earlier “cannot send” finding. D11 policy is implemented on this branch: red flags immediately create an in-app doctor thread; assigned cases appear to the assigned doctor, unassigned cases to the shared doctor list without a separate notification; unfinished records expire after 30 days. |
| Doctor assignment/access rules (SD-4) | Built | Server assignment and visibility rules and phone T22 are present (`assignment.py`, `visibility.py`); older “not built” notes below are superseded. |
| Early upload (SA-7 / TA-6 b–d) | Built | In-progress lifecycle and early upload paths are present (`server/app/progress.py`, `mobile/src/server/earlyUpload.ts`). Branch D11 expiry is implemented: expired unfinished records remain non-safe, cannot be finalized or accessed as active cases, and are omitted from active lists. |
| Doctor messaging (SD-11 / T21) | Core text messaging built | Patient-to-doctor composer and thread flow are present via the chat route and phone `MyCareThread`; English only. Image/voice remain placeholders. |
| Red-flag typed-input safety floor (T17) | Implemented in `develop`; branch adds English-only guards to chat and description paths | `FREE_TEXT_ON_RED_FLAG` is enabled without a dev flag; persistent holds, fixed questions, listed-option matching and tap confirmation are present. Focused server language-guard tests passed (92); broader server and mobile runs are listed below. |
| Typed description / phrase map (SA-8 / TA-10) | Description transfer and region-specific map consumption implemented on this branch | Separate patient-owned record; explicit consent, English-only upload after a completed SAFE intake, no upload on local/server safety hit, doctor-only report display, and patient deletion. The topic map now resolves hits and coverage on phone and server. Structured fields and model use remain out of scope for v1. |
| Shared universal block expansion (ZD-4b / Z7) | Implemented on this branch for all 13 regions | Existing chest and breathing questions now come from the shared block in every region; bank merge rules preserve effective wording, sources, order, and gate output. All-region parity and focused tests passed. |
| Meaning-based danger screening (SA-11) | Additive option A implemented on this branch; independent evaluation runner added | English-only, region-scoped six-token-window matching can only add a fixed-question hold; it cannot answer or clear. The runner compares exact-only and additive results without echoing text. An independent sentence set and evaluation run are still required; the initial builder-made trial found extra false alarms and is not an accuracy claim. |
| Trace completion (P2 / cut scope) | Context persistence, server validation and doctor-report display implemented on this branch; feature remains off by default | It is relevant only to the four movement regions. Measurement of snapping coverage, phone checks and any interpretation flags remain open; keep off until the documented conditions are met. |
| Doctor-report muscle completeness | Built for all regions, with limits | Nine non-movement regions use question-based server narrowing; the other four use movement results. The tapped-spot starting value is not included server-side. |

**Deferred by the user's scope for this work:** phone checks, native-language testing, final freeze, review backlog, and GitHub CI/CD
billing checks. They remain outstanding and are not marked done here. The current work branch has not been merged to `develop`.
No PostgreSQL or Docker validation is claimed unless a later run is recorded explicitly.

**D11 policy (Taha, 2026-12-04; implementation on this branch):** A red flag from an unfinished intake immediately creates an in-app
doctor thread. If assigned, it appears to the assigned doctor immediately; if unassigned, it appears in the shared doctor case list,
without a separate notification. Existing overdue visibility rules still apply. An unfinished intake expires 30 days after start;
it is never finalized or treated as SAFE after expiry. Expired records are retained in storage for audit but removed from active lists
and routes return `410 INTAKE_EXPIRED`. This is a product policy decision, not clinician approval.

**2026-11-30: read 0.00 first, then 0.0.** Taha's first phone test found five gaps (PT-1 to PT-5). None is fixed.
**Merged later on 2026-11-30: #104, #106, #108, #109 (with #107) and #110; #100 was merged before them.** Lines below that call
any of these open are history.

**Checked against:** `develop` at `cdafa72` (after #93, #95 and #96) and GitHub on 2026-11-29. #97 and #98 were open when this list was written.

**2026-11-29, later: #99, #101, #102, #103 and #105 are merged into `develop`.** No GitHub review was seen on #101, #102, #103
or #105 before they were merged on Taha's instruction, and none is recorded for #99. All five are in the TEAM-3 backlog, and
none of their tasks is Done by this file's meaning. The merged code was checked on a laptop (**not a CI pass**; PostgreSQL tests
and Docker build not run). Open: **#100** (Zaid, ZD-2; GitHub showed a conflict with `develop` after the merges) and **#104**
(Saud, drafts; to be updated after #100). Where a line below says "in #99" or "in open pull requests", it means merged now.
Taha's next work (TA-7, TA-9 first step, TA-13) is on branch `feature/taha-ta7-ta9-ta13`: **open as #107, no review recorded.**

**2026-11-29, Taha's remaining work (branch `feature/taha-remaining-work`, open as #109, built on #107; no review recorded;
first phone test on 2026-11-30, see 0.0).** Taha's instruction: the plan's open points are agreed, the demo needs no doctor check for its features, Taha checks the
Urdu and Roman Urdu phrases as a native speaker, there is no time for a team meeting, Zaid's and Saud's tasks stay theirs, and
the Exercises tab stays as it is. **Zaid's and Saud's own agreement is not recorded.** No native review has happened yet, so
nothing is marked reviewed. Every new angle, placement and wording stays draft.
- **Historical status at the time:** free text on red-flag questions stayed behind the developer flag (`CLAUDE.md` section 3). This was superseded by T17 and the 2026-12-02 demo decision; see section 0.0000 and the current `CLAUDE.md`.
- **Built:** check-in screen (from My Care; the fixed always-asked hard-stop questions, no typed note, the phone's gate after each
  answer); pain trace state, drawing, screen and list (`EXPO_PUBLIC_PAIN_TRACE=1`); pictures of the 15 knee, ankle and lower-back
  movements (draft test angles, checked in offline renders and tests, never on a phone); map fixes (`docs/trace-measurement.md`);
  typing offered only on safety questions (TA-5 tests moved to the safety screen); Mode A below.
- **Mode A (the nine regions with no movements):** narrowed by questions only (already true; now tested in all nine). When the
  questions cannot separate the muscles, "see a doctor" and "Connect to a doctor" are the main action. A non-urgent case is **not**
  put on the doctor's urgent list by this (the server only raises red flags or chat escalations; the case is in Latest cases).
- **Depth selector (superficial or deep): NOT implemented.** The body has Muscle and Bone only. A depth question exists in
  `mobile/src/dev/followUpQuestions.ts` but nothing asks it, and the scoring ignores a depth answer. The pack's superficial and
  deep layers are a geometry guess, used only to fade muscles lying over a deep one. The narrowing files hold a `depth` per muscle
  that no screen uses.
- **Saud's T8b finding (#106), the skipped second safety question: fixed.** When one typed message opens several questions, the
  safety screen now asks every one before it moves on, also one the normal path skips; a red flag still goes to the urgent screen
  at once. Reproduced by a test that fails without the fix. **It edits the gate folder (`SafetyQuestionnaire.tsx`): Zaid AND
  Saud.** Limit: the waiting questions are kept in memory, so closing the app forgets them (the server still holds its result).
  Saud's other three asks (send `region`, accept `next: null`, use `GET /intakes`) are in #107.
- **TA-8, release APK: NOT BUILT.** Four tries on 2026-11-29: one failed on a download from `dl.google.com` (it worked later);
  one reached the C++ build and failed on the Windows path-length limit (`react-native-reanimated`); two tries to move the C++
  build folder from Gradle were refused by Gradle. Not tried: building a copy of the project from a short folder such as `D:\sk`.
  The `android` folder was made again for SDK 58; the old one is in `D:\shifakinetix\android-sdk57-backup`.
- **Not built, waiting on others:** TA-6 (b) to (d) (SA-7); TA-10 (needs `shared/formats.md` version 4 from all three, a mapping
  file from Zaid, gate-folder and storage changes for both, and SA-8); "not available" disappearing per region (SA-6).

**2026-11-29, PR #99 open** (`feature/taha-ta-batch` into `develop`). #97 and #98 have since been merged (#97 by Zaid with a
review comment; #98 by Saud with no review recorded). TA-2, TA-4, TA-5 with DEC-7 step 1, TA-11 and the sign-in errors part of
TA-7 are **in #99. None is Done:** not merged, not reviewed, not tried on a phone. TA-4 edits the gate folder and DEC-7 changes
a `CLAUDE.md` rule, so #99 needs **Zaid AND Saud**.
Local checks on the branch with `develop` merged in, **not a CI pass:** `npm test` 89 suites, 2316 tests passed;
`test:storage` 92 passed; typecheck passed; lint 0 errors, 62 warnings; `build-region-maps.mjs --check` up to date; gate and
app-signal parity passed; `check_mobile_sync.py` exit 0; `review_pr8_boundaries.py` 4 passed. Server tests, `ruff`, the
PostgreSQL tests and the Docker build were **not** run (#99 changes no file under `server/` or `shared/`).

**What "everything" means.** It was collected from this file, `docs/trace-and-description-plan.md`, `docs/device-test-record.md`,
`docs/doctor-session.md`, `docs/source-verification.md`, `docs/provisional-until-doctor.md`, `docs/person-a-fyp1-final-tasks.md`,
`docs/person-a-handoff.md`, `docs/panel-action-register.md`, `docs/review/region-subregion-ids-for-zaid.md`, the phone-test
lists in the UX findings docs, and review notes on #92 to #97. It was not a line-by-line audit of all code and docs, so something
unrecorded can still be missing. Some items need people outside the team (0.7): finishing the team's tasks does not finish those.

**Words used.** P0 = needed for a safe, working demo. P1 = needed for "every feature in every region". P2 = after P0 and P1, or
cut first. **The priorities are a proposal until all three agree them.** "Done" means merged into `develop`, reviewed by a
different member who read the content, with the named checks run and their result written in the PR.

### Zaid's tasks: status for the demo (2026-12-01, latest; replaces the closing note below)

Draft, awaiting clinician review. Demo only, not for real patients.

**Team decision, as reported by Zaid (not recorded by the others on GitHub):** work is marked Done now and **reviews are done later**. This is an exception to the "Done" rule above. **"Done" here does not mean reviewed**, tested on a phone, checked by a native speaker or checked by a clinician.

| Task | Status | Delivered | Still to do (not claimed) |
|---|---|---|---|
| ZD-2 | Done | Chest and abdomen ask the chest-pressure question (#100) | Phone check |
| ZD-2T | Done | Pain-trace wording approved in English; no depth question (no cited source) | Review; offline message moved to T17; native review under ZD-8 |
| ZD-4 | Done (reduced scope) | Universal screening comparison for 13 regions (#129) | Part (b), moving banks to the shared block: **not built**, moved to later; needs Zaid AND Saud. Review |
| ZD-5 | Done | Pain-zone ids, question 5 map changes (#131, #144) | **Phone check not recorded**; review; no source check of the placements |
| ZD-6 | Done | Decisions on the 17 strings and the short banks; Saud agreed in a message | Review; `formats.md` line out of date |
| ZD-7 | Done | Source check rerun; `additionalSources` on 13 questions (#144) | Review; shoulder "TO VERIFY" sources stay marked; severity and "4 steps" are on the doctor list |
| ZD-R8 | Done | Doctor-list fields, access rules and wording (#129) | Review; Saud's agreement to the fields and rules not recorded; server and phone work are other tasks |
| ZD-S7 | Done | Gap on the doctor list; decision made (#129) | Review. **The pain trace stays off**: its offline and phone conditions are not met |
| ZD-MAP | Done | Phrase-to-question map with tests (#130); nothing reads it | Review; Saud's agreement not recorded; a loader needs its own review |
| ZD-1 | Done (team decision; review to follow) | Zaid reports the reviews were given and approved by teammates outside GitHub | **No review is recorded on GitHub and no reviewer is named here.** Zaid's report only. The reviewers should add their review on the PRs later |
| ZD-3 | Done (team decision; review to follow) | Zaid checked draft phrase lists for the 12 non-shoulder regions; the current server live list and readiness now cover all 13 regions (T17, #166-era work) | Phrase quality/meaning coverage remains separate from readiness; SA-11 is unbuilt. English is enabled for detector-backed typed messaging; native-language testing is deferred by current scope. |
| ZD-8 | Done (team decision; review to follow) | Zaid, a native Urdu speaker, checked all 23 batches (764 rows) in `docs/review/zd8-native-review.md` from their own corrections files; 296 wording changes applied to the app text and data files | **11 rows held** (Zaid flagged the English: #177, #228, #421, #443, #452, #620, #627, #631, #640, #645, #659; no Urdu or Roman Urdu change made to them); 4 Roman Urdu changes not applied because they equal the English (#246, #284, #323, #399); the 33 added warning phrases (live list, PR #156; Saud's review of them is not recorded); the knee and ankle typing wordings Zaid approved on 2026-12-02 are in #160 (merged into Saud's ankle branch) and the lower back ones in #164, both waiting for Saud's ankle PR #157 and Saud's re-check; the safety questions have no Urdu or Roman Urdu text in the app: a machine-written draft of all 239 question wordings is in `docs/review/safety-questions-urdu-draft.md` (not checked by a native speaker, not used by the app; adding it to the question files needs Zaid, Taha and Saud to agree); the help lines and answer choices are not translated yet; no clinician review; not checked on a phone |
| ZD-9 | Done (Zaid's decision; no doctor session held) | Doctor question list prepared (`docs/doctor-session.md`) | **No session with a doctor has happened and no doctor has reviewed anything.** Zaid marked it Done on 2026-12-02, saying the team gave them the authority to decide. No agreement from Taha or Saud is recorded. The questions in `docs/doctor-session.md` stay open for a doctor |

### Zaid's closing decision, 2026-12-01

Draft, awaiting clinician review. Demo only, not for real patients.

Zaid decided that Taha's review is enough to close ZD-2T, ZD-4, ZD-5, ZD-6, ZD-7, ZD-R8, ZD-S7 and ZD-MAP (ZD-2 was already done). This is an exception to the "Done" rule above.
- Taha's GitHub reviews of #129 to #131 say Claude did the checks on Taha's instruction and Taha counts them as their own. They say the downloaded sources, the structure-question claim, Urdu wording (#130), the maps on the 3D body and a phone were **not checked**.
- **No review by Saud is recorded or claimed.** Saud's own group-message agreements are recorded in each task.
- Closed does not mean all work was done: what was not done is written in each task. No clinician or native review is claimed.
- ZD-1 was marked Done on Zaid's report that the reviews were given outside GitHub (see its row). Not recorded as a review by anyone.
- ZD-8 was marked Done on Zaid's native-speaker check of all rows; 11 held rows are listed in its row.
- ZD-9 was marked Done by Zaid's own decision; no doctor session was held (see its row).
- Still open: none of Zaid's 13 tasks. Open items are listed in each row.

### 0.000 Update of 2026-12-01: SD-4 rules, TH-1 and the SD-3 phone side

Draft, awaiting clinician review. Demo only, not for real patients.

**SD-4 rules (built at 5dcc116).** The full text is section 3 of `docs/review/zd-r8-doctor-list.md` (merged by #129). **Taha confirmed on 2026-12-01** Acknowledge (opening or replying is not one), the 5 and 30 minute demo values
(configurable, kept as timestamps, **for a doctor to confirm; no clinician has reviewed them**), and Zaid's five points: a new
red flag after a reply restarts the rules; only an approved reply made available to the patient stops the timers; the first timer
starts at the later of the red flag and the assignment, and an earlier Acknowledge does not count; bad or missing times, or an
unavailable doctor, show a red-flag case to every doctor at once; the urgent screen and Rescue 1122 never wait. Zaid's agreement
was passed on in a message. **Saud's agreement is not recorded.**
- Server and phone assignment/access behavior is present (`assignment.py`, `visibility.py`, T22). The older bullets below that say
  availability, Acknowledge, or `doctorList.access` are missing are historical and superseded at 5dcc116.

**Historical phone work, later integrated on `develop`; implementation present at 5dcc116.**
- **TH-1:** the phone asks for `could_not_run`. When it is true it saves nothing (not even "unknown"), offers no option and says
  the words were not checked. A danger hit and the phone's own phrase check still come first. One existing test now expects the
  new request key. The server part that counts screened text as not run is #140 (merged).
- **SD-3, phone side (for #139):** a send button under the doctor choice, with the existing wording "A doctor can now see your
  answers" (never "seen"). A red flag from this route is not "sent": it stops the app as other server red flags do. After a
  danger sign, a reply written while the case was safe is not shown. Doctors get a "Sent cases" screen with the report and one
  reply; its Urdu and Roman Urdu are machine-written. The server's `lastGateVerdict` is not shown.
  The implementation is present at 5dcc116; phone testing remains excluded from this work.

**My Care earlier-reply warning (Zaid, 2026-12-01; found in the #142 review; not reviewed, not tried on a phone).** With #142 a
replied case can be stopped again. My Care kept showing the earlier reply with no warning. It now shows "Please see a doctor now"
and says the replies below were written before the new warning sign. The history stays. Urdu and Roman Urdu are machine-written.
Zaid approved the English wording (2026-12-01). The phone's doctor list, `available` and Acknowledge are implemented by T22 at 5dcc116.

**Merges (2026-12-01, on Taha's instruction):** #129 to #133, #135 to #138 and #140 are merged into `develop`. **No GitHub
review by another member is recorded for #130 or #131; #132 has Zaid's comment (below); the others were not checked for
reviews.** They go in the TEAM-3 backlog. Saud has said #129 needs two fixes. They were not identified before it was merged:
**ask Saud what they are.**

**Fixed after merging, in #141:**
- **Zaid's review comment on #132** asked for this before merging; #132 was already merged. The phone checked only the first 2000
  characters of a description but counted all of it as checked. It now checks the whole text, with tests. Also: urgent-help
  advice comes first on the consent step, it says words are checked even on Skip or Back, "fingerprint" is replaced, and the
  consent version is `description-on-phone-2`. New Urdu and Roman Urdu are machine-written.
- A test of #136 failed on `develop` once #131 and #136 were both merged (it expected `shoulder.spreads`).
- The phone refused the care levels `SOON` and `ROUTINE` in SD-3's send reply, so every safe send would have failed. Found by
  running the phone's parsers on replies from #139's server code (a local test server), then fixed.
- `CLAUDE.md` section 1 has Taha's two rules of 2026-12-01 (decisions; no doctor agreement).

### Phone screen fixes of 2026-12-02 (`feature/taha-result-sheet`)

Draft, awaiting clinician review. Demo only. **Not reviewed. Local checks only; each fix still needs checking on a phone.**
Asked for by Taha after testing in Expo Go with the developer settings on.

- Fixed a crash ("Too many re-renders") when a 3D stage stayed set after the movement or result screen.
- The final report grows slowly over the 3D body; dragging the handle shows the body again.
- "Any available doctor" now sends the case (SD-3) from both doctor screens. **Since 2026-12-02 both it and a named demo doctor
  use #142's assignment route (see the next block).**
- Leg movements: the sheet opens after one play; the view can be turned, tilted and zoomed. The picture leaves out the legs' joint
  tissue and cuts what crosses the knee or ankle. Thin tendons still show apart in the feet. Presentation only, no clinical review.
- Every fresh start shows sign-in first, with demo doctor and patient buttons (development servers only accept them).
- **Home shows a sample "today's care" and appointment again (Taha's instruction),** each marked "Sample only, not real", and a
  search bar that narrows the quick actions. This reverses the earlier removal.
- Doctor home restyled. The report and escalation reason keep sources, ids, scores and reference text behind "Show sources and
  technical details". The draft and AI labels stay in view. The patient's doctor thread has an off message box with its reason
  (none after a danger sign): patient-to-doctor text messaging is present at 5dcc116; image and voice remain placeholders. Phone checks are deferred.
- New Urdu and Roman Urdu strings are machine-written.

### Taha's remaining work, 2026-12-02 (after #142, #149, #151, #152 and #154 were merged)

Draft, awaiting clinician review. Demo only. Built by Claude on Taha's instruction. **Not reviewed by another member, not tried on a
phone.** One line per task, updated as each is done.

| Task | Status |
|---|---|
| #148 brought up to date | `develop` merged into `feature/taha-result-sheet` (clean). |
| T22 doctor list and choice (SD-4/SD-5 phone side) | **Built on #148.** `GET /doctors` with `available` (strict parser: one unmarked or odd entry refuses the list); an unavailable doctor is marked "Not available" and cannot be chosen; approved availability note. "Any available doctor" and a named demo doctor both use `POST /intakes/{id}/assignment`; "sent" only on the server's word; a red flag is never sent. `doctorList.access` is now Zaid's approved after-SD-4 wording. New `doctorList.notSent` English (draft) with machine-written ur/roman. Tests: `liveDirectory`, `doctorList`. |
| SD-4 doctor side (Take, Acknowledge) | **Built on #148.** The doctor thread and sent cases show who has the case; Take only for a case offered to any available doctor, Acknowledge only when the server allows it, with "opening the case is not an acknowledgement". New `doctorCase` strings: draft English, machine-written ur/roman. Test: `caseAssignment`. |
| T22 description sender | **Blocked:** SD-8 (no server route). |
| Doctor screen redesign (tabs, case cards, assessment panel, audit view; server `selection` on the doctor report) | **Integrated on `feature/taha-demo-doctor-redesign`; draft PR to `develop` pending.** The report and audit put readable clinical summaries first and tuck rule codes/action identifiers into technical details. The original redesign branch recorded 20 failing mobile tests due to changed list order, per-case gate requests and report text; this integration has not rerun tests. Phone review remains pending. |
| TA-6 (b) to (d) early upload, phone side | Built at 5dcc116 (`mobile/src/server/earlyUpload.ts`); phone checks are deferred. |
| T21 patient message box (DEC-9 conditions) | Core text messaging is present via the chat route and `MyCareThread`, English only; image/voice remain placeholders. |
| T17 red-flag typing without the dev flag | Implemented in `develop`; the follow-up branch adds matching English-only guards for typed AI chat and description paths. Focused server tests for those guards: 92 passed; mobile Jest unavailable because `node_modules` is absent. Broader mobile verification remains open. |
| TA-3 / TH-6 phone checks D1 to D46, demo flow record | **Cannot be done here:** no phone is connected. Taha runs them in Expo Go. |

### 0.00 Decisions, merges and plan of 2026-11-30 (R1 to R8). Read this first

Draft, awaiting clinician review. Demo only, not for real patients. Where this section differs from anything below, this section
is right.

#### Decisions by Taha (2026-11-30)

**This is a demo build: no dev-only flags, and no Zaid, Saud or doctor sign-off is required.** No sign-off is claimed anywhere.
`CLAUDE.md` sections 3 and 6 were amended for S1. Its sections 2 and 8 (reviewers for gate and frozen files) were **not** changed.
New work does not touch `mobile/src/gate/*`, `shared/` or the answer model: where that blocks something, write a change request
under `docs/review/` and use an adapter. An adapter that has no server behind it sends nothing and never says "sent", "checked",
"matched" or "seen".

| ID | Decision |
|---|---|
| S1 | Typing on red-flag questions is ON in the demo, with the safety floor in current `CLAUDE.md` section 3. Implementation is present; this branch adds English-only checks at the remaining typed-message entry points. Focused server tests passed (92); mobile Jest was unavailable because `node_modules` is absent. |
| S2 | DEC-7 stays: if the matcher did not run, nothing is saved and the buttons stay |
| S3 | The patient's muscle list is unordered, with no bands, bars or body labels, on the shoulder screen and in the chat report |
| S4 | The phone blocks Approve while a draft reply is flagged. The server block is Saud's (SD-1) |
| S5 | The urgent screen stays as it is. Logged: it shows more than `CLAUDE.md` section 3 allows (reasons, review buttons, explanation text, hospital search) |
| S6 | Pain trace order: pick "one point" or "multiple muscles", tap the main spot, confirm, red-flag questions, gate, and only if SAFE the trace |
| S7 | **Known safety gap, for the doctor list:** a trace into another region never asks that region's own red-flag questions. The demo shows a doctor-facing flag and fixed "talk to a doctor" guidance, with no care-level change |
| S8 | Write the formats version 4 change request. Adapters send nothing until the server validates |
| S9 | Screens are on everywhere. Typing only where danger phrases can be checked, with the reason shown |
| Limits | Software policy, not medical thresholds: at most 6 trace follow-up questions (within the existing cap of 9); more than 8 candidates is "too many"; trace weight 0.03; 12 tap stops; depth weight at most 0.03 |

#### Requirements

State **with T1 to T16 and T18 to T20** (T1 to T9 merged by #111 to #120; T10 to T16 and T20 merged by #121 to #128; T18 and
T19 open as #132 and #133, **not merged**). "Built"
means code and local tests only: **nothing is reviewed or tried on a phone.**

| ID | Requirement | Built | What is left |
|---|---|---|---|
| R1 | Pinpoint, questions, then AI chat or doctor thread; the doctor sees threads | Region-aware chat banks and safe/unclear doctor send/reply flow are present | Any remaining work belongs to D11 for unfinished records and the separate open items in section 0.0000 |
| R2 | "One point" or "multiple muscles"; multiple shows the trace | Built on the phone (T10 to T13, merged). **Off in the demo settings** until ZD-S7 is met | Doctor sees nothing of it (SD-8); ZD-S7 conditions; no depth question (no approved wording) |
| R3 | Own words on every red-flag and narrowing question, confirmed by tap | Red-flag typing safety-floor implementation is present; focused server tests passed (92), but mobile Jest was unavailable. `CLAUDE.md` conflicts with current code; typed-description phrase map has no runtime loader | Update `CLAUDE.md`, rerun mobile tests when dependencies are available, and complete typed-description runtime flow (SA-8 / TA-10) |
| R4 | Questions, report and the "AI chat or doctor?" question in one chat thread | Built: report and question in the thread, choices kept; check-in and connect-to-a-doctor use the chat look (T8, T20) | They are still separate routes |
| R5 | One chat interface for patient and doctor; doctor composer has image and voice placeholders | Patient-to-doctor text composer and thread flow are present; image/voice are placeholders | Implement image/voice handling only if retained in scope; patient-to-doctor text messaging itself is built |
| R6 | Red flag: notes, pinpoint, answers, draft suggestion. Safe: report and differential. Never to the patient | Report flow is region-aware; typed description and trace delivery remain incomplete | Complete description and trace server/doctor handling only if kept in scope; never expose doctor-only material to patients |
| R7 | All screens wired, with adapters; demo flags on; banner, draft labels and gate unchanged | Partial: demo settings and the Expo Go start script (T19, #133, open) | T17, T22; the full-flow record is all Pending |
| R8 | Doctor list inside the chat thread, then a thread with that doctor | Doctor selection, safe/unclear handoff and SD-4 assignment/access implementation are present | Remaining abandoned-record policy is D11; attachment handling remains placeholders |

**R8.** After the patient chooses "talk to a doctor", the same chat thread shows a list of demo doctors that are clearly fake,
with "any available doctor" as the default. The patient picks one and confirms. Only after the server acknowledges does the case
go to **that** doctor only, and a patient and doctor thread opens with the same chat interface. A red-flag case carries notes,
pinpoint, red-flag answers and the draft suggestion; a safe case carries the full report and differential, doctor only. The
doctor's list shows only assigned threads. **The urgent screen, Rescue 1122 and SOS never wait on the list.** The fixture adapter
sends nothing and never says "sent".

**Doctor list, version one (Taha, 2026-11-30).** **Matching a doctor to the patient's condition or symptoms is future scope.** The
patient is shown the doctor list: the same demo doctors for every case, in a fixed order, with no filtering, ranking or
"recommended for you". "Any available doctor" is preselected. Each is clearly fake and marked "Demo, not a real doctor". While
no server is connected, confirming says it was not sent.

**Red flags before assignment (Taha, 2026-11-30; for SD-4).** An uploaded red flag already reaches the doctors' list before the
patient chooses anyone (SA-3). **A red flag stays visible to every doctor until it is assigned to one.** It is never hidden
while waiting for a choice, and "any available doctor" leaves it visible to all until one takes it.

**SD-4 access rules (Zaid and Taha, 2026-12-01, in messages; implementation built at 5dcc116).** Full text:
`docs/review/zd-r8-doctor-list.md` section 3. In short: a case with no danger sign goes to the chosen doctor only; a red-flag case
is shown to every doctor if not acknowledged within 5 minutes, or not replied to within 30 minutes after that (configurable demo
placeholders), and at once if the settings or timestamps are bad or the doctor is unavailable. Unassigned cases are left as they
are, which differs from the SD-4 task line below (hidden unless red flag).

#### Merged on 2026-11-30, on Taha's instruction

**No review by Zaid or Saud is recorded for any of these. Claude read #107, #108 and #109 on Taha's instruction; that is not a
member's review and does not meet "Done".** All go in the TEAM-3 backlog. **#108 changes frozen core and a gate evaluator, and
#109 changes the gate folder; their own text asks for Zaid AND Saud, and neither review exists.** CI jobs did not run (on #109 all
five failed within seconds; their logs were not read). Checks were local, **not a CI pass**. PostgreSQL tests and the Docker build
were not run. Nothing was tried on a phone.

| PR | What | Checked before merging |
|---|---|---|
| #108 | A typo in `includes` can no longer drop `chest` and `breathing` | With #106 and #110: `pytest -q` 5996 passed, 18 skipped; ruff; gate parity; phone gate tests 776 passed |
| #106 | SA-2 results and Saud's status (docs) | as above |
| #110 | Server readiness tests for typed features; nothing switched on | as above |
| #104 | Historical merge note: S10 phrase drafts were not loaded at that time. Since then, all 13 regions are live in the detector at 5dcc116 (see 0.0000) | Draft, phrase, all-region and readiness tests 721 passed; ruff |
| #109, with #107 | Phone work of #107 and #109, plus fixes for seven review findings | Phone: 2608 tests, storage 103, typecheck, lint 0 errors (67 warnings), gate parity; real-server sync 9 passed on the fixed branch before the later merges. Server and `shared/` files are those of `develop` |

**The seven fixes (in #109):** a check-in's danger or unclear result now stops the assessment, offline too, with an append-only
log on the phone that is restored after a restart; "Connect to a doctor" after a check-in acts on the checked assessment and never
reports an unsent check-in as sent; the doctor list re-checks a recorded SAFE that has a conversation; My Care opens a newly sent
assessment and always offers the newest; "Change" replaces the safety screen; a category result in a questions-only region no
longer says the questions could not tell muscles apart. Limits: a check-in stop is not released for that assessment; a check-in
that failed to send is not queued once the screen is left. Two new strings have machine-written Urdu and Roman Urdu.

**Historical review findings from 2026-11-30 (Taha unless named; confirm against current code before reopening):** My Care has no retry when the list fails; the doctor list can say "older" cases
are missing when a newer one is; it can send many gate requests at once; two same-day assessments of one area look identical in My
Care; a second finger or Undo can leave part of a trace line after the finger left the body; the moving leg picture has no
screen-reader label; a typed message that opens a question still stacks a safety screen (`chat/live/writeInFlow.ts`, not
reproduced); the `include` typo was fixed in #108. The current universal-block status is in section 0.0000.

#### Taha: remaining work, in PR order

**Order (Taha, 2026-11-30):** T1 to T7, then **T6 -> T7 -> T8 -> T9 leads to the doctor list**: T8 and T9 come before the pain
trace (T10 to T13) and typing (T14 to T18). The table is in that order.

One branch and PR each, `feature/taha-<name>`. "Protected" means it needs a change in `mobile/src/gate/*`, `shared/` or the answer
model.

| # | Branch | Work | R | Blocked by | Protected |
|---|---|---|---|---|---|
| T1 | `assistant-intake` | AI chat only on the open, uploaded assessment (`app/report/assistant.tsx` uses the latest upload; not reproduced) | R1 | none | no |
| T2 | `home-cleanup` | Remove the made-up "Dr. Demo A" appointment on Home | R1, R7 | none | no |
| T3 | `change-request` | `docs/review/` change request: formats v4, saved hold, trace, description, doctor fields, R8 | R3, R6, R8 | none | proposes `shared/` changes only |
| T4 | `flow-invariants` | Tests first: gate output equal with any trace (13 banks), A_only never reaches movements, shoulder flow unchanged | R2, R7 | none | no |
| T5 | `doctor-case-view` | Existing doctor report inside the thread; correct the draft's label; block Approve while flagged (S4) | R5, R6 | none; server block SD-1 | no |
| T6 | `patient-result-safe` | S3 | R6 | none | no |
| T7 | `chat-view` | One conversation interface; doctor composer with disabled image and voice | R5 | none | no |
| T8 | `chat-handoff` | Report and "AI chat or doctor?" as bot messages; handoff adapter says "Not sent" | R1, R4 | T6, T7; live send SD-3 | no |
| T9 | `doctor-list` | R8 screens and adapter, after chat handoff. Fake demo doctors; "any available doctor" default; urgent actions never wait; no matching by condition (future scope) | R8, R5 | T8; live use SD-3 to SD-5; wording ZD-R8 | no (change request for new fields) |
| T10 | `pinpoint-extent` | "One point" or "multiple muscles"; fork answer values unchanged | R2 | none | no |
| T11 | `trace-input` | Tap in order up to 12 (each tap now uses one of 8 strokes); list when 3D fails | R2 | T10 | no |
| T12 | `trace-split` | Candidate set and fixed-question choice, pure logic | R2 | T4 | no |
| T13 | `trace-narrowing` | Wiring, clusters, flags, fixed guidance (S7) | R2, R6 | T11, T12; guidance text ZD-2T; doctor sees it after SD-8 | no |
| T14 | `typed-availability` | Say before typing where it is unavailable, chat and narrowing too (S9) | R3 | T8 | check: some of the safety screen is in the gate folder |
| T15 | `local-detector` | Historical T15 plan for phrase parity; current region readiness is summarized in 0.0000. Do not use this old plan row to infer current red-flag typing safety-floor status | R3 | T3 | no (reads `shared/`) |
| T16 | `typed-hold` | Hold saved with the intake, survives Back and restart; local save | R3 | T15 | **possibly:** "counts as Not sure for the gate" may need a gate input. Change request first |
| T17 | `red-flag-typing` | Reconcile the current every-build typing setting with `CLAUDE.md` and verify every safety-floor item with tests before marking done | R3, R7 | current gate/phrase/matcher behavior; early upload is built | possibly, as T16 |
| T18 | `description-ui` | Consent, description screen, fixture adapter, doctor view accepts the new keys | R3, R6 | T16; live use SD-8 | no (formats v4 is a proposal) |
| T19 | `demo-build` | Demo settings and flags; full-flow record. **Release APK dropped** (Taha, 2026-11-30: testing in Expo Go) | R7 | the rest | no |
| T20 | `thread-gaps` | Check-in and connect-to-a-doctor inside the chat interface; keep the thread's choices after leaving. Emergency actions never wait | R4 | none | no |
| T21 | `patient-composer` | Core patient-to-doctor text messaging is present at 5dcc116 via the chat route and `MyCareThread`; image/voice remain placeholders | R5 | optional image/voice work | no |
| T22 | `live-adapters` | Replace the fixtures with the real routes, one PR for each (the phone accepts new keys before the server sends them). **2026-12-02: doctor list and choice done on #148; description sender waits on SD-8** | R7, R8 | SD-3 to SD-5, SD-8 | no |

**Status 2026-11-30: T1 to T9 are built and open as stacked pull requests into `develop`. Merge in number order.** #111 plan,
#112 T1, #113 T2, #114 T3, #115 T4, #116 T5, #117 T6, #118 T7, #119 T8, #120 T9. **None is Done:** not merged, not reviewed, not
tried on a phone. Local checks on the stack up to T9, **not a CI pass:** `npm test` 106 suites, 2706 tests passed; `test:storage`
103 passed; gate and app-signal parity passed; real-server sync 9 passed. After that run four unused imports were removed; 201
affected tests, typecheck and lint (0 errors, 67 warnings) passed. No file under `mobile/src/gate/`, `shared/`, `server/` or
`scripts/` changed, and the server suite was not run again. T8's own branch did not get a full run. CI did not run: GitHub's note
on a failed job of #111 says the account's payments failed or the spending limit must be raised.

- T2 also removed the "Today's care" card, which said a doctor was reviewing the patient's report.
- T5: Approve is on only for the server's untouched fixed draft, or a version this phone saved with no warning. The memory of that
  check is lost when the app closes (then save again). **The server still approves a flagged reply: SD-1.**
- T6: the screens are fixed. **The same three muscles are still chosen by score**, and the unused `CandidateStrip` component still
  draws bands (no screen shows it). The server's own patient lists are still in score order: SD-12.
- T7: the patient's thread with a doctor is still read-only apart from the fixed message (R5; SD-3, SD-11). The AI chat and the
  doctor screens are still separate screens until T8.

**T8 and T9 notes:**

- T8: the report is the bot's messages, and "AI chat or doctor?" is asked under it; the chosen chat opens in the same thread.
  `/report/choice` and `/report/assistant` show that thread. **Still separate screens:** check-in, and `/report/doctor` (from the
  urgent and unclear screens, My Care and "Talk to a doctor"). The thread's picks are not kept after leaving the screen. AI chat is
  still offered in areas where the server refuses it (T14).
- T9: the list is in the thread and on the connect-to-a-doctor screen, below the emergency call and the send button. The built-in
  adapter **sends nothing**. The urgent screen and SOS do not use it. No matching by condition.
- **Important for R8 and SD-4: choosing a doctor does not limit who sees a case.** Assessments upload automatically, and every
  doctor account can already open all of them (Latest cases), whatever the patient picks. "Only that doctor" is not true until SD-4,
  which must cover the assessment list and reports as well as threads.
- The keyboard over the AI chat inside the sheet is unverified (device check).

**Status 2026-11-30, later: #111 to #120 are merged into `develop` on Taha's instruction** (merge commit `dc62fc0`, the same files as
the tested top of the stack). No review is recorded and CI did not run: they go in the TEAM-3 backlog.

**History, before the merge of #121 to #128 (see the next block).** T10 to T16 and T20 were built on branches stacked on `develop`, in this order: `pinpoint-extent` (T10), `trace-input`
(T11), `trace-split` (T12), `trace-narrowing` (T13), `local-detector` (T15, built before T14 because T14 uses it),
`typed-availability` (T14), `typed-hold` (T16), `thread-gaps` (T20). **None is Done:** not pushed, not reviewed, not tried on a
phone. Local checks on the top of the stack, **not a CI pass:** `npm test` 112 suites, 2813 tests passed; `test:storage` 107 passed; lint 0 errors, 67 warnings; typecheck; gate and app-signal parity; real-server sync 9 passed; the new server parity test with the docs and shoulder phrase tests 124 passed; ruff. After that run one fix was added to T15 (an engine without Unicode pattern properties turns the typed check off instead of stopping the app) and the later branches were rebased onto it: 86 typing tests, typecheck and lint passed. The full server suite was not run. No file under `mobile/src/gate/`, `shared/`, `server/app/` or `scripts/` changed.

- T10: the second question follows "I can point to it". **The pain trace is now on in every build** (`EXPO_PUBLIC_PAIN_TRACE=0`
  turns it off). The choice and the trace are kept in memory: after a restart no trace is offered.
- T11: 12 taps have their own limit beside 8 drawn lines; also fixes the #109 finding about cancel and undo.
- T13: the chosen questions replace the muscle list only when the trace picked some. **The guidance wording is a draft (ZD-2T).**
  The depth question was not added: there is no approved, sourced wording. Flags are not sent: **no doctor sees a trace** (SD-8).
- T14: the AI chat now says before typing where typed words cannot be checked, and requests nothing (the phone side of PT-5).
- T15 (historical): the phone/server phrase parity plan predates T17. Current server region readiness is all 13; exact matching and the separate T17 floor conflict remain as described in 0.0000. `server/tests/test_phone_detector_parity.py` retains parity cases. Phone verification is deferred.
- T16: the hold blocks every screen that needs SAFE until a new saved answer to that question. **It is not literally "Not sure for
  the gate":** that would need a gate change (see the change request, section 1). A hit on a question the app can fill in by itself
  is treated as unmapped ("see a doctor now"). Words typed before an assessment exists open the question but are not saved as a
  hold. The current code is reported to offer red-flag typing in every build; the floor and `CLAUDE.md` conflict is tracked in 0.0000.
- T20: check-in and connect-to-a-doctor are still their own routes, drawn as chat. The thread's choices are kept in memory.

Phone side of early upload (TA-6 b to d) goes with SD-6. Device checks (below) and TA-3 stay Taha's.

**Status 2026-11-30, evening: #121 to #128 (T10 to T16, T20) are merged into `develop` on Taha's instruction** (merge
commits; `develop` at `2d4c76d`). **No GitHub review is recorded on any of them. CI did not run** (GitHub: the account's payments
failed or the spending limit must be raised). All go in the TEAM-3 backlog. Nothing was tried on a phone.

- **Before merging #121 to #123** (head of #128, `98f3481`): `npm test` 113 suites, 2814 passed; storage 107; typecheck; lint
  0 errors, 67 warnings; gate and app-signal parity; real-server sync; `review_pr8_boundaries.py` 4 passed; ruff; full
  `pytest -q` 5997 passed, 18 skipped.
- **Zaid's review comment on #124 (asked for a fix first):** the outside-area warning showed for a trace wholly inside a chosen
  chest, abdomen or head, and did not show for a point that could be inside or outside, or had no area. **Fixed in `c4359ff`:**
  the warning shows only when part of the path is, or may be, outside the chosen area; **an unknown point shows it too** (Taha's
  branch decided this); Zaid's approved English wording is in the app, with the machine-written Urdu and Roman Urdu from his
  file. The doctor-only flags are unchanged. **#124 to #128 were then merged before Zaid checked the fix again.** Before merging,
  on `develop` plus the fix plus the top of the stack (the same files as `2d4c76d`): `npm test` 2821 passed; storage 107;
  typecheck; lint 0 errors.
- **Zaid's note on #128:** no blocker in the parts of #125 to #128 he reviewed. He saw one `chatSafety` test fail once (its file
  then passed 3 times) and **3 TypeScript errors, not reproduced here** (`npx tsc --noEmit` was clean). For later: adding phrases
  for another area turns typing on in the phone before the server enables that area. Keep the two in step.
- GitHub deleted the merged branches on the remote. Taha's local copies are kept.

**T18 (`feature/taha-description-ui`, open as #132, not reviewed):** after SAFE (and after the trace when there is one), an
optional description with its own consent, a skip at every stage, and typing only where phrases can be checked (the shoulder);
elsewhere the screen says why. Typed words are checked on the phone on Save, on skip, on Back and when the app goes to the
background; a hit holds its fixed question (T16). **The built-in sender sends nothing, and the words are kept in memory only.**
So the consent wording is **not** the plan's: it says nothing is sent, and has its own version, which must change before anything
is sent. The doctor view accepts the proposed `description` and `lateHits` keys (formats version 4 is still only a proposal).
`EXPO_PUBLIC_DESCRIPTION=0` turns the step off. Not built: translation, proposed fields (no approved choice lists), upload,
saving the text across a restart. Urdu and Roman Urdu are machine-written. One test file gained the new step before its old
route checks.

**T19 (`feature/taha-demo-build`, open as #133, stacked on #132, not reviewed):** a `demo` profile in `mobile/eas.json`
(`EXPO_PUBLIC_PAIN_TRACE=0`, description and chat UI on, local http allowed), `mobile/scripts/start-demo.ps1` to start Expo Go
with those settings and no developer switch, and `docs/demo-flow-record.md` (**every row Pending**). **No release APK, on Taha's
instruction (2026-11-30): Taha tests in Expo Go.** An 85 MB copy at `D:\sk`, made for the dropped APK build, is still there and
can be deleted by hand.

Local checks on the T19 branch, which holds T18, **not a CI pass:** `npm test` 116 suites, 2853 passed; storage 107; typecheck;
lint 0 errors, 67 warnings; gate and app-signal parity; real-server sync 9 passed. No file under `mobile/src/gate/`, `shared/`,
`server/` or `scripts/` changed.

**ZD-S7, the six conditions** (Zaid's provisional decision, in #129): 1 wording in the app: done. 2 no warning inside a chosen
chest, abdomen or head: done, tested. 3 warning for a point that may be outside: done, tested. 4 offline, trace and result
screens, Rescue 1122: both screens show it and it needs no network (from the code); **not checked offline on a phone**. 5 nothing
says a doctor sees the flag: no such string was added. 6 phone check: **not done**. So the demo settings keep the trace off.

**Zaid's open pull requests, not merged** (his order: #129, then #130, then #131, "after approvals"; none is recorded):
#129 (ZD-4, ZD-6, ZD-7, ZD-2T, ZD-R8, ZD-S7), #130 (`shared/description_phrase_map.json`, new, needs all three), #131 (ZD-5
maps, Taha and Saud). **Claude checked #131 for Taha (not a member's review):** the knee, ankle and lower-back map changes are
the five his note describes and nothing else; `build-region-maps.mjs --check` is up to date; 1181 map, zone and picking tests
passed; the real-server sync check failed once with its output not kept, then passed 9 of 9. Nothing was looked at on the 3D
body. The missing "spreads or travels" is real: the chip is offered for every area, but the ankle and shoulder lists have no
`spreads` id, so the tap is dropped (`movement/painZones.ts`, `locationFields`).

**Saud (message of 2026-11-30, passed on by Taha; not checked in code, and not in a pull request):** SD-1, SD-9, SD-12 and the
server part of SD-2 are built. **The phone must accept the new `could_not_run` answer before it sends `report_unavailable: true`,
and save nothing when it gets it.** This was written before SD-3 implementation. At 5dcc116 safe/unclear send and reply are implemented; Saud's proposal was a separate "sent" state, supported
by the phone first; AI chat stays available after sending and a later red flag still escalates; the patient sees a fixed message
that does not promise a doctor has seen it. **Not decided by Taha yet.** **Saud also says the new red-flag typing rule
(`CLAUDE.md` section 3) is recorded as Taha's decision only: it must not be counted as Saud's agreement.**

**Zaid, later the same day (message passed on by Taha; no GitHub review recorded):** he tested the #124 fix and his checks on
`develop` passed after the five merges. **Keep the warning for unknown points for now**, and check on a phone how often it
appears. **Keep the trace off until every ZD-S7 condition is met.** He says Saud and he agree that the shoulder uses `spreads`
and `elsewhere`, without a prefix; it needs a `shared/formats.md` note. **Taha has not agreed yet** (Saud's agreement is as
Zaid reports it). He plans to add the ids and the note to #131 and asks Taha to make the phone change, and to review #129,
#130 and, after the update, #131. **Found while checking:** the shoulder list has neither id, while the phone builds
`shoulder.spreads` and `shoulder.elsewhere` (from the code), so **both shoulder taps are dropped today**.
His 3 TypeScript errors are in `app/(tabs)/_layout.tsx` and `screens/model3d/loadPack.ts`. They are not seen here, where the
installed packages match `package-lock.json` (`expo-router` 58.0.32, `expo-file-system` 58.0.14, which has `readBytesSync`).
Likely older packages on his computer (**not verified**): run `npm ci` in `mobile/` and check again.

**New Taha work from these:**

| ID | Work | Blocked by |
|---|---|---|
| TH-1 | Phone side of SD-2: accept `could_not_run`, then send `report_unavailable: true`, save nothing when it comes back | Saud's pull request |
| TH-2 | Answer Saud on the "sent" state (SD-3) | Taha's decision |
| TH-3 | ZD-5: **if Taha agrees** to Zaid's proposal, the phone sends `spreads` and `elsewhere` without a prefix for the shoulder. The ankle still needs `ankle.spreads` (or the chip hidden there) | Taha's answer; the ids and `formats.md` note in #131 |
| TH-4 | ZD-R8 wording: the "every doctor account can open your answers" line, and the changed sent and failed strings | #129 merged |
| TH-5 | Done: Zaid reports he tested the #124 fix | none |
| TH-6 | Run `docs/demo-flow-record.md` in Expo Go, including the trace rows (ZD-S7 condition 6) and how often the unknown-point warning appears | a phone |
| TH-7 | Review #129 and #130; review #131 after Zaid's update | #131: Zaid's update |

**Status 2026-12-01: #134 (Saud: SD-1, SD-2 server, SD-9, SD-12) is merged on Taha's instruction** (`develop` at `d788cbd`).
Claude reviewed it for Taha (**not a member's review; no GitHub review is recorded**; TEAM-3 backlog). No blocker found. Run
on the PR head, which equals `develop` after the merge: full `pytest -q` **6057 passed, 18 skipped**; ruff; gate and
app-signal parity; boundary tests 4; real-server sync 9. PostgreSQL and the Docker build not run (Saud reports 711 PostgreSQL
tests passed). Question left for Saud: text that looks like an instruction returns `could_not_run: false` although no model
reads it.

- **SD-3 agreed by Taha (2026-12-01, and sent to Saud):** a separate "sent" state; the phone accepts it first; AI chat stays
  available; a later red flag still escalates; the patient message does not promise a doctor has seen it. Not built.
- **Pain zone ids:** Taha agrees to `spreads` and `elsewhere` without a prefix for the shoulder; Saud suggests the same and
  `ankle.spreads` for the ankle; Zaid proposed it (his and Saud's words as passed on by Taha). The ids and the `formats.md`
  note are still to be added (#131).
- **SD-8:** the phone accepts only `description` and `lateHits` (#132). Trace keys would make it **refuse the whole doctor
  report**, so the server must not send them before the phone accepts them.

**Taha's tasks built on 2026-12-01, open as #135 to #138, stacked on #133 in this order, not merged, not reviewed, not tried on
a phone:**

| Branch | Task | What |
|---|---|---|
| #135 `feature/taha-doctor-list-wording` | TH-4 | The list says choosing does not limit who sees the answers; new sent and failed words. Zaid's approved English from #129 (unmerged) |
| #136 `feature/taha-shoulder-zone-ids` | TH-3 | The shoulder sends `spreads` and `elsewhere` without a prefix. Both stay dropped until the shared list has the ids (#131). The ankle needs no phone change once `ankle.spreads` is listed |
| #137 `feature/taha-review-fixes` | review findings | My Care retry; same-day entries show the time; the doctor list asks 4 safety checks at a time (software policy) and no longer says the missing cases are older; the moving leg picture has a screen-reader name. The trace line finding was already fixed by T11, with tests |
| #138 `feature/taha-demo-polish` | demo | Home search bar removed (it did nothing); booking says it is not in the demo; the server connection, access, case list, report header and audit screens are translated (machine-written, not native-reviewed). Developer-only patient server screens, case names and server error texts stay English. The Exercises tab is unchanged |

Local checks on `feature/taha-demo-polish`, **not a CI pass:** `npm test` 118 suites, 2867 passed; storage 107; typecheck;
gate and app-signal parity; real-server sync 9; lint 0 errors (69 warnings, then 67 after the last fix, with typecheck and the
52 affected tests rerun). No file under `mobile/src/gate/`, `shared/`, `server/` or `scripts/` changed. These branches do not
yet hold #134.

**Claude's check of #129 and #130 for Taha (TH-7; Taha's own review is still needed; nothing was posted on GitHub):**
- #130: no blocker. All 24 live phrase entries are mapped once; every target exists, takes a tap and is a danger answer; 12
  regions are `universal_only`. **Note:** nothing reads the map at runtime. Region chat/check-in/matcher readiness is now all 13;
  the map's typed-description screening remains unfinished (SA-8).
- #129: ruff (server) passed; 53 related tests with #130 passed; the generated screening table is up to date; the ZD-S7
  hard-stop counts match the banks; merges cleanly with `develop`, #133 and #134. **Out of date since `c4359ff`:**
  `zd-s7-trace-other-regions.md` (says no condition is met and reads #124 as open) and the "fix #124 needs" part of
  `trace-wording-zd2t.md`. Not checked: the 35 downloaded sources, and the claim that three regions' structure questions can
  never give a muscle result. **Saud says #129 needs two fixes; they are not on GitHub and not known here.**

**Phone testing (Taha, 2026-12-01; excluded from this work):** TH-6 checks screens for all muscles. Chat and matcher region readiness
is now present for all 13; doctor send/reply and assignment implementations are present. Device verification remains deferred.

#### Zaid: remaining work

| ID | Work | R | Blocked by | Protected |
|---|---|---|---|---|
| ZD-S7 | **DONE (team decision 2026-12-01; review to follow).** Closes the decision only: the unmet conditions stay, so the demo keeps the trace off. Put the S7 gap on the doctor list and decide whether flag and guidance are enough. **On the list (row 28). Zaid approved the provisional decision (2026-11-30): the trace stays in the demo only if its six conditions are met, else build with `EXPO_PUBLIC_PAIN_TRACE=0`. None is met yet:** `docs/review/zd-s7-trace-other-regions.md`. No doctor sees the flag yet (SD-8) | R2, R6 | a clinician | a fix would change gate flow: **yes** |
| ZD-2T | **DONE (team decision 2026-12-01; review to follow).** First closed on Taha's decision (group message; Zaid and Saud also agree to no depth question). Taha's review of #129 is on GitHub: checks done by Claude on Taha's instruction, which Taha counts as their review. The offline message (section 3 of the note) moves to T17; native review stays under ZD-8. Wording for trace guidance, the depth question (sourced) and offline text. **English wording approved by Zaid (2026-11-30), not yet in the app, native review not done (#129 merged):** `docs/review/trace-wording-zd2t.md`. **Depth question: not asked, no cited source.** Saud agrees the wording task can close without it (Saud's group message of 2026-12-01, passed on by Zaid; not recorded on GitHub). No GitHub review recorded. The #124 fix is merged | R2, R3 | none | question files: **yes** if added to `shared/` |
| ZD-R8 | **DONE (team decision 2026-12-01; review to follow).** Server, app and native review work is not part of this closing. R8 list fields and patient wording (what a patient may see about a demo doctor). No matching by condition in version one. **Fields and first English wording approved by Zaid (2026-11-30); the SD-4 access rules and the new wording for after SD-4 approved 2026-12-01 and the two availability strings (2026-12-01); not in the app. Saud names the availability field `available` (Saud's group message of 2026-12-01, passed on by Zaid; not recorded on GitHub); Saud's agreement to the other fields and section 3 is not recorded; native review not done:** `docs/review/zd-r8-doctor-list.md` | R8 | none | formats: **yes** if a new format |
| ZD-3 | **DONE (team decision; review to follow).** Phrase lists for the 12 other regions; all 13 regions are live in the server detector at 5dcc116 | R3 | none | **yes** (`shared/red_flag_phrases.json`) |
| ZD-MAP | **DONE as data (team decision 2026-12-01; review to follow).** Description phrase-to-question mapping; `shared/description_phrase_map.json` has tests but no runtime loader. All 13 regions map chest and breathing; shoulder has six additional topics. Runtime description screening remains open under SA-8 / TA-10. | R3 | T3 | **yes** (new `shared/` file) |
| ZD-8 | Native Urdu and Roman Urdu review of new strings | R7 | a native speaker | no |
| other | ZD-4 to ZD-7 and ZD-9 in 0.5a | | | |

#### Saud: remaining work

| ID | Work | R | Blocked by | Protected |
|---|---|---|---|---|
| SD-1 | **Server blocks approval** of a reply the text filter flags (drug, dose, definite diagnosis). Today it only warns, so a patient can receive it (S4) | R6 | none | no |
| SD-2 | The matcher says when it **could not run**. Today an unavailable or failing model returns plain "unknown", and the phone saves Not sure, against DEC-7 | R3 | none | no |
| SD-3 | Send safe and unclear cases to a doctor, and let the doctor reply (PT-1) | R1, R5, R8 | none | no |
| SD-4 | **R8: server-side assignment and access check.** Today any doctor account can open any assessment and thread. Case goes to the chosen doctor only; the thread list shows only assigned ones, **except that an unassigned red flag stays visible to every doctor**; "any available doctor" leaves the case unassigned until a doctor takes it | R8, R6 | SD-3 | no |
| SD-5 | **R8: doctor directory endpoint** (demo doctors, clearly fake; the phone expects `{id, letter, demo: true}` and refuses a list with an unmarked entry) | R8 | ZD-R8 | formats: **yes** if a new format |
| SD-6 | Early upload, server side (SA-7), so a new assessment exists during the safety questions | R3 | DEC-3 open questions | no |
| SD-7 | Typed features per region (SA-6); matcher accepts narrowing questions. **Draft PRs: the matcher accepts narrowing questions (`docs/server-api.md`, "The matcher and narrowing questions"); the knee and the ankle are switched on in separate draft changes, not merged until Saud checks their phrases.** | R3 | ZD-3 | no |
| SD-8 | Validate and store trace, trace flags, pinpoint detail, description; completion state; doctor report keys (phone accepts them first) | R2, R6 | T3 | **yes** for formats v4 |
| SD-9 | `chat.py`: record the result held at CLARIFY in the audit log. The doctor list now re-checks on the phone, but the log's last row can still say SAFE | R6 | none | no (`audit.py` unchanged) |
| SD-10 | **Built, off by default (`SHIFA_AI_DRAFT=1`): Taha confirmed the exception on 2026-12-03; `CLAUDE.md` section 6 is amended, and the reported answers (label/value pairs, no identifier) may go to Groq for the demo. A draft suggestion for red-flag cases that never ranks or diagnoses. Details: `docs/review/sd8-sd10-decision.md`** | R6 | Zaid: prompt review; phone button | no |
| SD-11 | Free doctor messages after the first reply, and image or voice (needs a privacy decision) | R5 | SD-3 | no |
| SD-12 | S3 on the server: the patient report (`musclesThatMayBeInvolved`) and the chat reply that lists muscles keep the score order. Return them by name (from reading the code, not run) | R6 | none | no |

#### Unverified device checks (also for PR descriptions)

None of these is recorded as tried on a phone: trace drawing, tap, turn, pinch, sheet and back gestures; 60 frames a second on both
bodies; markers on the far side; TalkBack (also switched on mid-trace); 44pt targets; 200% text; reduced motion; the keyboard
covering the composer; Urdu right to left for patient and doctor; Hermes against Python text normalising; chat history and scroll
across screens; the body hiding and returning; frame rate beside 3D; "Change" and Back on the safety screen after the fix; check-in
offline, app kill and restart with its stop; Connect to a doctor after a check-in; airplane mode, retry and upload order; region
camera framing and taps on both bodies; the moving leg pictures; device rows D1 to D46; the release APK. Also unverified: storage
encryption, server request logs, retention, deletion, consent withdrawal and the model provider's retention. The trace pass mark's
hand-labelled set does not exist.

### 0.0 Found in Taha's first phone test (2026-11-30). Not fixed

Expo Go on a Pixel 7a over USB, branch `feature/taha-remaining-work` (#109), with `EXPO_PUBLIC_DEV_ANIM=1`,
`EXPO_PUBLIC_PAIN_TRACE=1` and `EXPO_PUBLIC_CHAT_UI=1`, against a server on the laptop. Taha reported five problems. The causes
below were checked in the code, the server log and the local test database. No code was changed. This was not a full device test:
nothing else is recorded here as checked on a phone.

**What they share:** several screens exist, but the step that links them is missing. The automated tests did not walk a new
assessment from start to end against the server.

| ID | P (proposed) | Problem | Owner (proposed) | Waits on |
|---|---|---|---|---|
| PT-1 | P0 | A safe or unclear assessment cannot be sent to a doctor, and the doctor cannot reply | Taha (phone), Saud (server) | agreement on the server route |
| PT-2 | P1 | Typing is off | Taha, Saud | SA-7 for the shoulder; SA-6 and Zaid for other areas |
| PT-3 | P1 | Pain tracing is not asked at the start and changes nothing | Taha; Zaid and Saud agree first | the two decisions under PT-3 |
| PT-4 | P1 | The patient is never asked for a description | Taha, Saud, Zaid | TEAM-6, SA-8, Zaid's mapping file |
| PT-5 | P1 | Historical phone-test finding from 2026-11-30: AI chat did not work outside the shoulder at that time. Region-aware chat is present for all 13 at 5dcc116; phone testing is deferred | Saud, Zaid, Taha | SA-6 |

**PT-1. Sending to a doctor.** The patient sees only "No reply from a doctor yet."
- `care/ConnectDoctor.tsx` shows the send button only when the verdict is `RED_FLAG`. After a safe or an unclear result the
  screen has Rescue 1122 and the reply area only.
- A doctor can draft and approve a reply only on an escalated thread (`server/app/chat_api.py`). A safe upload makes no thread.
  The assessment is in Latest cases, but it cannot be answered.
- **Mode A is incomplete because of this:** when the questions cannot separate the muscles, "Connect to a doctor" opens a screen
  that cannot send the assessment. The Mode A entry below says only that the case is not put on the urgent list.
- The calf assessment from this test was uploaded and has no thread. The one thread in the test database is older (2026-11-27,
  shared demo account) and its draft was never approved.
- **Needs:** a way to send any finished assessment to the doctor's list and get an approved reply, on the server and the phone.
  It must not use typed words or change the gate's verdict.
- **Done when:** on a phone, a safe, an unclear and a red-flag assessment can each be sent, the doctor can reply, and the patient
  reads the reply. Check it in a shoulder and a non-shoulder area.

**PT-2. Typing is off.** The server received no `POST /answers/match` during the test.
- Basic questions: the matcher accepts safety questions only.
- Safety questions on a new assessment: the server must already have the assessment, but the phone uploads it only when the flow
  reaches an end screen (result, unclear or urgent). That is after the safety questions, so typing is off while they are asked.
- Areas other than the shoulder: the server refuses the matcher (`READY_REGIONS` in `server/app/phrase_detector.py`).
- So the second-question fix (Saud's T8b finding) cannot be tried on a new assessment today. Only its automated test covers it.
- **Needs:** SA-7 and TA-6 (b) to (d) for early upload; SA-6 and Zaid's phrase work for each further area. Typing on safety
  questions stays behind the developer flag.
- **Done when:** on a phone, a new shoulder assessment accepts a typed safety answer, and a message that opens two questions
  gets both asked unless a red flag stops the check.

**PT-3. Pain tracing at the start.** Taha's requirement (2026-11-30): while the patient pinpoints, ask whether the pain is at one
point or at several. If several, the patient traces it. The trace shortlists the muscles and regions, and the further questions
come from that shortlist.
- Today: the trace screen comes after a safe result (the order in `docs/trace-and-description-plan.md` section 5), the app never
  asks "one point or several", and only the trace screen reads the trace. It changes no muscle list and no question, and it is
  not uploaded. It is also off unless the build sets `EXPO_PUBLIC_PAIN_TRACE=1`.
- **Decide first (Zaid, Saud, Taha):** (a) when the points are in more than one body region, which regions' red-flag questions
  are asked and how their results combine; (b) how a shortlist chooses the narrowing questions.
- **Order stays** (`CLAUDE.md` section 3): region select, confirm, red-flag questions, gate, and only if safe the narrowing.
  The shortlist is used only after a safe result. The trace never answers a safety question or lowers care.
- **Needs:** the plan updated; the choice and the trace at the pinpoint step; narrowing that reads the shortlist; for a doctor to
  see it, a server field with validation (Saud).
- **Done when:** on a phone, choosing "several places" leads to tracing, and two different traces give a different shortlist and
  different follow-up questions.

**PT-4. Description.** The screen was never built (TA-10), although Taha had asked for every screen. Section 7 of
`docs/trace-and-description-plan.md` describes the flow.
- **Needs:** `shared/formats.md` version 4 (all three, frozen core), the server route and storage (SA-8), a mapping file from
  Zaid, a local phrase check with Python parity, consent, and gate-folder and storage changes (Zaid and Saud review).
- **Done when:** on a phone, after a safe result the patient is asked for a description, can decline, and the doctor sees what was
  sent. A danger phrase in it opens the fixed question or escalates, and never lowers care.

**PT-5. AI chat.**
- The calf message in this test got `409` from the server. The server allows chat only where typed danger signs can be checked,
  which is the shoulder today. The phone still shows the input, because it checks the region registry (all 13 enabled). The
  message was refused before any model call, so this test did not exercise the Groq key.
- On the shoulder: replies are fixed sentences and the model only picks the next step. A chat message is not saved as an answer,
  so the same question can come back (the stored 2026-11-27 chat asked how many days the pain had lasted twice). That chat then
  referred the patient to a doctor. An escalated thread gets no new AI reply.
- **Needs:** the phone says before typing where chat is not available (Taha); SA-6 for each further area (Saud, Zaid); a team
  decision on what the shoulder chat should do when the answer to its question is typed. No model may decide or skip a safety
  step, and typed words are never saved as an answer without the patient's confirmation.
- **Done when:** on a phone, an unavailable area says so before the patient types, and a shoulder chat does not repeat a question
  the patient has already replied to.

**Proposed order:** PT-1, then SA-7 for PT-2, then PT-3, PT-4, and the further areas for PT-2 and PT-5.

### 0.1 Where things stand

| Area | State |
|---|---|
| 13 regions: pick, red-flag questions, gate, questions, result, upload, doctor report | Wired on `develop`. Automated tests only. **Never checked on a phone** |
| Muscles on the 3D body | 45 missing ids and the abdomen map are fixed (#97, merged). The TA-2 map errors are fixed in #99 (merged). #99 also fixes the #97 review follow-ups; two similar placements are open (TA-1) |
| Guided movements and pain location | Shoulder, knee, ankle, lower back only (safety rule, DEC-1) |
| Doctor report muscle ranking | Code for the other nine regions merged (SA-4, #102). Not reviewed |
| Chat, check-in, typed-answer matcher, "Send my answers to the doctor" | Historical status superseded: chat, check-in and matcher readiness are region-aware for all 13 at 5dcc116. Safe/unclear doctor send/reply flows are present; red-flag upload escalation is implemented. Unfinished-record policy remains D11. |
| A red flag from the fixed questions reaching the doctor's messages | Happens on upload (SA-3, #102). Not reviewed, not on a phone |
| Shared universal block (#93) and shoulder phrases (#95) | Merged. Only the chest and abdomen banks use the shared block (ZD-2, #100 merged); the others do not yet |
| Chest and abdomen | **ZD-2 merged (#100):** both ask the general chest-pressure question. Not checked on a phone; no clinician review |
| Early upload (section 7b) | Proposed, not agreed, not built |
| Pain trace and typed description | Trace: snapping, state, drawing, screen and list built, off unless switched on, not uploaded, not on a phone. Description: plan only |
| CI | Jobs do not start (billing: seen on #97). Every check so far is a local run, **not a CI pass** |
| Reviews | Many merged PRs have no recorded review (TEAM-3) |
| Device record D1 to D46 | All Pending |
| Doctor answers, native-speaker review | None recorded (0.7) |

### 0.2 Decisions first (they block work)

Write the answer, the date and who agreed in the last column. **A recommendation is not a decision.**

| ID | Question | Recommendation | Who decides | Blocks | Answer |
|---|---|---|---|---|---|
| DEC-1 | Does "nothing shoulder only" include guided movements in all regions? | **No.** Keep movements and pain-after-movement pointing to shoulder, knee, ankle, lower back. Every region still gets questions and muscle results. Changing this breaks a hard rule in `CLAUDE.md` and needs the team and a clinician | all three | SA-5 | **2026-11-29, Taha** (Zaid's and Saud's agreement not recorded): go with the recommendation. |
| DEC-2 | When are typed features switched on outside the shoulder? | Historical decision table. Current state: all-region chat/check-in/matcher readiness is live at 5dcc116; safety-floor completion and phrase quality remain distinct open work. Native-language testing is deferred in this scope. | all three | SA-6 | **2026-11-29, Taha:** switch it on for the demo. The old “Nothing is switched on yet” status was true when that table was written, not at 5dcc116. |
| DEC-3 | Early upload: agree section 7b, including the finalize call, how old intakes are marked, and whether the patient is told that unfinished answers are sent | Agree it, or drop early upload for the demo and keep typed answers developer-only | all three | SA-7, TA-6 | **2026-11-29, Taha** (Zaid's and Saud's agreement not recorded): agree section 7b. **Still not answered:** whether the patient is told that unfinished answers are sent, and how old intakes are marked. **2026-12-02, Taha:** the patient **is told** (phone notice, TA-6, draft wording, Urdu and Roman Urdu need native review); old intakes are `not_recorded` as #149 proposes. The phone does not call `start` until the notice is on screen. Server part merged (#149). |
| DEC-4 | Pain trace and typed description: are they in the demo build? As planned they need `__DEV__`, so **a release APK shows neither** | Trace first. Description only if P0 is finished. Anything shown in the demo needs a release switch and its own testing | all three | TA-9, TA-10 | **2026-11-29, Taha** (Zaid's and Saud's agreement not recorded): **show everything in the demo**, so each shown feature needs a release switch and its own testing. **Not covered:** free text on red-flag questions stays behind the dev flag until the doctor decides (D10, `CLAUDE.md` section 3). |
| DEC-5 | A typed danger with no fixed question to open | Keep `shared/formats.md` rule 4: the full escalation, not a softer screen. The contract says this path also needs the doctor's approval | all three (doctor later) | TA-10, SA-8 | **2026-11-29, Taha** (Zaid's and Saud's agreement not recorded): the recommendation (full escalation). The doctor's approval of this path is **not recorded**. |
| DEC-6 | Phrase matching is word for word and misses other wordings. Change the method? | Decide after ZD-3 measures real wordings | Zaid, Saud | none | **2026-11-29, Taha** (Zaid's and Saud's agreement not recorded): **check meaning, not word for word** (SA-11). This is Taha's position; the table gives this decision to Zaid and Saud. |
| DEC-7 | Offline typed answer: the code saves "Not sure" at once | Keep the rule (`CLAUDE.md`: unmatched is unknown), but make sure the patient can still tap the right answer (TA-5). **Found in TA-5:** a hard-stop safety question stays open after the first "Not sure" and Basics has Change, but other safety questions move on and no mid-flow Change button was found (the stop screen offers Review only for answers that fired a rule). The message now says so. Holding the question open changes what is saved and needs a gate-folder edit | all three | the rest of TA-5 | **2026-11-29, Taha** (Zaid's and Saud's agreement not recorded): three steps in order. (1) **Now:** when the matcher cannot run, do not offer typing; if it fails after Send, save nothing and keep the question open. The change is in the chat layer, not `src/gate/`: **in #99**. (2) A Change button on earlier answers, if time allows (TA-13). (3) **Later, not started:** keep the question open when the matcher ran but nothing matched or the patient said "None of these" (that still saves "Not sure"; gate-folder change, Zaid and Saud, parity tests, contract note). |
| DEC-8 | `DEMO_FREEZE` and `CONTENT_DUE` | Content due before the freeze; leave time after the freeze for phone fixes and a rehearsal. No date is chosen | Taha with the team | planning | **2026-11-29, Taha:** left open. |
| DEC-9 | SD-11 messages between patient and doctor: the five questions in section 8 of `docs/review/sd11-messages.md` | As in that section | Taha | SD-11, T21 | **2026-12-02, Taha** (Zaid's and Saud's agreement not recorded): all five agreed **with conditions**, written in section 8a of that file. Server part merged (#152). Conditions not yet met are listed there as open work. |

### 0.3 Order of work

1. **Now, in parallel:** TEAM-1 (decisions) · TA-1 (#97) · TA-3 (first phone pass: safety rows) · SA-1 (reviews) · SA-3 · SA-4 · SA-5 · ZD-1 · ZD-2.
2. **Next:** TA-2 · TA-4 · ZD-3 · ZD-4 · SA-2 · then SA-6 region by region as ZD-3 finishes each one.
3. **After DEC-3:** SA-7 (server) · then TA-6 (phone). TA-5 can start now.
4. **After DEC-4:** TA-9 (trace) · then TA-10 and SA-8 (description).
5. **Last:** TA-8 and TEAM-4 (release build, full phone record, green checks, rehearsal), then the freeze.

Longest chains: **DEC-2 -> SA-5 and ZD-2 -> ZD-3 -> SA-6 -> phone test** and **DEC-3 -> SA-7 -> TA-6 -> phone test**.

### 0.4 Taha (phone, 3D, UI)

| ID | P | Task | Waits on |
|---|---|---|---|
| TA-1 | P0 | #97 reviewed and merged. Left: D23 and D39 (the review follow-up is in #99) | a phone |
| TA-2 | P0 | Fix the hip and forearm map errors. **In #99** | Zaid's review (#99) |
| TA-3 | P0 | Phone checks, D1 to D46 | a phone |
| TA-4 | P1 | Non-shoulder stop notice test and the shoulder list leftovers. **In #99** | Zaid and Saud review |
| TA-5 | P1 | Clear feedback when a typed answer cannot be checked, with DEC-7 step 1. Merged (#99); follow-up on Taha's branch | Zaid and Saud review |
| TA-6 | P1 | Phone side of early upload. (a) merged (#105), not reviewed | (b) to (d) SA-7 |
| TA-7 | P1 | Phone side of the server tasks. Built on Taha's branch, not reviewed | removing "not available yet": SA-6 |
| TA-8 | P0 | Demo build and dates | DEC-8 |
| TA-9 | P2 | Pain trace. Built (state, drawing, screen, list), off unless switched on; not on a phone | Zaid and Saud review; a phone; the hand-labelled set |
| TA-10 | P2 | Typed description, phone side | TEAM-6 |
| TA-11 | P1 | Correct the privacy wording. **In #99** | Zaid's review |
| TA-12 | P2 | Animated leg and lower-back movements. Built, 15 movements, draft angles; not on a phone | a phone frame-rate test; Zaid checks each against its written step |
| TA-13 | P2 | Change button on earlier answers (DEC-7 step 2). Built on Taha's branch | Zaid's review |

**TA-1. #97: missing muscles and abdomen map.** Branch `feature/taha-missing-structures`.
- **Status: MERGED** (2026-11-29). Zaid's review is a comment on #97. Local checks only, not a CI pass; not checked on a phone.
- Done on the branch: all 45 missing ids are in a map; the forearm gets its "carpi" muscles; eye muscles and the oblique cord are out of the abdomen; its centre sits on the abdominal muscles; search radius 0.3 -> 0.4 (software policy / to confirm).
- Left: Zaid checks the muscle placements, the radius, and that phone ranking can change for a tapped area. Merge with a merge commit.
- Done when: reviewed, merged, and D23 and D39 are run on it (TA-3).
- **Status: #97 MERGED** (2026-11-29, by Zaid, with a review of the muscle placements against the narrowing files; not an
  anatomy review; the radius and ranking points are not mentioned in it). **Not Done:** D23 and D39 are not run. That review's
  two follow-ups are **fixed in #99, not reviewed:** leg and foot muscles in the forearm map (TA-2), and extensor carpi radialis
  longus and brevis, now in `outer` as well as `back` (the narrowing file says `outer_back`). **Same pattern, found while checking,
  not changed (Zaid decides):** `supinator` is `outer_back` in the narrowing file but only `back` in the forearm map;
  `pronator_teres` is `inner_front` but only `front`.

**TA-2. Two more map errors** (confirmed from mesh positions, not fixed by #97).
- The **forearm** map holds finger-or-toe flexor and extensor meshes (`flexor_digitorum_longus/brevis`, `extensor_digitorum_longus/brevis`) that sit in the **lower leg and foot**.
- The **hip** map holds `adductor_pollicis_longus`, which sits out **along the arm**.
- Steps: exclude them in `mobile/scripts/region-defs.mjs` (never edit generated JSON); check whether they belong in another map; check every map for meshes far from its centre; check region centres and tapping before and after.
- Also from Zaid's #97 review: `extensor_carpi_radialis_longus` and `brevis` are `outer_back` in the forearm narrowing file but only `back` in the map.
- Done when: a test fails if a mesh far outside its region is mapped; `build-region-maps.mjs --check`, `npm test`, typecheck and lint pass; Zaid reviews.
- **Status: IN #99, not reviewed, not on a phone.** Removed: toe flexors and extensors from the forearm (the two short ones
  added to the ankle), `adductor_pollicis_longus` from the hip. The check of every map also found: a hand muscle in the ankle
  (moved to the wrist), `trapezoid_ligament` in the wrist (removed; it sits at the collar bone), two wrist ligaments in the elbow
  (removed). New tests fail on the old maps. `geometry.json` content is unchanged; the listed structures changed in five maps.
  Distance limits and their named exceptions are software policy / to confirm. Details: `docs/region-maps-report.md`.
- **Left:** Zaid confirms the placements of the two short toe muscles; decides whether `adductor_pollicis_longus` (possibly a
  mislabelled abductor pollicis longus) belongs in the forearm and the trapezoid ligament in the shoulder map; checks the
  distance exceptions (calf, knee, lower back) and the forearm's flexor pollicis brevis meshes, which sit at hand height.
  **Not fixed:** the ankle rule `/plantar/` also matches "plantaris", so that calf muscle is listed under `sole_of_foot`.

**TA-3. Phone checks** (`docs/device-test-record.md`; an emulator does not count).
- Setup: release APK from the current `develop` (`docs/demo-apk.md`; re-add the cleartext line if the `android` folder was regenerated); server from the same commit with `SHIFA_LLM=mock` and `SHIFA_DEV_LOGIN=1`, demo cases seeded. Update the record's old "after PR #77" setup note.
- Record per row: APK commit, phone, Android version, tester, date, answers, what appeared, pass or fail.
- Passes, in this order: **A safety** D1-D11, D26, D29 · **B offline and resume** D17-D19, D41 · **C movements** D12-D16, D30, D31, D35-D37 · **D regions and 3D** D23-D25, D39, D40 · **E server and roles** D20-D22, D32-D34, D38, D42-D46 · **F language** D27, D28.
- Also: the extra lists in `docs/movement-ux-findings.md` section 4 and `docs/narrowing-ux-findings.md` section 5; region boxes and camera framing on **both** bodies; abdomen taps (not measured on the female model); #89 (automatic upload, result stays on screen); T7 invite-code sign-up.
- A failure in A or B, or a patient seeing doctor-only data, is urgent. Add device rows for every feature merged from this list.

**TA-4. Leftovers from Zaid's #92 review.**
- Add a test of the stop notice (`gate/SafetyStopNotice.tsx`) for a non-shoulder region; the two tests that render it use the shoulder.
- `gate/SafetyQuestionnaire.tsx` still uses the shoulder list for a loop limit (line 28) and a backup progress count. No bank has more than 2 pre-filled questions against a limit of 21, so no fault is expected; use the region's own bank anyway.
- Gate folder: **Zaid AND Saud** review.
- **Status: IN #99, not reviewed.** Both now use the chosen region's bank; no evaluator or rule changed. New knee tests
  (`__tests__/safetyStopNoticeRegion.test.tsx`): the progress test fails on the old code ("1 of 8"); the stop notice was already
  right and now has coverage.

**TA-5. Feedback when a typed answer cannot be checked** (offline, server unreachable, no server record, error).
- Today: one generic message, and "Not sure" is saved. `mobile/src` has **no phrase check**, so unsent words are not checked for danger at all.
- Say why (cannot reach the server, or another failure), without blaming the patient's internet when the server is the problem.
- Say the words **were not checked for warning signs**; point to the buttons, and to a doctor or 1122 if it feels urgent. Never imply the words are safe.
- Confirm in the app that the patient can still answer that question with a button after the message. If the screen moves on, fix that or change the message.
- If the app already knows the server is unavailable, say so before the patient types and turn typing off. Questions, buttons and the phone's gate keep working offline.
- Done when: tested offline from the start, losing connection mid-question and reconnecting, in en, ur and roman. Zaid approves the wording; Urdu strings are listed in `nativeReview.ts`.
- **Status: IN #99, not reviewed, not on a phone.** The messages now give the reason, say the words were not checked for
  warning signs (a failed confirm does not say that) and point to the buttons and urgent help. Typing is off, with the reason
  shown first, when the app already knows it cannot check; after "unreachable" it asks `/health` every 10 seconds. What is saved,
  the gate and the flags are unchanged. Tests: offline from the start, loss mid-question and reconnect (English); offline wording
  in `ur` and `roman`, so loss and reconnect are **not** tested in those two. In dev builds typing is now usually off during the
  safety questions, because the server does not have the assessment yet (TA-6).
- **DEC-7 step 1 (2026-11-29), in #99:** when the matcher cannot run (not signed in, no server record, unreachable, server
  error, a question that takes no typed words) or the confirm fails, **nothing is saved** and the question stays open; the message
  says to tap an answer and to see a doctor or call 1122 if urgent. Typing is also off for questions the matcher cannot take.
  This closes the "moves on" gap for those cases and replaces the "Not sure is saved" behaviour in the lines above and in T8b.
  No `src/gate/` file changed for it. A "no match" or "None of these" still saves "Not sure" (step 3). The messages keep TA-5's
  "not checked for warning signs" wording instead of the shorter lines in the DEC-7 note. `CLAUDE.md` section 3 is updated.
- **Left:** Zaid's wording approval; Saud's view of the changed rule; a phone check.

**TA-6. Early upload, phone side** (section 7b). In this order, each its own PR:
- (a) Store "assessment finished" separately from "upload queue empty". Today an empty queue counts as finished (`uploadAssessment.ts`), so a server CLARIFY on a half-finished assessment could take over the screens (`serverStop.ts`). A server red flag still applies at once. This may be built before SA-7 (tell Saud, and update 7b's order if so).
- (b) Create the server record after the region is confirmed; offline, carry on and send later.
- (c) Upload after each saved answer in the background; the phone gate never waits.
- (d) Send finalize with the agreed count or hash.
- Keep "the server has a record" (typed matching) apart from "finished case" (case lists, "Sent to the server"). Cover retry, leftover upload and manual sync (`gate/AssessmentSync.tsx`).
- Also fix known limits: the retry list is lost with the app (memory only), and a server "see a doctor soon" level is not applied over the phone's result.
- Done when: partial upload, offline, app closed, retry, changed answer and mid-way red flag are tested (mobile, storage, real-server integration). Zaid and Saud review.
- **Status: (a) only, in PR #105, not reviewed, not on a phone. (b) to (d) not started.**
  The phone saves "finished" in its own table when an end screen (result, unclear, urgent) opens, also with automatic upload off.
  A saved safety answer or changed uploaded evidence reopens it; a change of the phone's gate summary alone does not. A server
  CLARIFY or SAFE counts only for a finished assessment with an empty queue; a server red flag still applies at once. Tests:
  mobile and real SQLite with the real safety session. The real-server integration suite was run unchanged; it has no
  half-finished case yet. **For (c):** an assessment saved before this change counts as unfinished until an end screen opens
  again; leaving a movement review with Back after changing something leaves it unfinished until an end screen opens afresh;
  "the server has a record" and "finished case" are **not** split yet; `gate/AssessmentSync.tsx` is not changed (no screen in
  the app renders it, and it does not apply the server result). Needs **Zaid and Saud** review.

**TA-7. Phone side of server work.** SA-3: "Connect to a doctor" works in every region. SA-9: case list and My Care read `GET /intakes` (`server/cases.ts`, `(tabs)/my-care.tsx`). SA-4: the doctor report shows the new muscle list in the server's order (accept any new key **before** the server sends it; the phone rejects unknown keys). SA-6: remove "not available for this area yet" as each region goes live. Login and register errors are English in every language (`authApi.ts`): translate them.
- **Status: PARTLY, IN #99.** The login and register screens now translate their errors (the developer server screen stays
  English; the new Urdu and Roman Urdu tests cover login, not register). **Open, checked on this branch:** SA-3 (no sync path
  raises a doctor thread), SA-9 (no `GET /intakes`), SA-4 (muscles still come from movement results; no key added), SA-6 (only
  the shoulder is in `READY_REGIONS`).

- **Historical status: PARTLY, on `feature/taha-ta7-ta9-ta13` when written.** SA-3, SA-4, SA-5, SA-6 and SA-9 are now built at 5dcc116 (SA-6 across all 13 regions; see 0.0000). (1) The phone accepts the chat reply with `next: null`; the old code rejected it (reproduced by a test).
  (2) Chat sends the region stored on that assessment; the matcher sends the region of the spot; unknown is left out. (3) "Connect
  to a doctor" reads the thread first: an uploaded red flag is already with the doctor in every region, while a chat message is
  refused outside the shoulder (seen on a temporary server). If a different assessment is open and has not arrived, nothing is sent
  or reported as sent. (4) The doctor's case list and My Care read `GET /intakes`. **The shared `demo-patient` account never lists
  in My Care** (it holds other phones' assessments), so after "Continue offline" My Care still forgets on restart. (5) The nine
  regions' muscle lists pass the phone's checks (real server reports as test data), but the screen said they came from movements:
  fixed. Phone verification remains deferred.
- **Typed answers in a release build (2026-11-29).** `POST /answers/match` takes only the fixed safety questions: a basics and a
  muscle question got 422 on a temporary server, a safety question was matched. Typed text on safety questions stays developer-only
  (D10), so a release switch for typed answers would show nothing that works: **not built.** In release builds typed words go only
  to the AI chat (shoulder). Showing typed answers in a release needs the team to change the D10 rule first. **Follow-up, not fixed:**
  developer builds still offer typing under basics and muscle questions, where it can only fail (against DEC-7 step 1). A fix
  was tried and reverted: the TA-5 tests (`typedCheck.test.tsx`) use a basics question, so they must move to a safety question
  first, with Zaid's review.

**TA-8. Demo build and dates.** Fill `DEMO_FREEZE` and `CONTENT_DUE`. Build the release APK; write the demo script (accounts, laptop address, seeded cases, offline fallback); rehearse on the real phone; keep a tested APK copy. After the freeze, fixes only.

**TA-9. Pain trace** (`docs/trace-and-description-plan.md` section 6, with the changes in 0.6). PRs: snapping and measurement -> state -> drawing -> screen and accessible list. Local only until the server validates the field. Never changes the gate.
- Done when: the pass mark agreed before the screen is built is met on both bodies; gate output is unchanged with any trace; 60 fps, TalkBack, 44pt, reduced motion and Urdu are checked on a phone; the release switch follows DEC-4.

- **Status: first step only (snapping and measurement), on `feature/taha-ta7-ta9-ta13`, not reviewed.** `mobile/src/trace/snap.ts`
  is called by nothing: no state, drawing or screen. Numbers and a proposed pass mark: `docs/trace-measurement.md`. **No pass mark
  is agreed**, so the screen is not to be built yet.

**TA-10. Typed description, phone side** (plan sections 7 to 12, with 0.6): local phrase screening with Python parity, consent, local save, the hold, upload that never blocks safety events, doctor view. Zaid and Saud review.

**TA-11. Privacy wording** (plan section 11, from the plan; check each string first). `about.privacy` says answers are not sent, but upload is automatic; `consent.p2` and `consent.p3` promise privacy and withdrawal that were not found; the offline-demo note says nothing is sent. Fix in en, ur and roman; Zaid reviews; native review is recorded only when done.
- **Status: IN #99, not reviewed.** `about.privacy`, `consent.p2`, `consent.p3` and `login.offlineNote` rewritten in en, ur
  and roman against the code, and the lock icon replaced. Found in code: after "Continue offline" the automatic upload can still
  sign in as the shared `demo-patient` account (unless `EXPO_PUBLIC_AUTO_UPLOAD=off`), and nothing in sign-out was seen to delete
  saved or sent data. The wording says so; **whether that behaviour should change is open** (see SA-10 and 0.7, retention).
  Not tested against a running server. New Urdu and Roman Urdu is machine-written and listed in `nativeReview.ts`.

**TA-12. Animated leg movements.** P2, cut first.

**TA-13. Change button on earlier answers** (DEC-7 step 2; helps after a mis-tap too).
- Tapping an earlier answer reopens that question and the new answer replaces it, as Basics already allows.
- The gate re-runs on every change; the server keeps both the first and the changed value (check this, do not assume it);
  red-flag questions keep no Skip. Zaid reviews (it touches answer history). If it needs `src/gate/`, Saud reviews too.
- **Status: BUILT on `feature/taha-ta7-ta9-ta13`, not reviewed, not on a phone.** For the safety questions, while they are being
  asked: Change opens the existing review of that question. Not offered later (movements, muscle questions) or on the urgent and
  unclear screens. No `src/gate/` file changed. Checked on a temporary real server: the history keeps both values. **Zaid reviews.**

### 0.5a Zaid (safety content, questions, phrases, tests)

| ID | P | Task | Waits on |
|---|---|---|---|
| ZD-1 | P0 | Reviews waiting on you (the #97 review is done) | none |
| ZD-2 | P0 | Chest and abdomen: the general chest-pressure question. **DONE, #100 merged** | none |
| ZD-3 | P1 | Check the phrase lists for the 12 other regions | DEC-2 |
| ZD-4 | P1 | Universal screening comparison and the rest of Z7 | ZD-2 |
| ZD-5 | P1 | Pain-zone ids and body-area questions | Saud for ids |
| ZD-6 | P1 | Question banks that are too short or blocked | none |
| ZD-7 | P1 | Sources and review records | none |
| ZD-8 | P1 | Urdu and Roman Urdu review | a native speaker |
| ZD-9 | P2 | Doctor session | the doctor |

**ZD-1. Reviews.** #97 (muscle placements, abdomen radius). T8b boxes with Saud (section 4: #85 edits the gate folder). S7: Z1 and Z3 content by a non-author (where you wrote them, Saud or Taha reviews), and who reviewed the knee change from #21. #89 (merged without a recorded review). TA-2, TA-4 and every gate, storage, phrase or wording PR from this list.

**ZD-2. Chest and abdomen chest-pressure gap** (safety change: **Zaid AND Saud**).
- **Status: DONE, #100 merged** (2026-11-29, by Zaid). Saud reviewed it in the team chat and reported no blocking problem; no review is recorded on GitHub. Local checks only, not a CI pass. `chest-4` and `abdomen-4` take the full shared block; each keeps its own breathing wording and source. Every earlier test case gives the same verdict, level, score and rules (only the order of missing answers changed). Chest phrases remapped. The old statement that typed features stayed off in both regions is superseded by T17 / section 0.0000. Added to the doctor list (row 24). Not checked on a phone. The following gap description is historical.
- Neither bank asks `chest`. The chest draft sends "chest pain" to `sudden_pressure` (sudden pain that has not gone away), so a patient can truthfully answer No; in the abdomen it opens nothing.
- Proposed: both banks use `"includes": ["universal"]` (the full block), their own `breathing` question and rule removed (a duplicate makes the bank fail to load), content versions bumped. A "Yes" is then an EMERGENCY in these regions too: keep it labelled draft and add it to the doctor list.
- Then fix the draft phrase mapping so chest phrases open `chest`. This does not switch typed features on and does not catch missed wordings.
- Done when: gate parity, universal tests, server and mobile tests pass; old queued events with the old version are handled as `docs/gate-contract.md` says; case builders (not the JSON) are updated.

**ZD-3. Phrase lists** (was Z-C and Z-D). Historical draft/review context; current live status is in section 0.0000.
- **Status at 5dcc116:** the server loads region-specific phrase entries and `READY_REGIONS` contains all 13 regions. This does not establish native-language review or meaning-level coverage. Native-language testing is deferred by the present scope; meaning-based screening remains SA-11. Earlier “not loaded/nothing switched on” statements describe the pre-T17 state.
- One region at a time, knee, ankle, lower back first: correct each question's phrases, add real patient-style wordings, tick the sheet, then move them into the live list through the build script.
- Also check: wrist "hand is numb", elbow and forearm "arm is swollen" against the old tests in `test_all_regions.py`; "I cant feel my legs" for the lower back; abdomen and chest after ZD-2.
- Measure with sentences written by someone who did not write the lists. Record caught and missed; never call it a real-world catch rate. Zero dangerous errors in the labelled set.
- The live shoulder list: keep adding missed wordings (#95 fixed "my arm will not move" and "my arm has gone cold").
- Done per region when: Zaid and Saud ticked, native review recorded or stated as not done, tests added. Then Saud runs SA-6 for it.

**ZD-4. Universal screening ("C10").** The shared block holds `chest` and `breathing`; only the chest and abdomen banks currently include the shared block. Other topics (weight loss, cancer history, night symptoms, fever, rapid worsening) are asked by each region's own questions with different wording, grouping and effect, so a keyword search is not proof of coverage. Typed detection is enabled for all 13 at 5dcc116; the ZD-4b block expansion remains open, as does SA-11 meaning-based screening.
- **Include typo (from #93, reported by Saud): FIXED, #108 merged** (merged by Taha; no review is recorded). `"universal:,"` loaded neither `chest` nor `breathing` with no error, in both evaluators. A colon followed by an empty id now fails the load; `"universal:"` fails too (before, it took every question). No bank file had either form. The outdated "nothing includes this file" note is corrected.
- (a) Table per region: exact wording, when asked, what each answer does, source. (b) Z7: move regions to the shared `chest` and `breathing` one at a time, versions bumped. (c) Making any other topic universal needs one agreed question and level: a clinical decision, not chosen here.
- **Status: DONE (team decision 2026-12-01; review to follow).** The 13-region screening comparison is built. The shared-block migration remains partial: chest and abdomen include it, while other regions retain their copies. Any further migration must preserve each region's wording and source through `universalText` and `universalRuleText`; it remains ZD-4b / Z7 work. `docs/review/universal-screening.md` is generated by `scripts/build_universal_screening.py` with a freshness test.
- **Chest wording differs.** All 13 regions give EMERGENCY for Yes, but the shoulder, knee, chest and abdomen questions say "pressure or tightness" and do not say "pain"; seven regions say "pain, pressure or tightness"; elbow and forearm say "pressure, heaviness or squeezing". The shared block has the wording without "pain". Not changed (doctor list row 27; the shoulder files are frozen).
- **27 questions have no outside source:** their `source` is `docs/provisional-until-doctor.md` (weight loss 7, cancer history 7, night pain 8, getting worse 5).
- **(b) partial at 5dcc116.** Chest and abdomen include the shared block. Any other region moved to it must keep its own wording and source through `universalText` and `universalRuleText`; this needs Zaid AND Saud.

**ZD-5. Pain zones and body areas** (was Z-E and the seven questions in `docs/review/region-subregion-ids-for-zaid.md`). Ankle has no `ankle.spreads`; the shoulder has no "spreads" or "elsewhere" id, so those picks are saved as unknown (a server test requires shoulder ids without a dot). Answer: `knee.ankle_heel` holds no structure; one body area has two ids; the lower back has no left or right; thin zones; zone placement and box sizes; misspelled model names. The shoulder muscle-to-zone section is empty until the doctor fills it. Z6 (zones for the other nine regions) stays **not planned** while DEC-1 is "no".
- **Status: DONE (team decision 2026-12-01; review to follow).** **Update 2026-12-01:** Zaid decided the ankle's no-pointing list stays without "spreads", and reviewed question 5 from two grouped lists (the second list's map changes are in `docs/review/zd5-pain-zones.md`; not yet reviewed by another member, no source check). **Not done:** a phone check. Earlier status, kept for the record: PARTLY DONE (2026-11-30; #131 and the shoulder phone change #136 merged 2026-12-01). Not Done.** Zaid's choices and five question 5 answers are in `docs/review/zd5-pain-zones.md`; the four map changes are made. `ankle.spreads` and the shoulder `spreads` and `elsewhere` ids are added (Zaid, Saud and Taha agreed in messages, the `formats.md` note included; not recorded on GitHub). Left: the ankle's no-pointing list (decide separately), the rest of question 5, a phone check, a recorded review of #131 by another member.

**ZD-6. Banks.**
- **Status: DONE (team decision 2026-12-01; review to follow).** The `formats.md` line about chat saving a phrase hit as a yes is still out of date. Earlier status, kept for the record: PROVISIONAL decisions written (2026-11-30, #129 merged). Not Done:** no GitHub review is recorded. **Saud agrees** to keep the 17 strings unchanged and to accept the short banks as a known demo limit, without adding unsourced questions (Saud's group message of 2026-12-01, passed on by Zaid; not recorded on GitHub). No doctor has seen it.
- **The 17 strings are not blocked in chat.** Since the S3 server work chat shows a question's wording and clarification word for word (`server/app/chat.py`, `_patient_reply`; also noted in #110). The filter would reject them if it were applied to them. Provisional: keep the wording, no filter change (doctor list row 25).
- **Short structure-type banks are a bigger limit than "short".** Every yes / no / Not sure combination was run through the phone's scoring (a temporary test, not in the repo): neck can only end as nerve or neck, or unclear; chest and abdomen only as bone, or unclear. So this step never leads to a muscle result in these three regions. In the abdomen one "Not sure" always gives unclear. Provisional: keep as a known limit, add no invented question (row 26). Not checked on the result screen or on a phone.
- **Still open:** `shared/formats.md` still says chat saves a phrase hit as a yes, which is out of date (frozen file: all three agree the fix).

**ZD-7. Sources and records** (`docs/source-verification.md`). Finding 2: a second source named only in the note (10 questions; ask Saud). Findings 5 and 6: severity levels and the "4 steps" number go on the doctor list. Shoulder sources still "TO VERIFY": verify or keep marked. Pain referral zones are empty (no free source): leave empty, never invent. Rerun `scripts/verify_sources.py` and regenerate the review log after any source change. Straight Leg Raise angle and criterion, knee weakness or foot drop, lumbar weight-loss level and the elbow fall level stay "doctor to confirm".
- **Status: DONE (team decision 2026-12-01; review to follow).** All listed ZD-7 work is now done: finding 2 is fixed with `additionalSources` on 13 questions, the source check was rerun and the review log regenerated (that change is not yet reviewed). Findings 5 and 6 are on the doctor list; the shoulder "TO VERIFY" sources were not checked and stay marked (the task allows this).
- Earlier status: RERUN done (2026-11-30, #129 merged). `scripts/verify_sources.py` was broken by #100 (missing import) and was fixed with a test. All 35 pages loaded. Details: the end of `docs/source-verification.md`.

**ZD-8. Native review.** Every Urdu and Roman Urdu string in `nativeReview.ts`, the question banks, region and zone labels, phrase lists and the new TA-5 and TA-11 strings. Record the reviewer and date only if it happened. RTL layout is checked on the phone (TA-3 pass F).

**ZD-9. Doctor session** (`docs/doctor-session.md`, 28 rows). See 0.7. Each answer becomes its own small PR.

### 0.5b Saud (server, ranking, chat, API)

| ID | P | Task | Waits on |
|---|---|---|---|
| SA-1 | P0 | Record the missing reviews | none |
| SA-2 | P0 | Green server checks, PostgreSQL included | none |
| SA-3 | **Built** | Red-flag upload escalation is present for all 13 regions (merged in #102; see tests); unfinished-record handling remains a separate open decision | D11 for unfinished records |
| SA-4 | **Built, with a known difference** | Nine non-movement regions use the fixed muscle questions for doctor-only narrowing; movement regions use movement results. Server does not use the phone's tapped-spot starting value | none |
| SA-5 | **Built** | Chat movement policy is enforced for all 13 regions and tested (merged in #101) | none |
| SA-6 | **Built for all 13 regions** | Chat, check-in and matcher are region-aware; `READY_REGIONS` covers the 13 and live chat banks exist for each | Detector-backed typed messaging is language-gated; English is enabled. Phrase coverage/meaning quality remains subject to SA-11 and content work below |
| SA-7 | **Built** | Early upload and in-progress lifecycle | D11 for abandoned/unfinished records |
| SA-8 | P2 | Typed description, server side | DEC-4, DEC-5, TEAM-6 |
| SA-9 | **Built** | `GET /intakes` exists (merged in #102) | Confirm phone-side behavior only as part of the deferred phone checks |
| SA-10 | P2 | Smaller server items | none |
| SA-11 | P1 | Meaning-based danger screening of typed words (DEC-6) | Zaid's and Saud's agreement on the method |

**SA-1. Reviews.** #92 (gate-folder and region changes), #93 (**frozen core**: written by Zaid, you merged it, no review is recorded), #95, T8b with Zaid (section 4), the shared-folder and server changes in this list. Read the content; green CI is not a review.

**SA-2. Checks on `develop`.** `pytest -q`, `ruff check .`, the PostgreSQL tests, `check_gate_parity.py`, `check_app_signal_parity.py`, `check_mobile_sync.py` (its tests passed, then it crashed on Windows deleting its temporary database: fix the file lock), `scripts/review_pr8_boundaries.py`.

**SA-3. Red flag to the doctor** (was S-B) — BUILT in #102. Uploaded red flags escalate once for all 13 regions, with region-specific thread wording; see server tests. Handling a red flag in an unfinished/in-progress record remains open under D11 and SA-7.

**SA-4. Doctor-report muscles** (was S-E) — BUILT in #102. The nine regions without guided movements are ranked from fixed question answers; tests cover each region and the patient report stays unchanged. The server omits the phone's tapped-spot starting value, so the order of near-equal candidates may differ. Do not use the old “server ranks only from movements” status.

**SA-5. Chat movement rule** — BUILT in #101 and covered by all-region tests. Chat cannot suggest a movement in the nine no-movement regions and is limited to the patient-approved movement set in shoulder, knee, ankle and lower back.

**SA-6. Region-aware chat, check-in and matcher** — BUILT for all 13 regions at 5dcc116. `server/app/chat_questions.py` lists all 13 question banks and `server/app/phrase_detector.py` enables all 13 in `READY_REGIONS`; all-region tests cover routing and readiness. `READY_LANGUAGES` gates detector-backed typed messaging in both mobile and server; English is enabled. The previous shoulder-only restrictions and shoulder-default intake caveats in this paragraph describe older code and are superseded. This does not resolve SA-11 (meaning-based screening) or the separate typed-description flow (SA-8).

**SA-7. Early upload, server and phone** — BUILT at 5dcc116 (`server/app/progress.py`, `mobile/src/server/earlyUpload.ts`). The in-progress lifecycle is present; do not use the old proposal below as a statement of current implementation. **D11 policy chosen 2026-12-04:** see section 0.0000; implementation is on the follow-up branch.

**SA-8. Description, server** (plan PR 9, with 0.6): upload route, separate table (no append-only text), validation, consent, re-screening, translation with durable retry, late-hit marker, doctor-report keys after the phone accepts them. Do not copy "create the intake if missing". Hit audit with hash and length is required by formats v3; touching `audit.py` or its triggers is a frozen-core change.

**SA-9. `GET /intakes`** (was S-C): all for a doctor, own for a patient, allow-list roles, paging. Without it the case list and My Care forget assessments after a restart.

**SA-10. Smaller items.** `chat_messages` keeps the patient's words with no deletion path (decide with Zaid and the team). What a physiotherapist may see, and whether an invite code is limited to a number of accounts (doctor and Zaid; until then no access). Keep `docs/server-api.md` and `docs/gate-contract.md` current.

**SA-11. Meaning-based danger screening** (DEC-6). **Taha chose option A on 2026-12-03: keep exact matching and add a looser
rule-based match beside it. Nothing is built at 5dcc116. Zaid's and Saud's agreement is not recorded.** Existing rules limit it: only the
deterministic gate decides, and `CLAUDE.md` section 6 forbids LLM calls in the red-flag path, so an LLM method needs that rule
changed by the team first. Proposed limits, not yet agreed: it runs **on top of** the word list, never instead of it; it may only open a fixed
question or escalate, never answer or clear one; if it cannot run, the words are reported as not checked. Say where it runs (an
outside service would receive the patient's words). Done when it is measured on sentences written by someone who did not build
it, with caught, missed and false alarms recorded, and tests pass with the method switched off or failing.

**Status of Saud's tasks (2026-11-29, after #101, #102 and #103 were merged by Taha).** Merged is not reviewed: GitHub showed **no review** on #102 and #103 when checked, so by the definition above none of these is "done". Server contract: the last section of `docs/server-api.md`.

| ID | State | Left |
|---|---|---|
| SA-1 | Not recorded. With Claude's help, code was checked and notes prepared for parts of #92, #93, #95, #99, #105 and for the T8b boxes | Saud reads and posts them; nothing here counts as Saud's review |
| SA-2 | **Run on `develop` at `2b62620` on 2026-12-01, all passed** (below; earlier run: `eba6593`) | Rerun after later merges and before the freeze (TEAM-4). Docker server build not run |
| SA-3 | Merged (#102): an uploaded red flag escalates once, in all 13 regions; thread wording and draft use the intake's own region | A review by Zaid or Taha. Unfinished records wait for D11 |
| SA-4 | Merged (#102): nine regions ranked from the fixed muscle questions, in the existing `narrowing` key | A review. The server leaves out the phone's tapped-spot starting value |
| SA-5 | Merged (#101): reproduced by a test, then fixed; all 13 regions covered | Check the review is recorded |
| SA-6 | **All 13 regions are enabled at 5dcc116.** Server chat banks and phrase detector are region-aware; `READY_LANGUAGES` gates detector-backed typed messaging and English is enabled | Confirm current region-specific wording/content quality separately; native-language testing is deferred; meaning-based screening remains SA-11 |
| SA-7 | Built at 5dcc116 (server); phone early upload is present | D11 policy for abandoned/unfinished records remains open |
| SA-8 | Not started | DEC-4, DEC-5 (agreement not recorded), TEAM-6 |
| SA-9 | Merged (#102): `GET /intakes` | A review. TA-7: the phone's case list and My Care |
| SA-10 | `docs/server-api.md` updated (#102) | The deletion and physiotherapist questions need the team and the doctor |
| SA-11 | Options paper and an initial builder-made measurement (`docs/review/sa11-options.md`): a rule-based looser match caught 107 of 192 made-up danger sentences against 74 now, with 4 false alarms of 120 against 1. **Taha chose option A on 2026-12-03**; nothing is built at 5dcc116 | Any implementation and validation; agreement/review by Zaid and Saud is not recorded |

**SA-2 results, `develop` at `2b62620` (2026-12-01).** GitHub CI: `mobile`, `offline-storage`, `server`, `server-postgres` and
`gate-parity` passed. Local, on a Windows laptop, on a copy with the same files as that commit: `ruff check .` passed; `pytest -q`
6175 passed, 19 skipped; the whole suite with `TEST_DATABASE_URL` on a temporary PostgreSQL 6192 passed, 2 skipped (one needs
`bs4`, which is not a server requirement; the other is the by-hand migration test); `tests/test_migrations.py` with
`MIGRATION_TEST_DATABASE_URL` on an empty PostgreSQL 10 passed; `alembic upgrade head` on an empty PostgreSQL reached `0007`;
gate and app-signal parity passed; `check_mobile_sync.py` 9 passed; `review_pr8_boundaries.py` 4 passed. The other phone
tests were run by CI only. Not run: the Docker server build, a phone.

**SA-2 results, `develop` at `eba6593`, on a Windows laptop, not a CI pass:** `pytest -q` 5554 passed, 18 skipped; `ruff check .` passed; PostgreSQL (temporary container, `test_api`, `test_pgvector_store` and the chat, check-in, matcher, upload and muscle tests) 427 passed; gate and app-signal parity passed; `check_mobile_sync.py` exit 0, 7 passed; `review_pr8_boundaries.py` 4 passed; mobile `npm test` 89 suites, 2331 passed; `test:storage` 100 passed; `tsc --noEmit` passed; lint 0 errors, 62 warnings; the server Docker image built and started the app. Not checked on a phone.

- **For Taha (found while checking T8b, tried with a temporary test that is not in the repo):** when a typed message makes the server open **two** questions (`unable` and `numb` in the test), the phone opens only the first (`askOpened` in `mobile/src/chat/live/writeInFlow.ts` takes one id and drops the rest). `numb` is asked later only if the `sensation` answer was Yes or unknown, so with a No it is not asked on the phone, while the server still holds the result at CLARIFY until it is answered. Typed answers are behind the dev flag. **Fix before any release switch (DEC-4).** Fixed in #109: every opened question is asked.
- **For TA-7:** `parseChatReply` rejected `next: null`, which the server sends for later chat messages on an escalated thread. Fixed in #107.
- **For ZD-3 (S10 drafts):** the drafts now also match with "left/right", "even" and "just" added, and hold more English wordings. **On 26 new made-up sentences they caught 2, before and after those wordings.** With every region on in a temporary copy, 14 knee, ankle, neck and hip questions stayed SAFE after the danger answer, and gave RED_FLAG when the start was recorded as an injury (existing gate rules, unchanged). Details: `docs/review/s10-region-phrases.md`. Nothing is switched on.

### 0.5c Whole team

| ID | P | Task | Done when |
|---|---|---|---|
| TEAM-1 | P0 | Hold one meeting and answer DEC-1 to DEC-8 | the 0.2 table is filled in |
| TEAM-2 | P0 | GitHub billing, then CI (`mobile`, `offline-storage`, `server`, `server-postgres`, `gate-parity`). Taha is the repository owner | jobs start and are green on `develop`. Until then each PR says its checks were local |
| TEAM-3 | P0 | Review backlog. No review is recorded in this file for #75 to #77 and #80 to #90; GitHub showed none for #91, #93 to #96; #92 has only Zaid's partial one. Gate, safety, storage and server changes first | each is reviewed by a non-author who read it, or listed as accepted without review. Old acceptance boxes in section 3 are ticked only by a real review |
| TEAM-4 | P0 | Final check before the freeze: all commands in `CLAUDE.md` section 9 on the final commit, a Docker server build, the TA-3 rows rerun after fixes | results written in one PR with the commit id |
| TEAM-5 | P1 | Repository and project records: protect `develop` and `main` (panel A07); look at the dependency audit findings without forced upgrades (A11); add real panel feedback to `docs/panel-action-register.md` and close or restate A01 to A11 (the register is old); confirm what the final report still needs (`docs/person-a-handoff.md` said it was not started, as of October) | the register and this file match reality |
| TEAM-6 | P2 | PR 0 for trace and description (plan section 15): decision table with Zaid's and Saud's approval boxes; `shared/formats.md` version 4 and the mapping file need all three | approved item by item before dependent work merges |
| TEAM-7 | P1 | Keep docs true: update this section in the PR that finishes a task; update `CLAUDE.md` when a rule or fact changes | no task here is finished without its row marked |

### 0.6 Pain trace and typed description: review of the plan

Source: `docs/trace-and-description-plan.md` (plan only, no code). **Where this list and the plan differ, agree it in PR 0.**

**Keep:** the trace never changes the gate; typed text never answers a red-flag question; a failed check never means "no danger"; unknown stays unknown; the doctor sees the original first and the translation marked unverified.

**Change or add:**
1. **Snapping rule leaves about half unlabelled.** Evenly sampled surface points, male model, with #97's maps (not finger taps; female and phone not tested): front 51% one label, 35% several, 14% none; back 50% / 25% / 25%. Fix the maps (TA-2) and measure again; at review let the patient choose between the possible **body areas**, "Not sure" kept unresolved (this changes "candidates are doctor-only"); stop unresolved noise filling the 12-stop limit; agree a pass mark before building the screen.
2. **Map errors** found while checking: TA-2.
3. **Demo scope:** `__DEV__` flags never appear in a release APK (DEC-4).
4. **Chest and abdomen:** #93 offers a fix (ZD-2). For any hit that still has no question, keep rule 4 (DEC-5). This does not fix missed phrases.
5. **The hold:** from the code, every tap saves a new answer event, even with the same value. Record the latest event number when a hit is saved and release only after a later **tap**. Pre-filled answers use the same save path, so a newer event alone is not proof of a tap: reject mappings to pre-filled questions in version 1. Not run; test resume, Back and upload.
6. **Early upload:** reference section 7b. No new mid-assessment upload before TA-6(a).
7. **Cut version 1:** no suggested onset, character or aggravating fields (choices undefined) and no `/description/screen` preview route. **Trade-off:** a danger found only in the server's translation then arrives after upload, possibly much later; the team must accept this. Notification and retention stay open.
8. **Offline wording:** say online checks did not run; keep buttons and urgent-help guidance (as TA-5).
9. **Old facts in the plan:** #93, #95, #96 are merged; chest and breathing phrases are 51 and 46; "my arm will not move" is now covered; "I cant feel my legs" did not match the shoulder list when tried on #95; #97 addresses the 45 ids and the abdomen.
10. Plan sections 16 (unverified items) and 17 (15 clinical questions) stay open and travel with each PR.

**Plan PRs and owners here:** PR 0 = TEAM-6; PRs 1-4 = TA-9; PRs 5-8, 10, 11 = TA-10; PR 9 = SA-8; PR 12 = TA-11.

### 0.7 Needs people outside the team

No team member may fill these in. Until it happens, content stays "draft, awaiting clinician review". They do **not** block showing features in the demo, but they do block saying anything is reviewed.

| What | Where the questions are |
|---|---|
| Orthopedic doctor: D1 to D11 (D11: tell a doctor about an unfinished red-flag record, and how long to keep it) | section 6; `docs/doctor-session.md` (28 rows) |
| Doctor: provisional choices to confirm or change | `docs/provisional-until-doctor.md`; `docs/open-points-for-doctor.md` |
| Doctor: shoulder-tip pain mimic question (not drafted), shoulder muscle-to-zone map | D1; `docs/shoulder-pain-zones-proposal.md` |
| Doctor: trace and description questions | plan section 17 |
| Doctor: free text on red-flag questions (off until answered) | D10 |
| Native Urdu and Roman Urdu speaker | ZD-8 |
| Retention, deletion and consent withdrawal (project and privacy decision, not only clinical) | plan section 11; SA-10 |

### 0.8 Cut line (proposed; agree in TEAM-1)

| Keep to the end | Cut first, in this order |
|---|---|
| All P0: phone safety checks, #97 and map fixes, chest and abdomen fix, red flag to doctor, chat movement rule, reviews, final checks, demo build | 1. TA-12 animated legs · 2. TA-10 and SA-8 typed description · 3. TA-9 trace · 4. SA-7 and TA-6 early upload (typed answers stay developer-only) · 5. SA-6 for regions beyond knee, ankle, lower back |

A cut item stays in this list marked **CUT, with the date and why**, and the demo must say what is not available. Never cut a safety rule to save time.

### 0.9 Where the old ids went

| Old | New | Old | New |
|---|---|---|---|
| Z-A, S-A | SA-1 (Zaid's part recorded) | S-B | SA-3, TA-7 |
| Z-B (#95 merged) | ZD-3 (keep adding wordings), DEC-6 | S-C | SA-9, TA-7 |
| Z-C, Z-D | ZD-3 | S-D, S10 | SA-5, SA-6 |
| Z-E | ZD-5 | S-E | SA-4 |
| Z-F | ZD-6 | S-F, section 7b | DEC-3, SA-7, TA-6 |
| Z-G, S7, T8b | ZD-1, SA-1, ZD-8 | S-G, S6 (#93 merged), Z7 | ZD-2, ZD-4 |
| Z-H, Z2 | ZD-9, 0.7 | Z6 | ZD-5 (not planned) |
| T3, T5, T7 checks | TA-3 | T10 | TA-3, ZD-8 |
| 45 structures | TA-1, TA-2 | Phase 2 legs | TA-12 |
| Billing, reviews, dates | TEAM-2, TEAM-3, DEC-8 | #89 open check | TA-3, ZD-1 |
| Section 7 unchecked weekly items | TA-3, TEAM-2, TEAM-4, ZD-9 | D1 to D10, D11 | 0.7, ZD-9 |

---

## 1. Context (history; section 0 is current)

- **Project.** ShifaKinetix is a musculoskeletal (MSK) triage demo: an Expo/React Native phone app with SQLite and a FastAPI server.
  It is a university FYP demo and not a medical device. Team: Zaid (Person A: safety, questions, content, tests), Saud (Person C:
  server, gate wiring, ranking, chat), Taha (Person B: 3D, mobile, UI).
- **The chain, per region.** pick the body area -> confirm -> fixed red-flag questions -> gate (RED_FLAG / SAFE / CLARIFY) -> only if
  SAFE: narrowing questions and movements -> "where did you feel it" pain zones -> narrowing result -> ranked report for the doctor.
  The ranked differential is doctor-only. An LLM never decides a safety outcome and never reorders the ranking.
- **Where we were on 2026-11-27 (see section 7a for now).** 13 regions have red-flag banks, gate rules, test cases and narrowing data. Only the **shoulder** is enabled and
  has the whole chain (region map, movements with animation, pain zones, condition table, ranked report). Knee, ankle and lumbar
  have movements (text in en, ur and roman, no animation) and pain zones with labels. The other nine regions stop after the gate and narrowing data.
  **Since the first version of this file:** the formats are at schemaVersion 3 (Z1), the server judges each intake under its own region's bank
  (S1), the ranking and conditions loader work per region (S2, no table except the shoulder's yet), the mock model mode and API examples exist (S3),
  the phrase lists are 221 phrases with a labelled set (Z8), the phone has a region registry with a draft line and a fail-closed chat guard (T1),
  all 13 regions have a map, geometry and labels for both bodies (T2), knee, ankle and lumbar have static guided movements (T4), the phone sends `region` on every non-shoulder event (T6), the zones have their `subRegions` (Z3b), the phone banks for knee, ankle and lumbar exist (Z5), the condition tables are drafted for all 12 other regions (Z4, provisional), all gate wiring is done (item B, #69), and an optional pgvector store for the reference text exists with a measuring tool (#70, #74; the keyword index stays the default). T7, T8, T8b and T9 are merged (#76, #81 to #86) and so is the server part of T7 (S9, #78). Still open: the doctor session (Z2) and so every doctor sign-off, T3 (wire each region in the UI), T5, T10, S6, S7, S10 and Z7.
- **Goal.** Every region works from pinpointing to the doctor's report and differential, and the doctor verifies the content
  afterwards. For the demo a region is shown once its flow is wired; its content stays "draft, awaiting clinician review" until reviewed.
- **Dates.** Demo freeze is DEMO_FREEZE. Content from Zaid and the doctor is due by CONTENT_DUE. Both are placeholders until Taha fills them in.
- **Base branch.** PRs go into `develop` (`docs/team-workflow.md`), with a merge commit and no squash.

## 2. Hard rules for everyone

- No src/gate evaluator or answer-model change without Zaid AND Saud both approving in the PR.
- A region is switched on in the demo once its flow is wired and tested. Doctor review is not required for the demo (decision of 2026-11-28); never claim a review that did not happen. (The copies of the old rule inside the plan-mode prompts below are history.)
- Red-flag questions have no Skip; unknown is never "no"; an unregistered region fails closed in BOTH evaluators.
- Nothing is called validated, approved or clinician-approved.
- Every number needs a source or is marked "software policy / doctor to confirm".
- No Straight Leg Raise, back arch or bridge self-tests until the doctor decides. No self-performed movements for neck, chest,
  abdomen or head/jaw.
- One branch and one PR per task, reviewed by a DIFFERENT member, who reads the content before merging. Green CI is not a review.
- Merge commit, keep branches.

Also from `CLAUDE.md`, still binding: frozen core files (`shared/gate_rules*.json`, `shared/questions_*.json`, `shared/formats.md`,
the gate test cases, `mobile/src/gate/evaluate.ts`, `server/app/gate.py`, `session_gate.py`, `audit.py`) change only in a task that is
about them, and `python scripts/check_gate_parity.py` must pass. Never invent a medical fact, threshold, drug or dose: add a `TODO` and
ask the doctor. Gate test-case JSON is generated: edit `scripts/build_*_cases.py`, not the JSON.

**How to use this file.** Find your block, check "blocked by", open a branch from `develop`, paste the Plan-mode prompt into your own
Claude Code, approve the plan, do the work, tick the acceptance list in the PR, and ask a different member to review the content.

**Where facts below came from.** `docs/review/region-audit-2026-11.md` (the audit), `docs/open-points-for-doctor.md` (#47),
`docs/format-change-proposal.md` (#29), `docs/format-proposal-region-and-universal-block.md` (#51), `docs/server-api.md`, and a read of the code.

## 3. Tasks per person

### 3A. Zaid

### Z1. `shared/formats.md` schemaVersion 3 (one PR for #29 and #51)

- **Status: DONE** (PR #54, merged). `shared/formats.md` is at schemaVersion 3 and `docs/gate-contract.md` is updated. No evaluator changed. The reviewers (Saud and Taha) tick the acceptance list in the PR.

- **Priority:** DEMO-CRITICAL. **Blocked by:** nothing (all three owners answered #29 and #51). **Unblocks:** S1, S6, T6, T8.
- **What and why.** #29 and #51 were merged as proposals only. `shared/formats.md` has no `schemaVersion` or `region` text today
  (a grep found none). Nobody can build the region on sync events, the zone answer or the provenance keys until it is written once.
- **Agreed decisions to write down** (from the #29 and #51 comments): the answer gets optional `source` (`chip | not_sure | skip |
  write_in_confirmed | write_in_unmatched`) and `rawText` (kept on the phone only, never sent to the server); the sync envelope gets an
  optional `region` (registry key, absent means shoulder); the movement result gets optional `painZones` and `painZonesState`
  (`answered | unknown | not_asked`); questions get optional `optionIds`, `allow_free_text`, `allow_skip` (always false for red flags),
  `allow_not_sure`, `needs_body`, `body_focus`; `schemaVersion` 2 -> 3 once; old files stay valid.
- **Files.** `shared/formats.md` (frozen), `docs/gate-contract.md`, `scripts/build_gate_cases.py`, `scripts/build_app_signal_cases.py`,
  `scripts/check_gate_parity.py`, `scripts/check_app_signal_parity.py`. Read `server/app/gate.py` `is_valid_answer` (line 122) to confirm
  it ignores unknown keys (#29 section 2 says it does; **unverified here**).
- **Acceptance (reviewer ticks):**
  - [ ] `formats.md` documents every key above, marks each optional, and states `schemaVersion: 3`.
  - [ ] `docs/gate-contract.md` is updated and says the new keys never change a gate decision.
  - [ ] New generated cases prove an answer with extra keys gives the same output as one without, in BOTH evaluators.
  - [ ] "Not sure", Skip, unmatched and unconfirmed text are all `state: "unknown"`, `value: null`, never false or 0.
  - [ ] No evaluator code changed. If one must, Saud and Zaid both approve in the PR.
  - [ ] Saud AND Taha reviewed it.
- **Test:** `python scripts/check_gate_parity.py`, `python scripts/check_app_signal_parity.py`, `cd server && pytest -q`, `cd mobile && npm test`.
- **Reviewer reads:** the whole `formats.md` diff, `#29` sections 3 to 7 and `#51` section 2, and the new fixtures.

**Plan-mode prompt for your Claude Code:**

```text
Task Z1: write shared/formats.md schemaVersion 3 for the decisions in docs/format-change-proposal.md (#29) and
docs/format-proposal-region-and-universal-block.md (#51), using the answers in the comments on those PRs. Update docs/gate-contract.md,
add generated cases proving extra keys do not change gate output, and keep both evaluators untouched. Investigate the files named in
docs/pending.md block Z1, then give me a plan with the exact fields, the cases to add, and the commands to run.

RULES (never break): No src/gate evaluator or answer-model change without Zaid AND Saud both approving in the PR. A region is never enabled for release until its whole column is done and the doctor has reviewed it. Red-flag questions have no Skip; unknown is never "no"; an unregistered region fails closed in BOTH evaluators. Nothing is called validated, approved or clinician-approved. Every number needs a source or is marked "software policy / doctor to confirm". No Straight Leg Raise, back arch or bridge self-tests until the doctor decides; no self-performed movements for neck, chest, abdomen or head/jaw. One branch and one PR per task, reviewed by a DIFFERENT member who reads the content; green CI is not a review. Merge commit, keep branches. Everything stays "draft, awaiting clinician review". Read CLAUDE.md and docs/codebase-guide.md first. This is Plan mode: investigate, then propose a plan; edit nothing until I approve.
```

### Z2. Doctor decisions package and review log

- **Status: PACKAGE DONE, session still to hold** (Zaid, PR #88, merged): `docs/doctor-session.md` is a one-sitting checklist of 22 items (24 since D11 and the ZD-2 row were added on 2026-11-29; D11 is not drafted), each with what is drafted now, the PR that follows if the doctor changes it, and a place for the answer. Each of the first 22 items is already drafted provisionally (`docs/provisional-until-doctor.md`), so nothing waits on the session for the deadline. The doctor's name and date go in a row only when the doctor answered it. S6 and Z7 no longer wait on this task.

- **Priority:** DEMO-CRITICAL for the process (every other content task waits on a doctor answer). **Blocked by:** nothing. **Unblocks:** Z4, Z7, S6, release of any region.
- **What and why.** The audit and #47 list decisions only the doctor can make (section 6 of this file). Zaid books the session, brings
  the checklist, and records the answers. No answer is invented: an undecided item stays marked "doctor to confirm".
- **Files.** `docs/open-points-for-doctor.md` (#47, on develop), `docs/review/region-audit-2026-11.md`, `docs/clinician-review/*.md`
  (one file per region plus `README.md`, `review-log.csv`), `scripts/build_review_log.py`. Commit `d081cba` shows that a stale review
  log fails a freshness test, so regenerate the log after any source change (**test name unverified**: find it with
  `grep -rn "review_log\|review-log" server/tests`).
- **Acceptance:**
  - [ ] Section 6 of this file is answered item by item, with the doctor's name and date ONLY for items the doctor really reviewed.
  - [ ] Each decision becomes a separate small PR (one topic each); any gate-rule or question change needs Zaid AND Saud.
  - [ ] `docs/clinician-review/` and the log are regenerated and the freshness test passes.
  - [ ] Nothing is written as "approved" for an item the doctor did not see.
- **Test:** `python scripts/build_review_log.py`, `cd server && pytest -q tests/test_rules_have_sources.py`, then the full `pytest -q`.
- **Reviewer reads:** each changed rule or question against its NHS or paper source, and the doctor's wording in the PR.

**Plan-mode prompt for your Claude Code:**

```text
Task Z2: prepare and run the doctor session. Read docs/pending.md section 6, docs/open-points-for-doctor.md and
docs/review/region-audit-2026-11.md. Produce a one-page checklist the doctor can answer in one sitting, a place to record answers, and a
list of the small PRs each answer will cause (one topic per PR). Do not change any gate rule or question until the doctor has answered
and Saud has agreed. Plan only.

RULES (never break): No src/gate evaluator or answer-model change without Zaid AND Saud both approving in the PR. A region is never enabled for release until its whole column is done and the doctor has reviewed it. Red-flag questions have no Skip; unknown is never "no"; an unregistered region fails closed in BOTH evaluators. Nothing is called validated, approved or clinician-approved. Every number needs a source or is marked "software policy / doctor to confirm". No Straight Leg Raise, back arch or bridge self-tests until the doctor decides; no self-performed movements for neck, chest, abdomen or head/jaw. One branch and one PR per task, reviewed by a DIFFERENT member who reads the content; green CI is not a review. Merge commit, keep branches. Everything stays "draft, awaiting clinician review". Read CLAUDE.md and docs/codebase-guide.md first. This is Plan mode: investigate, then propose a plan; edit nothing until I approve.
```

### Z3. Knee, ankle and lumbar movements and pain zones: the missing fields

- **Status: DONE for the text fields** (PR #57, merged): `name`, `startPosition`, `instruction`, `caution` in en, ur and roman, `order`, `inPatientFlow`, `suggestsStructures` on all 18 movements, and `labels` plus `review` on all 41 zones. `subRegions` on the zones was task **Z3b** below: DONE (see its status line).

- **Priority:** DEMO-CRITICAL (the movement and pinpoint steps cannot be built without them). **Blocked by:** T2 (zone sub-region ids) for `subRegions` only; the text fields are not blocked. **Unblocks:** T4, T5.
- **What and why.** Today each knee, ankle and lumbar movement in `shared/narrowing_<region>.json` `movements[]` has only: `id`,
  `description`, `positiveWhen`, `adaptation`, `source`, `label`, `painZones`, `painZonesSource`, `selfPerform`. The shoulder movement
  screen also needs `name`, `instruction`, `caution` in en, ur and roman, a start position, `order`, `view` and the structures a movement
  suggests (`suggestsStructures`). Zone entries in `shared/pain_zones_{knee,ankle,lumbar}.json` and in each movement's `painZones` have
  an English label only and no `review` tag, no ur or roman labels and no `subRegions`.
- **What to add** (field names to confirm with Taha in the PR, so the phone reads them without a rewrite): `name`, `instruction`,
  `startPosition` each as `{en, ur, roman}`; `order`; `suggestsStructures` (ids that exist in the region map T2 produces); per zone `label {en, ur, roman}`,
  `review: "draft, awaiting clinician review"`, and `subRegions` once T2 sends the ids. The fixed safety note stays exactly as in `selfPerform.safetyNote`.
- **Do not add:** any lumbar `standing_back_arch`, `bridge` or `side_lying_leg_lift` to the patient flow (all three are `doctor_to_confirm`), or any straight leg raise (it lives in `nerveTests`, not `movements`).
- **Files.** `shared/narrowing_{knee,ankle,lumbar}.json`, `shared/pain_zones_{knee,ankle,lumbar}.json`, `scripts/add_movement_zones.py`,
  `scripts/add_self_perform_notes.py`, tests `server/tests/test_movement_zones.py`, `test_self_perform_notes.py`, `test_pain_zones.py`,
  `test_narrowing_content.py`. New keys may break strict checks in these: **unverified**, run them first.
- **Acceptance:**
  - [ ] All 18 movements have en/ur/roman `name` and `instruction`; Urdu and Roman Urdu are marked for native review (`mobile/src/i18n/nativeReview.ts` is a manual list).
  - [ ] All 41 zone ids keep their current ids (Taha confirmed them against the 3D model in #40). Only labels and tags are added.
  - [ ] Every `doctor_to_confirm` movement stays flagged and is excluded from the patient flow.
  - [ ] The script that generates the data is updated, not just the JSON.
- **Test:** `cd server && pytest -q tests/test_movement_zones.py tests/test_self_perform_notes.py tests/test_pain_zones.py tests/test_narrowing_content.py`.
- **Reviewer reads:** every Urdu and Roman Urdu string with a native speaker, and each instruction against its source.

**Plan-mode prompt for your Claude Code:**

```text
Task Z3: add the missing movement and pain-zone fields for knee, ankle and lumbar (see docs/pending.md block Z3). Compare the
fields of shared/narrowing_knee.json movements with mobile/src/data/movements_shoulder.json (the shoulder schema), propose exact field
names, update scripts/add_movement_zones.py and scripts/add_self_perform_notes.py instead of hand-editing JSON, and list which tests may
need updating. Do not add the lumbar back arch, bridge, side-lying leg lift or any straight leg raise to the patient flow.

RULES (never break): No src/gate evaluator or answer-model change without Zaid AND Saud both approving in the PR. A region is never enabled for release until its whole column is done and the doctor has reviewed it. Red-flag questions have no Skip; unknown is never "no"; an unregistered region fails closed in BOTH evaluators. Nothing is called validated, approved or clinician-approved. Every number needs a source or is marked "software policy / doctor to confirm". No Straight Leg Raise, back arch or bridge self-tests until the doctor decides; no self-performed movements for neck, chest, abdomen or head/jaw. One branch and one PR per task, reviewed by a DIFFERENT member who reads the content; green CI is not a review. Merge commit, keep branches. Everything stays "draft, awaiting clinician review". Read CLAUDE.md and docs/codebase-guide.md first. This is Plan mode: investigate, then propose a plan; edit nothing until I approve.
```

### Z3b. `subRegions` on the pain zones of knee, ankle and lumbar (the Zaid part of the sub-region work)

- **Priority:** DEMO-CRITICAL (T5 cannot point a zone on the body without it). **Blocked by:** nothing: T2 is done. **Unblocks:** T5.
- **Status: DONE** (Zaid, PR #71, merged): `subRegions` added by `scripts/add_movement_zones.py` to the 30 body-area zones (of 41) of knee, ankle and lumbar (closed lists and each movement's `painZones`), checked against the maps both ways by `server/tests/test_pain_zone_subregions.py`; zone ids unchanged. Of the seven open questions, three need the doctor (`docs/open-points-for-doctor.md` section 9); the rest are answered in the PR.
- **What and why.** Z3 added labels to the 41 zones but not `subRegions` (a grep of `shared/pain_zones_*.json` and `shared/narrowing_*.json` finds none), because the ids did not exist yet. T2 now provides them.
  For knee, ankle and lumbar the sub-region ids are **your zone ids without the region prefix** (`knee.front_thigh` is the sub-region `front_thigh`), so for most zones `subRegions` is just that one id.
  The ids, how they were chosen and **seven open questions for Zaid** are in `docs/review/region-subregion-ids-for-zaid.md`. Examples of the questions: `knee.ankle_heel` holds no structure in the map; the lower back is a midline region with no left or right; two regions have different ids for the same body area.
- **What to add.** Per zone (in `shared/pain_zones_<region>.json` and in each movement's `painZones` in `shared/narrowing_<region>.json`): `subRegions: [<ids from the region map>]`. The chips `spreads`, `elsewhere` and the `slr_*` zones have none. Generate it from `scripts/add_movement_zones.py`, do not hand-edit.
- **Acceptance:**
  - [ ] Every spatial zone has `subRegions`, and every id is in `mobile/src/regions/data/regions_<region>.json` (`subRegions[].id`); a test in `server/tests` checks this against the map files.
  - [ ] The seven open questions in the doc are answered in the PR (or marked "doctor to confirm").
  - [ ] Zone ids are unchanged. The generator script is updated, not just the JSON.
- **Test:** `cd server && pytest -q tests/test_movement_zones.py tests/test_pain_zones.py tests/test_narrowing_content.py`, and `cd mobile && npx jest __tests__/regionMaps.test.ts` (it checks the zone ids against the maps).
- **Reviewer reads:** the ids against the 3D body (Taha checks where each zone sits), and the doc's open questions.

### Z4. Condition tables for the doctor's differential

- **Status: DONE for all 12 regions, provisional** (Zaid, PR #73, merged): `server/data/conditions_<region>.json` for knee, ankle, lumbar, neck, hip, elbow, wrist, chest, abdomen, calf, forearm and head (7 or 8 conditions each, 3 to 6 danger conditions each, built by `scripts/build_condition_tables.py`), written without the doctor (unavailable until about 2026-12-02; the team and supervisor agreed). Every choice is in `docs/provisional-until-doctor.md` for the doctor to change later. T9 (the doctor report per region) is unblocked.

- **Priority:** DEMO-CRITICAL for **knee, ankle, lumbar FIRST**; the other nine regions are CAN SLIP. **Blocked by:** nothing now: S2 (the loader and validator) is merged, so the validator runs on a new table. D-items in section 6 for the danger conditions. **Unblocks:** T9, the whole "differential" end of the chain.
- **What and why.** The ranked differential reads `server/data/conditions_<region>.json`. Only `conditions_shoulder.json` exists, so a
  non-shoulder intake gets `differential: []` today. Each region needs its own table, written with the doctor.
- **Shape** (copy `server/data/conditions_shoulder.json`): `schemaVersion`, `contentVersion`, `label`, `note`, `featureKinds`,
  `conditions[]`. Each condition: `id`, `name`, `danger` (true/false), `features[]`, `source` (a URL), `label`
  ("draft, awaiting clinician review"). Each feature is exactly one of `q` (a question id in THAT region's bank, with `expect`, `w`, optional
  `defining`), `movement` (an id in that region's `narrowing_<region>.json`, with `expect`, `w`) or `region` (a sub-region, with `expect`, `w`).
- **Rules the validator enforces** (`server/app/conditions.py`, `validate`, about lines 36 to 100): 6 to 8 conditions; every condition has an
  id, a name, a source, the exact label and a boolean `danger`; weights are whole numbers of 1 or more; a `danger` condition needs a
  `defining` feature; `defining` only on a question feature that is not a context question; no feature listed twice.
- **Content rules.** Weights are "software policy / doctor to confirm". Every condition needs a source. Start the danger conditions from the audit
  (`docs/review/region-audit-2026-11.md`, check 4): knee and ankle Ottawa fracture; lumbar cauda equina, infection, cancer; hip septic joint or cannot bear weight;
  calf DVT; the doctor picks the rest. For chest, abdomen and head/jaw include the non-MSK causes in section 6, item D9.
- **Acceptance:**
  - [ ] One file per region, 6 to 8 conditions, every danger condition has a defining feature.
  - [ ] Every `q` id exists in that region's questions file and every `movement` id exists in that region's narrowing file.
  - [ ] Every condition has a source URL that resolves (`python scripts/verify_sources.py`, usage **unverified**).
  - [ ] The doctor has seen the list (name and date recorded only if true).
- **Test:** after S2 lands, `cd server && pytest -q tests/test_conditions.py tests/test_ranking.py tests/test_rules_have_sources.py`.
- **Reviewer reads:** each condition's features against its source, and that no patient-facing text names a condition.

**Plan-mode prompt for your Claude Code:**

```text
Task Z4: draft server/data/conditions_knee.json, then ankle, then lumbar, in the exact shape of
server/data/conditions_shoulder.json, validated by the rules in server/app/conditions.py. Use only conditions the doctor approves for the
list, sources from NHS pages already in shared/clinical_sources.json where possible, and mark all weights "software policy / doctor to
confirm". Do not invent medical facts: add a TODO and ask me. Plan only: give me the proposed condition list per region and the files.

RULES (never break): No src/gate evaluator or answer-model change without Zaid AND Saud both approving in the PR. A region is never enabled for release until its whole column is done and the doctor has reviewed it. Red-flag questions have no Skip; unknown is never "no"; an unregistered region fails closed in BOTH evaluators. Nothing is called validated, approved or clinician-approved. Every number needs a source or is marked "software policy / doctor to confirm". No Straight Leg Raise, back arch or bridge self-tests until the doctor decides; no self-performed movements for neck, chest, abdomen or head/jaw. One branch and one PR per task, reviewed by a DIFFERENT member who reads the content; green CI is not a review. Merge commit, keep branches. Everything stays "draft, awaiting clinician review". Read CLAUDE.md and docs/codebase-guide.md first. This is Plan mode: investigate, then propose a plan; edit nothing until I approve.
```

### Z5. Mode A discriminator banks and structure banks for the phone (per region)

- **Status: DONE for all 13 region banks.** Knee, ankle and lumbar were merged in PR #72 and the other nine in PR #88; the shoulder bank is also present. Built by `scripts/build_region_banks.py` and checked by `server/tests/test_region_banks.py`. The structure-type weights remain software policy / doctor to confirm. Urdu and Roman Urdu review is outside current scope. **Hard rule kept:** for neck, chest, abdomen and head or jaw the bank never asks the patient to perform a movement; questions that originally told the patient to move are phrased as observations and retain `sourceWording`. Current all-region wiring is complete; guided movements remain limited to four regions.

- **Priority:** DEMO-CRITICAL for knee, ankle, lumbar; CAN SLIP for the nine others. **Blocked by:** nothing now: T2 is done, so the structure ids exist (`mobile/src/regions/data/regions_<region>.json`). **Unblocks:** T3.
- **What and why.** The phone's narrowing questions come from `shared/narrowing_bank_shoulder.json` (`mobile/src/narrowing/bank.ts` line 7) and its
  structure-type questions from `shared/structure_type_bank_shoulder.json` (`mobile/src/narrowing/structureBank.ts`, line **unverified**). Neither
  exists for another region. `narrowing_<region>.json` `questions[]` already has the questions (id, order, type, English `text`, `supports`, `basis`, `source`), but the shoulder bank
  also needs `text` in en, ur and roman, plus a `why` per question.
- **Files.** New: `shared/narrowing_bank_<region>.json`, `shared/structure_type_bank_<region>.json`. Read: `shared/narrowing_bank_shoulder.json`, `shared/narrowing_<region>.json`. Taha generalises the loaders in T3.
- **Acceptance:**
  - [ ] Same shape as the shoulder files (`label`, `note`, `audit`, `questions`), every question in en, ur and roman with `why`, `source`, and the draft label.
  - [ ] `supports` ids exist in the region map (T2) or the narrowing muscles list.
  - [ ] Urdu and Roman Urdu are marked for native review.
- **Test:** the schema test Taha adds in T3; `cd server && pytest -q tests/test_narrowing_content.py`.
- **Reviewer reads:** each question's wording and source.

**Plan-mode prompt for your Claude Code:**

```text
Task Z5: create shared/narrowing_bank_<region>.json and shared/structure_type_bank_<region>.json for knee, ankle and lumbar first,
in the shape of the shoulder files, from the questions already in shared/narrowing_<region>.json. Add en, ur, roman text and a why per
question, with sources and the draft label. Do not invent medical facts. Plan only.

RULES (never break): No src/gate evaluator or answer-model change without Zaid AND Saud both approving in the PR. A region is never enabled for release until its whole column is done and the doctor has reviewed it. Red-flag questions have no Skip; unknown is never "no"; an unregistered region fails closed in BOTH evaluators. Nothing is called validated, approved or clinician-approved. Every number needs a source or is marked "software policy / doctor to confirm". No Straight Leg Raise, back arch or bridge self-tests until the doctor decides; no self-performed movements for neck, chest, abdomen or head/jaw. One branch and one PR per task, reviewed by a DIFFERENT member who reads the content; green CI is not a review. Merge commit, keep branches. Everything stays "draft, awaiting clinician review". Read CLAUDE.md and docs/codebase-guide.md first. This is Plan mode: investigate, then propose a plan; edit nothing until I approve.
```

### Z6. Pain zones for the other nine regions

- **Priority:** CAN SLIP, and **not planned**. **Blocked by:** a decision to give those regions movements. **Unblocks:** nothing now.
- **Why it is here.** The hard rules limit self-performed movements (Mode B) to shoulder, knee, ankle and lumbar. The pain-zone step follows a movement, so the nine
  other regions need no zones unless the doctor allows movements for them. Do not start this task without that decision.

### Z7. Move the universal question copies into the shared block

- **Priority:** CAN SLIP. **Blocked by:** Z2 (the doctor sets the flags and levels) and S6 (both evaluators can merge the block). **Unblocks:** the audit's "missing universal flags".
- **What and why.** `breathing`, `chest` and the rules `E_breathing`, `E_chest` are copied into every bank; their safety fields are identical
  and a test guards that (`server/tests/test_universal_questions.py`, verified to exist). Night pain, weight loss, cancer history and rapid
  progression are **not** universal today (#51 section 3). After S6, move the copies into `shared/questions_universal.json` and
  `shared/gate_rules_universal.json` region by region.
- **Acceptance:**
  - [ ] One region per PR; `check_gate_parity.py` and `test_universal_questions.py` are green at every step.
  - [ ] Each bank that adopts it has its content version bumped (`knee-1` to `knee-2` and so on).
  - [ ] No flag is added before the doctor sets it and its level. Safety fields cannot be overridden.
- **Test:** `python scripts/check_gate_parity.py`, `cd server && pytest -q`, `cd mobile && npm test`.
- **Reviewer reads:** every moved question's safety fields against the old copy.

### Z8. Urdu write-in test set, phrase lists, and the device-record cases D14 to D22

- **Status: DONE** (PR #61, merged): `shared/red_flag_phrases.json` has 221 phrases, `shared/match_labelled_set.json` has 62 synthetic items (zero dangerous errors), and `docs/device-test-record.md` defines D1 to D22. Urdu and Roman Urdu items are machine-written and still need a native speaker.

- **Priority:** CAN SLIP. **Blocked by:** Z1 for the answer fields. **Unblocks:** T8 (matcher), T10.
- **Files.** `shared/red_flag_phrases.json`, `shared/match_instruction_patterns.json`, `shared/match_labelled_set.example.json`, `shared/blocked_wording_ur.json` (all exist).
- **Device record.** `docs/device-test-record.md` is on `develop` and defines D1 to D34, all "Pending" until run on a phone (PR #80, merged). All 34 rows were still Pending on 2026-11-27. D1 to D22 are the shoulder flow (D14 to D22 were found on the earlier branch and kept); D23 to D34 were added on 2026-11-25 for the region scope, language, movement safety note, and the patient and doctor views. A table at the end lists the rows to add when T3, T5, T7, T8 and T9 merge.
- **Acceptance:**
  - [ ] A labelled set of written-in phrases in English, Urdu and Roman Urdu, danger phrases first; the dangerous-error target is zero.
  - [ ] Phrase lists per region question bank (needed by S4) and marked for native review.
  - [ ] D14 to D22 defined in a doc on `develop`, each with a pass condition.
- **Test:** `cd server && pytest -q tests/test_match_api.py tests/test_text_filter_urdu.py` (file names as listed in the repo; **unverified** that they cover new phrases).

### 3B. Saud

### S1. Region on the intake (migration 0004) and per-bank validation

- **Status: DONE** (PR #55, merged). `region` on sync events (absent means shoulder), `intakes.region` (migration 0004), `409 REGION_MISMATCH`, `422 REGION_UNSUPPORTED`, the intake's own bank and `rule_version` in the audit row. Taha's T6 is now unblocked.

- **Priority:** DEMO-CRITICAL, and the start of the **server region chain**. **Blocked by:** Z1 (formats v3). **Unblocks:** T3, T6, S4.
- **What and why.** The server still judges every intake under the shoulder bank: `api.py:22` imports the shoulder `CONTENT_VERSION`, and `api.py:46-48`
  rejects any event whose `contentVersion` differs. The envelope has no region, and question ids overlap between banks, so it cannot be inferred. A knee intake
  therefore fails closed but can never be uploaded.
- **What to build** (the agreed design in #51 section 2): optional `region` (registry key) on answer and context events; absent means shoulder; stored once on
  the intake when it is created; a different later region gets `409 REGION_MISMATCH` and nothing is stored; a region with no bank gets
  `422 REGION_UNSUPPORTED` and nothing is stored; `contentVersion` must equal that region's bank version (existing `409 CONTENT_VERSION_MISMATCH`); the gate,
  session gate and audit row use the intake's bank; the audit row records the region.
- **Files** (lines verified on `develop`): `server/app/db.py` (`intakes` Table, line 68); `server/migrations/versions/` (last is `0003_credentials.py`, so add `0004_*`);
  `server/app/store.py` (`create_intake` 89, `add_answer_event` 98, `add_context_event` 106, `gate_inputs` 149, `run_gate` 190, `history` 221);
  `server/app/api.py` (version check 46-48, `sync_answer` 167, `sync_context` 178); `server/app/gate.py` (`BANKS` 51, `bank_for` 183, `evaluate_region` 192);
  `server/app/session_gate.py` (`evaluate_session_gate(..., region)` 187, already takes a region); `docs/server-api.md`.
- **Acceptance:**
  - [ ] An old event with no `region` is still accepted and judged by the shoulder bank.
  - [ ] A knee intake is judged by the knee bank, with its own content version; both evaluators agree (parity script green).
  - [ ] Unknown region -> 422, region switch -> 409, nothing stored in either case.
  - [ ] Migration 0004 has an upgrade test and the models-equal-migration drift test passes.
  - [ ] No gate decision changes; `REGION_UNSUPPORTED` is the only new rule (already in `docs/gate-contract.md`).
- **Test:** `cd server && pytest -q` (including `tests/test_api.py`, `test_migrations.py`, `test_gate_region_failclosed.py`), `python scripts/check_gate_parity.py`, `ruff check .`.
- **Reviewer reads:** every place `CONTENT_VERSION` or the shoulder bank is still used, and the new error paths.

**Plan-mode prompt for your Claude Code:**

```text
Task S1: add the optional region to sync events and store it on the intake (migration 0004), exactly as agreed in
docs/format-proposal-region-and-universal-block.md section 2 and the answers in the #51 comments. Judge each intake under its own bank in
server/app/api.py, store.py, session_gate.py and the audit row. Investigate the lines named in docs/pending.md block S1 and give me a
plan with the migration, the error codes, and the tests.

RULES (never break): No src/gate evaluator or answer-model change without Zaid AND Saud both approving in the PR. A region is never enabled for release until its whole column is done and the doctor has reviewed it. Red-flag questions have no Skip; unknown is never "no"; an unregistered region fails closed in BOTH evaluators. Nothing is called validated, approved or clinician-approved. Every number needs a source or is marked "software policy / doctor to confirm". No Straight Leg Raise, back arch or bridge self-tests until the doctor decides; no self-performed movements for neck, chest, abdomen or head/jaw. One branch and one PR per task, reviewed by a DIFFERENT member who reads the content; green CI is not a review. Merge commit, keep branches. Everything stays "draft, awaiting clinician review". Read CLAUDE.md and docs/codebase-guide.md first. This is Plan mode: investigate, then propose a plan; edit nothing until I approve.
```

### S2. Ranking and conditions loader per region (the differential)

- **Status: DONE for the code** (PR #58, merged). One table per region is loaded and checked against its own region; a region with no table returns `differential: []`. **No table exists except the shoulder's**: the data is Z4. The tests use synthetic "TEST ONLY" tables.

- **Priority:** DEMO-CRITICAL, and the start of the **differential chain**. **Blocked by:** nothing for the code; Z4 supplies the data. **Unblocks:** T9, Z4 validation.
- **What and why.** The ranked differential is shoulder-only. `server/app/conditions.py` hard-codes `REGIONS = ("front","back","top")` (line 17), validates question
  ids against the shoulder `QUESTIONS` (line 12 import) and movement ids against the shoulder `MOVEMENTS` (line 13 import), and loads only
  `conditions_shoulder.json` (lines 101 and 105). `server/app/ranking.py` imports `CONDITIONS` and `REGIONS` (line 15), `_region()` (line 26) maps only
  those three sub-regions, `rank(answers, movements, region_id)` (line 119) scores `CONDITIONS` (line 137). `api.py:236-248` calls `rank` and `evidence_for`
  with the context `regionId`.
- **What already exists:** `server/app/narrowing.py` is per region (`SPECS` line 59, `spec_for` 67, `observed_movements(results, region)` 117);
  `server/app/pain_zones.py` has `ZONE_LISTS` and `REGION_MUSCLE_ZONES` for knee, ankle, lumbar (from `shared/muscle_pain_zones.json` `regions`).
- **What to build.** Load `conditions_<region>.json` per region; validate `q` ids against that region's bank (`gate.BANKS`) and `movement` ids against that
  region's narrowing (`narrowing.spec_for`); take the allowed `region` sub-region ids from that region's map (agree with T2) instead of the hard-coded tuple;
  give `rank` the intake's region; the doctor report returns `differential: []` (with gate result, facts and narrowing) when a region has no table.
- **Acceptance:**
  - [ ] The shoulder output is byte-identical to today (`server/tests/test_ranking.py` and `test_conditions.py` unchanged and green).
  - [ ] A region with a table ranks with its own questions and movements; a region without one returns `[]`, never the shoulder's conditions.
  - [ ] A danger condition with a defining feature present or **unknown** is still pinned first (unknown is never "no").
  - [ ] The LLM write-up (`writeup.py`) cannot reorder, add or remove; the patient report never shows the ranking.
- **Test:** `cd server && pytest -q tests/test_conditions.py tests/test_ranking.py tests/test_api.py`.
- **Reviewer reads:** `_region()` and the loader, and that nothing falls back to the shoulder table.

**Plan-mode prompt for your Claude Code:**

```text
Task S2: make server/app/conditions.py and ranking.py work per region (see docs/pending.md block S2). Keep the shoulder output
byte-identical. A region without a condition table must return an empty differential, never the shoulder's. Investigate where the
shoulder is hard-coded (conditions.py:17, 101, 105; ranking.py:15, 26, 119, 137; api.py:236-248) and propose a plan with the loader
design and the tests.

RULES (never break): No src/gate evaluator or answer-model change without Zaid AND Saud both approving in the PR. A region is never enabled for release until its whole column is done and the doctor has reviewed it. Red-flag questions have no Skip; unknown is never "no"; an unregistered region fails closed in BOTH evaluators. Nothing is called validated, approved or clinician-approved. Every number needs a source or is marked "software policy / doctor to confirm". No Straight Leg Raise, back arch or bridge self-tests until the doctor decides; no self-performed movements for neck, chest, abdomen or head/jaw. One branch and one PR per task, reviewed by a DIFFERENT member who reads the content; green CI is not a review. Merge commit, keep branches. Everything stays "draft, awaiting clinician review". Read CLAUDE.md and docs/codebase-guide.md first. This is Plan mode: investigate, then propose a plan; edit nothing until I approve.
```

### S3. Sample payloads, mock mode and the missing chat and thread features

- **Status: DONE** (PR #59 for the must-haves, PR #66 for the extras, both merged). PR #59: `SHIFA_LLM=mock`, `docs/api-examples.md` (22 examples with a freshness test), `aiLabel: "AI-generated, not a diagnosis"` on every patient chat reply, and a patient-text filter fix. **The extras (PR #66):** `GET /intakes/{id}/chat?since=&limit=` with `lastId` and `moreAvailable`; `doctorReplied`, `lastDoctorMessageId` and `lastDoctorMessageAt` for the patient (built only from approved doctor messages); `GET /doctor/threads?limit=&offset=` with `total`; `patientName` (display name, never the email) on the thread list and detail; bad values are `422 PAGING_MALFORMED`. Documented in `docs/server-api.md` and shown in `docs/api-examples.md`. 17 bank strings still use words the patient-text rules forbid (listed in `server/tests/test_chat_question_wording.py`): Zaid and the doctor decide each.

- **Priority:** sample payloads are DEMO-CRITICAL; the rest CAN SLIP. **Blocked by:** nothing. **Unblocks:** T8.
- **What and why.** The phone has no client for chat, threads, check-in or the matcher (`mobile/src/storage/apiClient.ts` covers sync, gate, report, doctor-report, audit
  and auth only) and the server has no mock mode (`server/app/llm.py` has none; without `GROQ_API_KEY` the callers fall back to code). Examples exist in `docs/server-api.md`
  (chat, check-in and matcher tables near lines 369 to 490, **unverified lines**).
- **What to build.** (1) One JSON example per endpoint in `docs/server-api.md`, taken from real test output. (2) A deterministic mock mode (no Groq) so the phone and demos work offline of the model.
  (3) CAN SLIP: a `since` cursor or pagination on `GET /intakes/{id}/chat` and `GET /doctor/threads`; a way for the patient to learn a doctor replied; a patient name on the thread list.
- **Files.** `server/app/chat_api.py`, `chat.py`, `threads.py`, `matcher_api.py`, `checkin.py`, `llm.py`, `docs/server-api.md`.
- **Acceptance:**
  - [ ] Every endpoint T8 uses has a documented request and response example that a test checks.
  - [ ] Mock replies still pass `text_filter.py`; patient responses never contain the differential, scores or drafts.
  - [ ] Patient-facing AI text carries "AI-generated, not a diagnosis" (no literal string found on the server today: **decide whether the server or the phone adds it**).
- **Test:** `cd server && pytest -q tests/test_chat.py tests/test_match_api.py tests/test_text_filter.py`.
- **Reviewer reads:** every patient-facing response shape.

**Plan-mode prompt for your Claude Code:**

```text
Task S3: give the phone what it needs to build the chat, thread and matcher screens: a documented example payload per endpoint
(from real test output), a deterministic mock mode, and, if time allows, a since cursor and a doctor-replied signal. Read
server/app/chat_api.py, threads.py, matcher_api.py, checkin.py, llm.py and docs/server-api.md, and propose a plan.

RULES (never break): No src/gate evaluator or answer-model change without Zaid AND Saud both approving in the PR. A region is never enabled for release until its whole column is done and the doctor has reviewed it. Red-flag questions have no Skip; unknown is never "no"; an unregistered region fails closed in BOTH evaluators. Nothing is called validated, approved or clinician-approved. Every number needs a source or is marked "software policy / doctor to confirm". No Straight Leg Raise, back arch or bridge self-tests until the doctor decides; no self-performed movements for neck, chest, abdomen or head/jaw. One branch and one PR per task, reviewed by a DIFFERENT member who reads the content; green CI is not a review. Merge commit, keep branches. Everything stays "draft, awaiting clinician review". Read CLAUDE.md and docs/codebase-guide.md first. This is Plan mode: investigate, then propose a plan; edit nothing until I approve.
```

### S4. Per-region phrase detector, matcher and chat

- **Status: DONE** (PR #62, merged). A phrase hit is no longer an answer (the strict rule of `shared/formats.md` v3): it is recorded in the append-only `detector_hits` table (migration 0006, no text), opens the fixed question, and until the patient answers after the hit the gate sees that question as not sure; a `SAFE` is held at `CLARIFY` by a server-side rule `H_<question>`. Chat, the write-in matcher and the check-in note no longer save a hit as an answer. The detector and the matcher read the intake's own bank and phrase list (`region` on a `shared/red_flag_phrases.json` entry; none today except the shoulder's, so no new region is on). **Chat and check-in stay shoulder-only** (the agent behind them is the shoulder's). **For Zaid:** the sentence in `shared/formats.md` that says the chat saves a hit as a yes is now out of date (frozen file, not edited by Saud). Related and merged: #60 (the matcher keeps no copy of the patient's write-in words, migration 0005). Open decision from #60: `chat_messages` holds the patient's words and has no deletion path (Zaid and the doctor).

- **Priority:** CAN SLIP, provided chat and the matcher stay OFF for every non-shoulder region until this is done. **Blocked by:** S1, Z8. **Unblocks:** chat for other regions.
- **What and why.** The detector and matcher read the shoulder question bank: `server/app/phrase_detector.py:22` and `:62` use `_QUESTIONS_BY_ID`, `matcher_api.py:21` and `:32` do the same, and
  `chat.py:25`, `:36` and `:102` use the shoulder `QUESTIONS`. #51 section 2 notes the lists are shoulder questions today. Also: the detector still saves danger answers itself
  (`chat.py` `_save_detected_answers`), which contradicts #29 section 4 once adopted (**unverified**; check the code).
- **Acceptance:**
  - [ ] Each endpoint reads the intake's own bank (from S1).
  - [ ] A phrase hit never creates an answer; it opens the matching fixed yes/no question or shows the fixed escalation message, and is written to the audit log.
  - [ ] For a region with no phrase list the endpoint is disabled and says so.
- **Test:** `cd server && pytest -q tests/test_chat.py tests/test_match_api.py`; add an injection test (typed text never reaches the gate, a prompt or a shell).

**Plan-mode prompt for your Claude Code:**

```text
Task S4: make the phrase detector, matcher and chat read the intake's own question bank, and keep them disabled for any region
without a phrase list. Read server/app/phrase_detector.py, matcher_api.py, chat.py and docs/format-change-proposal.md section 4, then propose a plan with tests.

RULES (never break): No src/gate evaluator or answer-model change without Zaid AND Saud both approving in the PR. A region is never enabled for release until its whole column is done and the doctor has reviewed it. Red-flag questions have no Skip; unknown is never "no"; an unregistered region fails closed in BOTH evaluators. Nothing is called validated, approved or clinician-approved. Every number needs a source or is marked "software policy / doctor to confirm". No Straight Leg Raise, back arch or bridge self-tests until the doctor decides; no self-performed movements for neck, chest, abdomen or head/jaw. One branch and one PR per task, reviewed by a DIFFERENT member who reads the content; green CI is not a review. Merge commit, keep branches. Everything stays "draft, awaiting clinician review". Read CLAUDE.md and docs/codebase-guide.md first. This is Plan mode: investigate, then propose a plan; edit nothing until I approve.
```

### S5. Per-region pain zones on the server (mostly done: verify)

- **Status: DONE (verified by tests).** `rank` and `narrow` receive the intake's region (a spy test in `server/tests/test_conditions_per_region.py` asserts every `rank` call carries it), and a region with no condition table returns `differential: []` rather than the shoulder's. No further work found.

- **Priority:** CAN SLIP. **Blocked by:** nothing. **Unblocks:** confidence in ranking from zones.
- **Status.** `server/app/pain_zones.py` already loads zone lists and muscle-to-zone maps for knee, ankle and lumbar from `shared/muscle_pain_zones.json` `regions`, and fails the
  server on a zone id used by two regions or a muscle that does not exist. The bonus is capped below `clusterMargin` (`narrowing.py`). **Verify** that `rank` and `narrow` use the
  region's list for an intake whose `region` is knee, ankle or lumbar once S1 lands, and add a test.
- **Acceptance:**
  - [ ] A knee intake's zones are accepted; a shoulder zone id sent for a knee intake is dropped.
  - [ ] The zone bonus never overturns a clear lead and never changes the gate (`test_gate_ignores_pain_zones.py` stays green).
- **Test:** `cd server && pytest -q tests/test_pain_zones.py tests/test_pain_regions.py tests/test_gate_ignores_pain_zones.py`.

**Plan-mode prompt for your Claude Code:**

```text
Task S5: verify that server pain zones and zone-based scoring work for knee, ankle and lumbar intakes once the region is stored on the intake (after S1).
Read server/app/pain_zones.py, shared/muscle_pain_zones.json and the tests named in docs/pending.md block S5, and propose a plan and the tests to add.

RULES (never break): No src/gate evaluator or answer-model change without Zaid AND Saud both approving in the PR. A region is never enabled for release until its whole column is done and the doctor has reviewed it. Red-flag questions have no Skip; unknown is never "no"; an unregistered region fails closed in BOTH evaluators. Nothing is called validated, approved or clinician-approved. Every number needs a source or is marked "software policy / doctor to confirm". No Straight Leg Raise, back arch or bridge self-tests until the doctor decides; no self-performed movements for neck, chest, abdomen or head/jaw. One branch and one PR per task, reviewed by a DIFFERENT member who reads the content; green CI is not a review. Merge commit, keep branches. Everything stays "draft, awaiting clinician review". Read CLAUDE.md and docs/codebase-guide.md first. This is Plan mode: investigate, then propose a plan; edit nothing until I approve.
```

### S6. The shared universal-questions block in both evaluators

- **Status: MERGED** (#93, 2026-11-29). Both evaluators merge the shared block. At 5dcc116, chest and abdomen include it; the other regions retain their own copies. Further migration is the open ZD-4b item in section 0.0000.

- **Priority:** CAN SLIP. **Blocked by:** Z1, and Z2 (the doctor sets the flags and levels). **Unblocks:** Z7.
- **What.** A bank may list `"includes": ["universal"]`; both loaders merge `shared/questions_universal.json` and `shared/gate_rules_universal.json` when the bank loads, so the
  evaluators cannot drift. Universal questions are asked once per intake; safety fields cannot be overridden; order of evaluation, outputs and care levels do not change.
- **Files.** `server/app/gate.py` (`load_bank` line 42), `mobile/src/gate/evaluate.ts` (`makeBank`), `scripts/check_gate_parity.py`, `server/tests/test_universal_questions.py`.
  Frozen core: Zaid AND Saud both approve.
- **Acceptance:**
  - [ ] Parity script green with the merge in both languages; a test breaks on purpose if one evaluator's merge differs.
  - [ ] An unregistered region still fails closed.
  - [ ] No existing bank output changes until it adopts the block.
- **Test:** `python scripts/check_gate_parity.py`, `cd server && pytest -q`, `cd mobile && npm test`.

**Plan-mode prompt for your Claude Code:**

```text
Task S6: implement the shared universal-questions block (includes: ["universal"]) in server/app/gate.py load_bank and mobile/src/gate/evaluate.ts makeBank,
with the parity script and a test that breaks if the two merges differ. Read docs/format-proposal-region-and-universal-block.md section 3 first. Frozen core: this needs Zaid's approval too.

RULES (never break): No src/gate evaluator or answer-model change without Zaid AND Saud both approving in the PR. A region is never enabled for release until its whole column is done and the doctor has reviewed it. Red-flag questions have no Skip; unknown is never "no"; an unregistered region fails closed in BOTH evaluators. Nothing is called validated, approved or clinician-approved. Every number needs a source or is marked "software policy / doctor to confirm". No Straight Leg Raise, back arch or bridge self-tests until the doctor decides; no self-performed movements for neck, chest, abdomen or head/jaw. One branch and one PR per task, reviewed by a DIFFERENT member who reads the content; green CI is not a review. Merge commit, keep branches. Everything stays "draft, awaiting clinician review". Read CLAUDE.md and docs/codebase-guide.md first. This is Plan mode: investigate, then propose a plan; edit nothing until I approve.
```

### S7. Housekeeping: #10, reviews, docs

- **Status: OPEN (people, not code).** PR #10 is merged (the `/docs` Bearer fix). Still to do: review Z1 and Z3 as a different member, and record who reviewed #21.

- **Priority:** CAN SLIP, except the reviews. **Blocked by:** nothing.
- [x] Merge PR #10 (Bearer security scheme for `/docs`).
- [ ] Review Z1 (formats v3) and Z3 content as a DIFFERENT member from the author.
- [ ] Record who reviewed the knee change from #21 (`numb_injury`, `colour_injury`, `E_numb_injury`, `E_colour_injury`); your #49 comment says you did not, and the NHS sprains page needs a clinician's check.
- [ ] Keep `docs/server-api.md` and `docs/gate-contract.md` in step with S1 to S3.

### S8. Gate wiring leftovers (`docs/review/region-wiring-change-request.md`)

- **Status: DONE.** Item B was the last open item and is merged (PR #69: a saved intake resumes only if its sub-region is in its own region's map, `isKnownSubRegion` in `gate/region.ts`, for all 13 regions). Items 1 to 9 and A were already done on `develop` (PRs #49, #52, #55: a bank per region in both evaluators, an unregistered region fails closed, the flow, adapter, storage cache and session gate take a region). Item C is settled: `SafetySession.start` refuses a new intake with no chosen, enabled region. **PR #64 (merged)** added the rest: per-question help text is the shoulder's only (`helpFor(region, id)`), the shoulder-only "unable" follow-up applies to the shoulder only, and `latestResumableIntake()` skips an intake of a region that is not enabled so it cannot hide an older shoulder intake.
- All 13 regions are enabled (2026-11-28, section 7a). The `enabled` flag stays so a region can be switched off, and unknown ids still fail closed.

### S9. Roles and invite-code registration (the server part of T7)

- **Status: DONE** (PR #78, merged). `readable_intake` is now an allow-list (patient own, doctor any, every other role `403 ROLE_NOT_ALLOWED` before the lookup); the `physiotherapist` role (no access to anything yet); `POST /auth/register` with an optional `inviteCode` (`DOCTOR_INVITE_CODE`, `PHYSIO_INVITE_CODE`, constant-time compare, one plain `403 INVITE_CODE_INVALID`, 5 wrong codes lock code sign-up for 15 minutes, the code is never logged or stored); `create-physio` on the command line; docs and examples. A test walks every route of the app and checks a physiotherapist is refused on all 17 that need a role. Open for later: what a physiotherapist may see or do (the doctor and Zaid), and whether one code should be limited to a number of accounts.
- **Priority:** DEMO-CRITICAL (T7 waits on it). **Blocked by:** nothing. **Unblocks:** T7 (PR 2 and 3), T8.
- **Why.** The server knows two roles (`store.ROLES = ("patient", "doctor")`, `store.py:43`). Taha's T7 gives patient, doctor and physiotherapist one login and a register screen. **Taha does not edit the server**, so this is a request to Saud. Agreed with Taha on 2026-11-25: patients sign up freely; a doctor or physiotherapist needs a secret invite code; the code (not the app) decides the role.
- **What to build.**
  1. **Access check first (a privacy hole if skipped).** `readable_intake` (`api.py:101`) only restricts `role == "patient"`, so any new role would read EVERY intake. Change it to an allow-list: patient (own intakes only) and doctor; any other role gets 403. Add tests per role for every route.
  2. **`physiotherapist` role.** Add it to `ROLES` and to `/auth/dev-login`. `users.role` is a 20-character string, so no migration. It has **no access to any intake** until the doctor and Zaid decide what a physiotherapist may do (task for later); the phone shows an "in development" screen.
  3. **Registration with a code.** Extend `POST /auth/register` with an optional `inviteCode`. No code: patient, as today. A code equal to `DOCTOR_INVITE_CODE` gives doctor; equal to `PHYSIO_INVITE_CODE` gives physiotherapist. **Two separate codes**, so a leaked physio code cannot create a doctor. The request never carries a role and the server never reads one. A wrong code is a plain `403 INVITE_CODE_INVALID` (same answer whatever the role), nothing is created, and the code is never written to a log or the audit log. Compare in constant time (`hmac.compare_digest`). Unset env var = that role cannot be registered by code. Rate-limit or lock like the password attempts.
  4. **Keep** `python -m app.accounts create-doctor` (and add `create-physio`) as the safe option.
  5. `docs/server-api.md`, `server/.env.example` (the two variable names, no values) and `docs/api-examples.md` (run `scripts/build_api_examples.py`).
- **Acceptance:**
  - [ ] A physiotherapist token gets 403 on every intake route (report, doctor-report, audit, chat, threads, gate) and on every doctor route.
  - [ ] Register with the doctor code gives a doctor; with the physio code a physiotherapist; with a wrong code 403 and no account; with no code a patient. A request with `role` in the body is ignored.
  - [ ] No code or secret appears in any response, log or example file.
  - [ ] `cd server && pytest -q`, `ruff check .`, `python scripts/check_gate_parity.py`. No gate decision changes.
- **Reviewer reads:** `readable_intake` and every route guard, and the register path.

### 3C. The doctor

The doctor's work is section 6 below (a checklist answered in one session). Zaid books and runs it (task Z2); Saud sits in for D2, D3, D4 and D8 because they change gate rules.

## 4. Taha's tasks (for reference: what waits on Zaid and Saud)

| ID | Task | Waits on | Priority |
|---|---|---|---|
| T1 | **DONE.** The registry enables all 13 regions at 5dcc116; draft regions retain the draft label. Fail-closed checks remain at entry points (deep link, resumed intake, dev seed, `SafeGuard`, `runNarrowing`, `runGate`) and the chat composer | nothing in region enablement | DEMO-CRITICAL |
| T2 | **DONE** (PR #63, merged). Maps and geometry for all 13 regions and both bodies in `mobile/src/regions/data/` (built by `mobile/scripts/build-region-maps.mjs`), generic `SubRegionId` (a string), `subRegionFromPoint(point, sex, scope)`, `labels.ts`, `presetForBody(..., region)`, midline regions without a side. Zone ids of knee, ankle and lumbar are the sub-region ids. Shoulder output unchanged (pinned by test). See `docs/region-maps-report.md` and `docs/review/region-subregion-ids-for-zaid.md`. Open: boxes, radii and camera offsets are draft (software policy / to confirm) and need a real-phone check | T1 | DEMO-CRITICAL (knee, ankle, lumbar); others CAN SLIP |
| T3 | **DONE in Taha's PR from `feature/taha-t3-region-wiring`** (section 7a). All 13 regions: own safety wording, narrowing questions, muscles, 3D highlight, result, upload and doctor report; guided movements only for shoulder, knee, ankle and lower back | review by Zaid and Saud, phone check | DEMO-CRITICAL |
| T4 | **DONE** (PR #65, merged: static guided movements for knee, ankle and lower back, reduce motion in the 3D loop). Original: movement engine phase 1 (static guided screen with the fixed safety note) for knee, ankle, lumbar; migrate the six shoulder movements byte-identically; add the missing reduce-motion check to the 3D loop. use `regionCameraPreset` for the views | T2 (done), Z3 (done) | DEMO-CRITICAL |
| T5 | **DONE in the same PR.** "Where did you feel it?" for shoulder, knee, ankle and lumbar; saved on the movement result as `painZones` / `painZonesState` (formats v3) and uploaded. The gate never reads it | review by Zaid and Saud, phone check | DEMO-CRITICAL |
| T6 | **DONE.** Every non-shoulder intake event carries `region`; `SYNCABLE_REGIONS` covers all 13 and is pinned to phone/server banks. Region mismatch and unsupported errors are handled. The old parenthetical that the registry enables only shoulder is superseded: all 13 are enabled at 5dcc116 | Z1, S1 | DEMO-CRITICAL |
| T7 | **DONE** (#76, #81, #82 merged; S9 #78 merged). One login for patient, doctor and physiotherapist on the real `/auth/*`, the SERVER decides the role, token in memory only, patients sign up freely, staff need an invite code, physiotherapist dashboard is "in development". Not checked on a phone against invite codes | nothing | DEMO-CRITICAL |
| T8 | **DONE** (#83, #84, #85 merged). Patient AI chat after SAFE, patient thread view, matcher client, doctor thread list and detail (draft, edit, approve). Region-aware chat banks and matcher/check-in readiness cover all 13 regions at 5dcc116; English only is enabled for doctor messaging. The red-flag typing safety-floor status conflict is tracked under T17 / section 0.0000. | SA-11; safe/unclear handoff under PT-1 / SD-3; SD-4 and SD-11 | chat and escalation DEMO-CRITICAL; rest CAN SLIP |
| T9 | **DONE** (#86 merged). Doctor report screen for any region: the server's shape validated strictly, ranked differential in the server's order, danger conditions marked, AI write-up labelled, evidence with its credit line, a plain note when a region has no condition table or the gate is not SAFE. Doctor only | Z4 (done, provisional), S2 (done) | DEMO-CRITICAL |
| T10 | **PARTLY.** New strings are listed in `nativeReview.ts`; no native speaker has reviewed any. The device record is D1 to D46, all Pending | a phone and a native speaker | CAN SLIP |
| T11 | **DONE** (`docs/review/region-wiring-change-request.md`, amended with A, B and C on 2026-11-24). Original: change request to Saud for the shoulder strings in `gate/` (`SafetyQuestionnaire.tsx:136,143`, `safetySession.ts:24,85`, `questionHelp.ts:14`; from the investigation, **lines unverified on current `develop`**) | nothing | CAN SLIP |
| later | Movement engine phase 2: leg rig and animation | a real-phone frame-rate test (**unknown**; only emulator numbers exist) | CAN SLIP |

### Upload and server screens (Taha, #89, merged)

- A patient needs no server address, token or sync button. The old "Saved assessment and sync" form is off the patient screens.
- The upload at the end of the flow keeps the patient on their result. A stricter server result takes over the screens that need
  SAFE; a server result never makes the phone's result less strict. A failed upload is retried while the app is open.
- Server address, token, "Sync status" and "Server report" are behind a developer long press.
- **Open:** a check by hand on a phone, and review by Zaid AND Saud (merged without a recorded review). **Known limits:** the retry list is in memory; a server
  "see a doctor soon" level is not applied over the phone's result.

### S10. Chat, check-in and matcher region coverage (historical task; status updated 2026-12-04)

**DONE for all 13 at `develop` 5dcc116.** `server/app/chat_questions.py` provides region-specific follow-up banks, and `server/app/phrase_detector.py` has all 13 regions in `READY_REGIONS`; all-region tests exercise chat, check-in, matcher and escalation. This supersedes the shoulder-only status below and earlier in this file. `READY_LANGUAGES` gates detector-backed typed messaging in mobile and server; English is enabled. The typed-description map is a separate artifact and has no runtime loader; see SA-8. Exact phrase matching remains in place; meaning-based screening is SA-11 and is not built.

### T7 plan (Taha), agreed 2026-11-25

- **Decisions.** (1) The physiotherapist dashboard stays an "in development" screen; real physio features come later. (2) Patients sign up freely; doctor and physiotherapist register with an invite code, one code per role, and the server decides the role (S9). The app never sends a role. Creating staff by command stays possible. (3) The token stays in memory (a restart signs out; no new dependency). (4) One login screen: the server's `/auth/me` role decides the dashboard.
- **PR 1: S9** (Saud). Taha's PRs 2 to 4 can start on the phone side meanwhile, but the physio and invite-code paths cannot be tested against a real server until S9 is merged.
- **PR 2: auth core (no screens). Merged, PR #76.** `ApiClient.register(baseUrl, email, password, displayName?, inviteCode?)`, `login`, `logout` (same address and timeout rules as `devLogin`; never send a role); `ApiIdentity.role` becomes `'patient' | 'doctor' | 'physiotherapist'`; `useServer` actions that always confirm the role with `/auth/me`, and logout also calls `POST /auth/logout`; plain-words messages for `BAD_CREDENTIALS`, `ACCOUNT_LOCKED` (429), `EMAIL_TAKEN`, `INVITE_CODE_INVALID`; a `useRoleApi(role)` guard (generalises `useDoctorApi`); the fake `useSettings.signedIn` flag is replaced by the server connection (`app/index.tsx`, `profile.tsx` and the two tests that set it); keep one clearly labelled demo shortcut (`signInDemo`). Tests: each role, wrong password, locked account, duplicate email, bad address, stale attempt dropped, invite code never stored or logged.
- **PR 3: screens and routing. Merged, PR #81.** Login and register screens and role routing; a labelled "Continue offline (demo)" button sets only the local signed-in flag. Known gap: auth error text is English in every language (table in `authApi.ts`).
- **PR 4: dashboard shells. Merged, PR #82.** `RoleGate`, the `/doctor` shell (links to the existing doctor tools and to `/doctor/threads`) and the `/physio` "in development" screen.
- **Not in T7:** token persistence, email verification, password reset, doctor-to-patient assignment.

### T8b. Write-in matcher wired into the live chat (review request for Zaid and Saud)

Draft, awaiting clinician review. Demo only, not for real patients.

**Status.** Merged (#85) on 2026-11-26, on local checks while CI was blocked. **No review by Zaid or Saud is recorded; the boxes below are still open.**

**What it does.** Until now the typed-text box in the live chat only added a bubble and saved "Not sure". Now, where the box is allowed (dev flags only), the words go to `POST /answers/match` and the app shows "Did you mean this?" with the server's proposed option, plus Change and None of these. The proposal is not an answer. Only the patient's tap on the proposed option calls `POST /answers/match/{id}/confirm`, and only after that call succeeds is the normal chip answer saved (the same save as tapping the chip). Everything else (None of these, no match, server error, offline, not signed in as a patient, the intake not on the server yet, a question that takes several answers) saves "Not sure" (state unknown, value null: never No, never 0) and tells the patient in plain words to use the buttons. Change saves nothing: the question stays open for the patient's own tap. If the server lists `opened_question_ids` (a danger phrase opened a fixed question), the app asks that fixed question next as a normal question (the existing `/report/danger?review=` screen); it is never marked answered. A danger hit shows only the fixed escalation prompt (Please see a doctor now, Connect to a doctor, Rescue 1122) and answers nothing. The typed words stay on the phone: they go only to `/answers/match`, are never logged, and are not stored in the answer.

**Files touched.**
- New: `mobile/src/chat/live/writeInFlow.ts` (the flow and its small store), `mobile/src/chat/live/WriteInRow.tsx` (the chat row).
- Changed: `mobile/src/chat/live/writeInMatch.ts` (also returns `openedQuestionIds`), `mobile/src/ui/SceneHost.tsx` (draws the rows, drops a proposal when another question is on screen), `mobile/src/app/report/basics.tsx`, `mobile/src/app/report/movement.tsx` (only the yes/no question is matched; the "what did you feel", "where" and pointing steps take several answers, so their words are never sent), `mobile/src/i18n/en.ts`, `ur.ts`, `roman.ts` (`care.match*` keys, added only).
- **Gate folder: `mobile/src/gate/SafetyQuestionnaire.tsx`, the `onFreeText` handler only.** No change to `evaluate.ts`, the session, the answer model, `shared/` or `server/`.
- Tests: `writeInFlow`, `writeInHandlers`, `writeInSafety`, `writeInRow`, `writeInFlagsOff` (all new).

**Hard rules it keeps.** The gate decides after each saved answer exactly as before. A match is never an answer until the patient confirms. A red-flag question is never auto-answered and never skippable (no Skip button); Not sure stays. Unknown is never "no". Nothing is sent unless the existing guards pass (`composerAllowed`, `FREE_TEXT_COMPOSER`, `FREE_TEXT_ON_RED_FLAG`, an enabled region). With the flags off the behaviour is unchanged and no network call is made (a test pins it). No flag value changed.

**Dev flag only.** All of it. In a release build the box is not shown and none of this code runs. Free text on red-flag questions needs `FREE_TEXT_ON_RED_FLAG` on top (see D10).

**Known limit.** The matcher needs an intake the server already has. The phone uploads the intake at the end of the safety flow, so while the questions are being asked the intake is usually not on the server yet, and the write-in falls back to "Not sure" with a plain message. It works for an intake already uploaded in this run. Deciding whether to upload earlier is a question for Saud and Taha.

- [ ] Zaid reviews: the wording of the bubble and the new Urdu and Roman Urdu strings (`care.matchOffline`, `matchFailed`, `matchDeclined`, `matchChanged`, `matchNotForThis`, `matchWorking`; written by Taha, not native-reviewed), the red-flag behaviour.
- [ ] Saud reviews: the gate-folder edit (`SafetyQuestionnaire.tsx`, handler only), the intake-must-exist-on-server behaviour, the `opened_question_ids` handling.
- [ ] Both: confirm that no answer is recorded before the confirm, and that there is no release-build change.

Note for Zaid and Saud: Taha does not edit `src/gate`, `shared/` or the server. Anything Taha needs there is a request to you.

## 5. Dependency order and critical path

```text
FORMAT AND SERVER REGION CHAIN        Z1 (formats v3) --> S1 (region on intake, migration 0004) --> T6 (phone sends region)
                                                                                         \--> T3 (wire each region end to end)
DIFFERENTIAL CHAIN (longest)          Z2 (doctor) + Z4 (condition tables) ---+
                                      S2 (ranking and loader per region) ----+--> T9 (doctor report shows differential)
PHONE CHAIN                           T1, T2, T4, T6 (done) --> T3 (next) ; Z3b (done) --> T5 (shoulder pointing in #89) ; S9, T7, T8, T9 (done) --> S10 (chat per region) ; T3 --> T10
LATER                                 Z2 --> S6 --> Z7 (universal block)  |  S1 + Z8 --> S4 (chat and matcher per region)
```

- **Critical path:** condition tables now exist for all regions (provisional). What is longest now: T3 (wire each region), then the doctor session (Z2) and the sign-offs before any region is enabled for release.
- **Z4 order:** **FIRST knee, ankle, lumbar** (they have movements and zones). The other nine regions later.
- **Parallel from day one:** Z1, Z2, Z3 (text fields), S2 code, S3 samples, T1, T7.
- **Do not wait:** S2 is merged, so Z4 tables can be validated as soon as they are written.
- **Free for Saud right now:** S10, the review of #89 and of the gate-folder edit in #85, S7. S6 waits for the doctor (Z2) and Zaid. **Free for Taha right now:** T3, the rest of T5, the phone check of #89. **Free for Zaid right now:** the doctor session (Z2), the review of #89 and #85, and S7.

## 6. Doctor decisions package (one session)

Zaid runs this with the doctor (task Z2). Record the doctor's answer next to each item. **Write the doctor's name and date only for items the
doctor actually answered.** Anything unanswered stays "doctor to confirm". Sources: the audit and #47.

**D1. Missing region dangers.** For each: add a question? wording? care level? source?
- **Provisional draft done** (Zaid, PR #75, merged; the doctor has not seen it): 11 new hard-stop questions for neck, chest, abdomen, wrist, head, calf and forearm (`scripts/add_provisional_flags.py`, rows 6 and 7 of `docs/provisional-until-doctor.md`). Not done: the shoulder-tip mimic question (live region; needs Taha). The boxes below stay unticked until the doctor answers.
- [ ] Neck: myelopathy (missing); dissection warning signs (partial: only confusion and slurred speech).
- [ ] Chest: pneumothorax (missing); a trauma question (missing); pulmonary embolism leg signs (partial).
- [ ] Abdomen: aortic aneurysm (partial: only a generic sudden-severe question).
- [ ] Wrist and hand: scaphoid (missing); tendon-sheath infection (missing).
- [ ] Head and jaw: jaw pain on exertion (missing).
- [ ] Calf and forearm: compartment syndrome (partial).
- [ ] Shoulder: a shoulder-tip pain mimic question (the shoulder bank has none).

**D2. Pain-score cutoffs.** The numbers 8 to 10 (2 points) and 6 or 7 (1 point) have no source (NHS says "severe").
- **Provisional answer** (Zaid, PR #77, merged; the doctor has not seen it): the numbers and the hip rule stay, now marked "software policy, no cited source" (row 12 of `docs/provisional-until-doctor.md`).
- [ ] What replaces them (for example inability to bear weight, deformity), or do they stay as "software policy"?
- [ ] Hip rule `E_severe_after_injury` (pain 8 or more after injury gives EMERGENCY): keep, or drop to URGENT?

**D3. Neck `cannot_turn`.** It asks the patient to turn the head after an injury; the source rule uses rotation only for low-risk patients.
- **Provisional answer** (Zaid, PR #77, merged; the doctor has not seen it): option (b): the question now asks what the patient already noticed and says not to try it (row 10 of `docs/provisional-until-doctor.md`).
- [ ] (a) remove the question and rule, (b) replace it with a question that needs no movement, or (c) keep only with the doctor's sign-off.

**D4. Universal flags and their levels.** Night or rest pain (missing everywhere except lumbar); weight loss and cancer history (missing in knee, ankle, neck, hip, chest, abdomen, head);
- **Provisional draft done** (Zaid, PR #75, merged; the doctor has not seen it): night pain, weight loss, cancer history and rapid worsening added where the audit found them missing, plus trauma, new nerve signs, cold limb and neck shape (rows 8 and 9 of `docs/provisional-until-doctor.md`). Not done: the shoulder, and the flags left out on purpose (listed in that row). The boxes below stay unticked until the doctor answers.
rapid progression (missing in knee, neck, elbow, wrist, forearm); trauma (missing in chest, abdomen); new neurological deficit (chest, abdomen); swelling or deformity (neck, chest, head); neurovascular signs (chest, abdomen, head).
- [ ] For each flag: which regions does it apply to, and at what care level?

**D5. Level mapping (#47 section 4).**
- **Provisional answer** (Zaid, PR #77, merged; the doctor has not seen it): the three calf "A&E straight away" items are now EMERGENCY; "4 steps" and the 2-point items stay (rows 11 and 13 of `docs/provisional-until-doctor.md`).
- [ ] Calf leaflet items that say "A&E straight away" are URGENT today; should any be EMERGENCY?
- [ ] Items that say "GP or 111 urgently" (cancer, HIV, TB, inflammatory arthritis, feeling unwell, worsening leg weakness) get 2 points (SOON); should any be URGENT?
- [ ] The "4 steps" in the knee and ankle weight-bearing questions needs a source, or the wording becomes "take steps".

**D6. Self-performed movements.**
- **Provisional answer** (Zaid, PR #77, merged; the doctor has not seen it): no change. No straight leg raise as a self-test; back arch, bridge and side-lying leg lift stay out of the patient flow; the `safe_seated` and `safe_with_support` proposals stay, and a SAFE gate result comes first (row 15 of `docs/provisional-until-doctor.md`).
- [ ] Is any self-performed straight leg raise acceptable? (Today: no, it is an examiner's test and the app does not offer it.)
- [ ] Lumbar standing back arch and bridge, and side-lying leg lift (lumbar and hip): acceptable as self-tests, with what note?
- [ ] Confirm the `safe_seated` / `safe_with_support` proposals for knee and ankle, and that a SAFE gate result is enough before the weight-bearing ones.

**D7. The weakness question.** After a movement: Normal, Pain, Weak, Could not do it, Not sure, with Pain, Weak and Could not do it selectable together; "Not sure" is unknown for all three.
- **Provisional answer** (Zaid, PR #77, merged; the doctor has not seen it): approved as proposed (row 16 of `docs/provisional-until-doctor.md`).
- [ ] Approve or change.

**D8. Numbness or tingling during a movement.** Proposal: record as a structured neurological fact and let the gate's existing care levels decide, not an automatic emergency. It needs a new gate input and rule (a separate round).
- **Provisional answer** (Zaid, PR #77, merged; the doctor has not seen it): no new gate input for now; the fixed safety note already tells the patient to stop. A new input would be a frozen-core change better made after the doctor decides (row 16).
- [ ] Yes or no, and at what care level?

**D9. Chest, abdomen and head/jaw: non-musculoskeletal causes the differential must list** (proposed from the audit; the doctor adds or removes).
- **Provisional answer** (Zaid, PRs #73 and #77, merged; the doctor has not seen it): every cause on this list is now in a condition table as a danger condition with a defining question: chest (heart attack, angina, blood clot in the lung, aortic tear, collapsed lung), abdomen (appendicitis, blocked bowel, gut bleeding, serious abdominal emergency, pregnancy emergency, aortic aneurysm, trapped hernia), neck (torn neck blood vessel or stroke), head and jaw (stroke, meningitis, head injury, inflamed head arteries, heart-related jaw pain). The shoulder already had `cardiac_referral`. One lower-priority condition per table was dropped to stay within 8 (row 14).
- [ ] Chest: heart attack (cardiac), aortic dissection, pulmonary embolism, pneumothorax.
- [ ] Abdomen: acute abdomen, strangulated hernia, aortic aneurysm.
- [ ] Head and jaw: giant cell arteritis, jaw pain from the heart on exertion.
- [ ] Neck: dissection.
- [ ] Shoulder: heart referral (already in the shoulder table as `cardiac_referral`).
- [ ] Which of these are "danger" conditions with a defining feature?

**D10. Other items.**
- **Provisional answer** (Zaid, PR #77, merged; the doctor has not seen it): no change to any item; free text on red-flag questions stays off (row 17).
- [ ] Zone lists (knee, ankle, lumbar) and the muscle-to-zone mappings in `shared/muscle_pain_zones.json`; wording "It spreads or travels" and "Somewhere else".
- [ ] The fixed safety-note wording ("Move only as far as comfortable. Stop if pain is sharp or severe, or if you feel numbness or tingling.").
- [ ] Switching region in the app starts a NEW intake and re-asks the universal questions (agreed by Zaid, Saud, Taha in #51): acceptable?
- [ ] Free text on red-flag questions: may it ever go live? (Today it is behind a dev flag.)
- [ ] The Urdu and Roman Urdu colloquial phrase meanings (with a native speaker).
- [ ] The knee questions added in #21 (`numb_injury`, `colour_injury`) and their NHS sprains source.
- [ ] Points, SOON at 2, URGENT at 4, and the 36,500 day duration cap: confirm as "software policy".
- [ ] The calf source: add the Plymouth leaflet? (It holds one URL per source field today.)
- [ ] Review the condition tables (Z4) and the structure-type banks (Z5) for knee, ankle, lumbar first.

**D11. Unfinished assessment with a red flag (Taha policy choice, 2026-12-04).** A patient gives or types a warning sign, then closes
the app before finishing.
- Decision: create an in-app doctor thread immediately; assigned cases appear to the assigned doctor, and unassigned cases appear in the shared doctor list without a separate notification.
- Decision: expire unfinished records 30 days after start. Clinician review remains open; this is not clinician approval.

## 7a. Remaining work (2026-11-28): HISTORY, replaced by section 0

Draft, awaiting clinician review. Demo only, not for real patients.

**Done.** #87 to #90 are merged. Taha's PR from `feature/taha-t3-region-wiring` wires all 13 regions on the phone (T3), saves the pain
location (T5), makes Connect to a doctor a real screen, fixes My Care for an assessment with no conversation (`status: null`), sends the
demo doctor to the dashboard, adds `top_shoulder` to the shoulder zone list, and highlights muscles that are listed in a neighbouring
region's map. It also fixes a bug that enabling a region would have exposed: the safety chat, the history and the red-flag "Review"
buttons could take wording or answer choices from the shoulder bank, because question ids repeat between banks. Checked by the typecheck,
lint and automated tests, including all 13 low-risk flows on the phone code with their uploads replayed into the real server.
**Not checked on a phone.**

### Zaid

| # | Task | Why / what is blocked | Files to start from |
|---|---|---|---|
| Z-A | **ZAID'S REVIEW RECORDED** on #92 (2026-11-29, after merge; the safety-check changes and three related files only, not the whole PR, not on a phone). **Saud's review is still needed.** **Review Taha's PR.** Gate-folder edits need Zaid AND Saud: `gate/SafetyStopNotice.tsx`, `gate/SafetyQuestionnaire.tsx` (wording from the region's own bank; no evaluator or rule change). Also: all regions enabled, `ASSISTANT_ENABLED` true, one new shoulder zone, the demo rule added to `CLAUDE.md` | merge of the PR | the PR description |
| Z-B | **DONE, #95 merged (2026-11-29).** Everyday wordings added to the live shoulder list (English forms such as "my arm will not move" and "i cannot feel my arm", plus some Roman Urdu and Urdu, machine-written and not native-reviewed). Before this change "my arm has gone numb" was already caught; "my arm will not move" was not. 24 made-up probe sentences: 0 caught before, 24 after, and none of 14 ordinary sentences opened a question. The phrases were added knowing the probes, so this is NOT a real-world catch rate. **Still open (with Saud):** matching is word for word, so other wordings are still missed; decide whether the method changes | typed-danger detection | `shared/red_flag_phrases.json`, `scripts/extend_phrase_lists.py`, `server/tests/test_shoulder_phrases.py` |
| Z-C | **Phrase lists, knee, ankle and lumbar:** correct Saud's drafts in #91, add real patient-style wordings, get Urdu and Roman Urdu checked by a native speaker | AI chat, check-in, typed-answer matcher and "Send my answers to the doctor" for these regions | #91 |
| Z-D | **Phrase lists for the other nine regions**, including the chest-pain questions of the chest and abdomen banks | the same, for nine regions | `shared/questions_<region>.json` |
| Z-E | Pain zone lists: ankle has no `ankle.spreads`, and the shoulder has no "spreads" or "elsewhere" id, so those picks are saved as unknown. Decide the ids with Saud (a server test requires shoulder ids without a dot) | location detail in the doctor report | `shared/pain_zones_{ankle,shoulder}.json`, `server/tests/test_pain_regions.py` |
| Z-F | Short structure-type banks (abdomen 2 questions, neck and chest 3): at least 2 answers are needed, so one "Not sure" in the abdomen always gives "unclear". Add questions or accept it | result quality for those regions | `scripts/build_region_banks.py` |
| Z-G | T8b review boxes (with Saud), S7 reviews and the #21 record, native review of the Urdu and Roman Urdu strings | housekeeping | section 4, T8b; `mobile/src/i18n/nativeReview.ts` |
| Z-H | Z2 doctor session when the doctor is available; then Z7 (after S6). Not required for the demo to show features | review labels | `docs/doctor-session.md` |

### Saud

| # | Task | Why / what is blocked | Files to start from |
|---|---|---|---|
| S-A | **Review Taha's PR** (with Zaid): the two gate-folder files, `storage/syncContext.ts` (app answers filtered by the region's own bank) and `flow/dangerQuestions.ts` | merge of the PR | the PR description |
| S-B | **Built:** red-flag uploads escalate into doctor cases for all 13 regions (SA-3 / #102). Unfinished-record handling remains open under D11 | historical gap closed; unfinished red-flag policy | `server/app/api.py`, `server/app/case_send.py` |
| S-C | **Built:** `GET /intakes` exists (merged in #102) | phone checks are deferred | `server/app/api.py`; phone cases/My Care |
| S-D | **Built:** all 13 regions are in `READY_REGIONS`; see SA-6 and S10 | meaning-based screening (SA-11) and native-language testing remain separate | `server/app/phrase_detector.py` |
| S-E | **Built:** question-based doctor muscle narrowing for nine no-movement regions (SA-4); movement regions use movement data. Server omits the phone tapped-spot starting value | known difference only | `server/app/question_muscles.py`, `server/app/api.py` |
| S-F | **Built:** early upload/in-progress lifecycle is present (SA-7 / TA-6). Abandoned-record policy remains D11 | D11 only | `server/app/progress.py`, `mobile/src/server/earlyUpload.ts` |
| S-G | Shared universal evaluator block is built; only chest and abdomen include it. Further migrations are ZD-4b / Z7 work | expansion if retained in scope | gate evaluators, `shared/questions_universal.json` |

### Taha

| Task | Waits on |
|---|---|
| Phone check: device record D1 to D46 (all Pending). 3D region boxes and camera framing have never been checked on a phone | a phone |
| 45 structures that narrowing files name are in no region map (hand muscles, face muscles, diaphragm, subclavius, parts of the neck, elbow and forearm): check whether the 3D model has their meshes, and add them to the maps if so | model check |
| Phone side of S-B, S-C and S-F | Saud |
| Animated leg movements (phase 2) | a phone frame-rate test; can slip |

### Whole team

- GitHub billing: CI jobs do not start, so every check so far is a local run, not a CI pass.
- Reviews are not recorded for several merged PRs.
- Fill in `DEMO_FREEZE` and `CONTENT_DUE` at the top of this file.
- Doctor answers D1 to D10 (section 6) are open. They do not block showing features in the demo.

## 7b. Early upload: proposal and audit history (2026-11-29; implementation status updated at 5dcc116)

Draft, awaiting clinician review. Demo only, not for real patients.

**Historical proposal and code audit only.** The early-upload/in-progress lifecycle is implemented at 5dcc116 (SA-7 / TA-6); see
section 0.0000. The detailed proposal below records the design path and is not a current “not built” status. The unresolved item is
D11: notification and expiry policy for abandoned/unfinished records. “Assessment” below means an intake.

### Proposed design

1. **Create the server record at the start**, when the patient has confirmed the region, so it exists when the first typed answer arrives.
2. **Explicit status**, `IN_PROGRESS` then `COMPLETE`, stored and sent **beside** the gate output (the gate output format does not change).
   No final verdict is shown or stored until `COMPLETE`, except a red flag. (The audit log still records every gate run, as today.)
   A partial set never produces SAFE. A missing question is unknown, never false.
3. **A partial record may only escalate, never clear.** A red flag is returned at once, as the existing verdict `RED_FLAG`. (The proposal
   as first written said `ACUTE_RED_FLAG`; there is no such verdict, and a new one would be a format change.) SAFE needs the phone's
   finalize call **and** the unchanged gate returning SAFE. An explicit "Not sure" does not by itself allow SAFE: on a hard-stop question
   the gate still returns CLARIFY.
4. **Incremental, idempotent uploads.** Each answer is sent as it is saved, with question id, order and idempotency key. The finalize
   call carries an answer count or hash, so the server can check it has everything.
5. **Every typed text is checked for danger phrases, whatever the upload timing**, for example by a route that needs no intake. If the
   check fails, use a check on the phone or switch to buttons only. Text is never silently dropped.
6. **Fail closed on connectivity.** If the record cannot be created or the matcher cannot be reached, typed matching is off with a clear
   message and the buttons work. No server SAFE is shown. The phone's own gate keeps working offline, including the emergency guidance.
7. **Abandoned records** expire with no verdict and are never read as safe by the doctor thread, the follow-up check-in or a dashboard.
   Telling a doctor about an unfinished record with a red flag is a doctor decision (D11).

### What the code does today

Read in the code on `develop` at `902289f`. No server or phone test suite was run for this.

| Point | Already there | Missing, or in the way |
|---|---|---|
| 1 | The first synced event creates the intake with its region (`server/app/api.py` `sync`) | The phone uploads only at the end (`mobile/src/server/autoUpload.tsx`). An empty context event might serve as the create call (**not tried**). **Trap:** `/answers/match` and the chat route create a missing intake as a **shoulder** one (`matcher_api.py:59-60`, `chat_api.py:59-60`), so another region's later sync would get `409 REGION_MISMATCH`. The match confirm also stamps the shoulder `CONTENT_VERSION` (`matcher_api.py:126`) |
| 2 | Nothing found | No status column or field. Likely a new migration (0007). Decide how existing intakes are marked |
| 3 | The gate gives CLARIFY for a missing required answer or an unknown hard stop, and RED_FLAG at once for a hard stop (`server/app/gate.py` `evaluate`) | No finalize call. The server can say SAFE once the required answers are there, even if the phone still holds a later change |
| 4 | Idempotency key with a request hash; the phone sends one intake's events in order and stops at a failure (`intakeStore.ts` `syncOrdered`); a gate run and audit row on each synced event | The server orders by arrival and checks no sequence number of its own. No count or hash |
| 5 | When the matcher is reached, it records phrase hits, and a hit opens the fixed question (it never answers it) | **There is no phrase check on the phone** (a search of `mobile/src` found none, although the comment in `phrase_detector.py` mentions a TypeScript one). With no server intake the typed text is not sent or checked: the answer is saved as "Not sure". Only the shoulder is switched on. "I cant feel my legs" matched nothing on the live shoulder list (tried on `develop`) |
| 5 (rule) | `CLAUDE.md`: typed words go only to `/answers/match` or the chat route | A new route for typed words needs the team to change that rule. It must not log or store the words. Decide how a hit with no intake is audited. With early upload, the existing matcher route may be enough while online |
| 6 | The phone's gate works offline; a server result never makes it less strict | **Must fix before any mid-flow upload:** `uploadAssessment.ts` treats an empty queue as "complete", so a server CLARIFY on a half-answered assessment would take over the patient's screens (`serverStop.ts`). "Queue empty" and "assessment finished" must be separate. A mid-flow upload must also not list the assessment as a finished case |
| 7 | A record with required answers missing is judged CLARIFY or RED_FLAG | No expiry found for intakes. A red flag from sync creates no doctor thread (S-B) |

**Also decide:** early upload sends the answers of assessments the patient never finishes. Say whether the patient is told.

### Order of work

1. **Agree** (all three): points 1 to 7, the finalize request, how old intakes are marked, and whether point 5 needs a new route, a phone check, or both.
2. **Server** (Saud): status and finalize, no silent shoulder intake from chat or match, reads that never treat `IN_PROGRESS` as safe, tests, `docs/server-api.md`.
3. **Phone** (Taha), after step 2: split "queue empty" from "finished", then upload from the start, then finalize.
   - 2026-11-29: the first part of step 3 (split "queue empty" from "finished", TA-6a) is built **before** step 2, as TA-6(a)
     allows. It needs no server change. The rest of step 3 still waits for step 2. **Saud has not been told yet.**
4. **Check** (all three): a partial upload never gives SAFE; offline, closed-app and retry cases; a red flag partway. Only then discuss typed answers in normal builds. Free text on red-flag questions stays off until the doctor decides (D10).

### What each person does now

Replaced by **section 0** (DEC-3, SA-7, TA-6 for this design; the rest of each person's work is there too).

## 7. Weekly checklist and cut line (HISTORY: open items and the cut line are now in section 0)

Tick in the PR that does the work. Dates are placeholders (DEMO_FREEZE, CONTENT_DUE).

**Week 1**
- [x] Z1 formats v3 merged (Zaid; reviewed by Saud and Taha)
- [x] S1 region on the intake merged (Saud; reviewed by Zaid)
- [x] S2 ranking and loader per region merged (Saud; reviewed by Zaid)
- [ ] Z2 doctor session held and answers recorded (Zaid)
- [x] Z3 text fields for knee, ankle, lumbar merged (`subRegions` is Z3b, done) (Zaid; reviewed by Taha for the schema)
- [x] T1 and T2 done (PR #63 merged, all 13 regions)
- [x] T7 merged (Taha; #76, #81, #82); no review recorded on GitHub
- [x] S3 sample payloads merged (Saud), and its extras (#66)
- [x] S4 a phrase hit is not an answer; detector and matcher per region merged (Saud; #62)
- [x] Gate wiring leftovers merged (Saud; #64 and #69, item B included)
- [x] S9 roles and invite-code sign-up merged (Saud; #78)

**Week 2**
- [x] Z4 condition tables merged (Zaid, #73, provisional); [ ] reviewed by Saud and checked by the doctor
- [x] Z5 mobile banks for knee, ankle, lumbar merged (#72)
- [x] T8 and T9 merged (#83 to #86); [x] T3 wired and [x] T5 done (Taha's PR, awaiting review; T4 and T6 merged)
- [ ] Device record D1 to D34 run on a real phone (T10)
- [x] #87 to #90 merged; [ ] reviews recorded for them
- [ ] GitHub billing fixed and CI green on `develop`
- [ ] All tests, lint, `check_gate_parity.py`, `check_app_signal_parity.py` and `check_mobile_sync.py` green on `develop`
- [ ] DEMO_FREEZE: no new features, only fixes

**Cut line if we run out of time**

| Must have for the demo | Can slip |
|---|---|
| Z1, S1, T6 (region on sync) | Animated leg movements (phase 2) |
| Z2 answers for D1 to D9 that change the banks | Pointing on the body (chips are enough) |
| S2 and Z4 for knee, ankle, lumbar | Condition tables for the other nine regions (Z4 second wave) |
| Z3, Z5, T2, T3, T4, T5 (chips) for knee, ankle, lumbar | Z6, Z7, Z8, S4, S5, S6, S7 |
| T7 login, T8 chat with escalation (mock mode is fine), T9 doctor report | Doctor thread UI, dashboard, matcher client |
| T1 registry flags, banner, fail-closed tests | T10 translations beyond the new keys, T11 |

Demo decision of 2026-11-28: a wired region is shown with the visible "draft, awaiting clinician review" line. Doctor review does not switch a region off.
visible "draft, awaiting clinician review" banner (T1).
