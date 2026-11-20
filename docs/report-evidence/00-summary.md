# 00 — Summary of the report-evidence pack

Prepared 2026-10-14 from branch `feature/B-server-screens` (HEAD b57b1e8, local only, 5 commits ahead of GitHub `develop` e2d9471), plus GitHub data via `gh`. Method: read-only on source; every build/test was run in a fresh clone in a temporary directory; only files in `docs/report-evidence/` were added. Status words: REAL, STUB, PARTIAL, MISSING, EXISTS. Nothing here is a clinical statement.

## Key findings per section

| Section | Key finding |
|---|---|
| 01 Repository | `https://github.com/Taha-tech05/ShifaKinetix` (public), default branch `develop`, no tags. History 2026-10-09 → 2026-10-14: 184 commits (168 non-merge) in two ISO weeks (W41: 117, W42: 67), so the weekly chart is two bars. `feature/B-server-screens` (this pack's basis) is **not on GitHub**; 12 of 16 local branches are not on GitHub. Five agent-checkpoint commits exist only in local `refs/agents/…` |
| 02 Contribution | Non-merge commits: Person B (Taha) 117 (69.6%), Person A (Zaid) 32 (19.0%), Person C (Saud) 19 (11.3%); author-to-person mapping is inferred from names and noreply ids. AI traces: `mobile/AGENTS.md`, `.gitignore` entry for Claude Code settings, local agent-host checkpoint refs; **no `Co-authored-by` trailer** anywhere |
| 03 Pull requests | 10 PRs: 9 merged, 1 open (#10, REVIEW_REQUIRED), 0 drafts. 8 of 9 merged PRs had an approval from a different person; PR #7 was merged with no review and no checks (feature-branch target) |
| 04 CI/CD | CI: 5 jobs (`mobile`, `offline-storage`, `server`, `server-postgres`, `gate-parity`); 33 runs ever, 23 success / 10 failure (all failures on `feature/A-gate` before merge); last run green. Branch protection on `main` and `develop` (required checks `mobile`, `server`, `gate-parity`; 1 approval; enforced for admins). **CD has never run**; no Docker image, APK or release artefact exists |
| 05 Structure & status | Gate TS and Python REAL; phone narrowing is labelled STUB but in production use; camera measurement MISSING (UI stub); supervisor agent PARTIAL (tested, not wired to API/phone); follow-up agent MISSING; i18n PARTIAL. LOC (tracked, excl. generated/assets): 21,271 code lines, 7,309 of them tests |
| 06 Setup | Fresh clone: `npm ci`, typecheck, lint (26 warnings), jest, storage tests, `pip install`, ruff, pytest, parity scripts, server start and DB creation all PASSED. README has no setup section; no migration tool (tables created at start-up); server requirements unpinned |
| 07 Tests | mobile 569 pass, storage 20 pass, server 2,480 pass, boundary 4 pass; gate parity 47/51 cases match; 0 failures, 0 skipped. Coverage NOT CONFIGURED. On-device/airplane-mode test NOT DONE; property-based test PARTIAL; server narrowing lowers confidence for unknown while phone narrowing never does |
| 08 Gate rules/questions | 20 safety questions (shoulder only, English only), 19 clinical rules, all with a source URL; unknown/missing → CLARIFY via synthetic `U_`/`M_` rules; verdicts are `SAFE`, `CLARIFY`, `RED_FLAG` — **`ACUTE_RED_FLAG` does not exist** |
| 09 Narrowing/ranking | Scores are real deterministic calculations (not hash/dummy) with **placeholder weights**: server 4 muscles, 8 conditions; phone has its own 7 + 11 placeholder questions. Danger conditions are pinned first; the LLM only writes explanations and cannot reorder |
| 10 Contracts/schema | All four agreed formats were extended (`clarificationAttempted`, `reason`, `CLARIFY`, `kind/provisional`). 7 server tables + 7 phone tables; 4 server tables append-only by trigger (SQLite and PostgreSQL); 9 API endpoints; differential and audit are doctor-only |
| 11 Agent/AI | Only Groq (`openai/gpt-oss-120b`) is called, in 2 places (agent planner, doctor write-up), both optional and filtered; LangGraph agent with the gate forced in code. **No DDXPlus, MedlinePlus, MediaPipe, Tesseract, LlamaParse, RAGAS, Gemini or Anthropic API anywhere in any branch** |
| 12 3D & mobile | Pack: 1,711,830 triangles, 46 parts (bone 14 / superficial 17 / deep 15), 37.4 MiB; hashes match the docs. fps measured only on an emulator (22–26 fps), none on a phone. i18n: 258 keys in each of en/ur/roman, none missing, ur/roman machine-written; the 20 safety questions have no Urdu/Roman text |
| 13 Assets/licences | Mobile prod deps are permissive (MIT dominant; MPL-2.0, one dual-GPL option in toolchain); server `psycopg` is LGPL-3.0. 3D model is CC BY-SA 4.0 and credited in README, About screen and docs; **no project or model licence file in the repo** |
| 14 Claims check | EXISTS: deterministic source-traceable gate, unknown never "no", TS/Python parity, audit log, doctor-only differential, clusters. PARTIAL: offline identical verdict (no device test), async follow-up, agent that cannot skip the gate (not wired), uncertainty-aware ranking (placeholder). MISSING: live chat, camera angles |
| 15 Limitations | No TODO/FIXME markers; uses `TO VERIFY` (10), `TO CONFIRM`, `PLACEHOLDER` (106 lines). Fake login (pre-filled password), `SHIFA_DEV_LOGIN` gives tokens without password, AI-assistant card visible although `ASSISTANT_ENABLED=false`, About screen says data never leaves the phone |
| 16 Docs | 23 top-level docs + design export + 111 generated audit files; clinician review, supervisor review and panel feedback are all recorded as pending |

## Gaps I could not verify

1. Any real-phone result: Android device test cases D1–D13 on `feature/A-device-testing` are all "Pending"; no phone model, OS, fps or load-time data exist. Airplane-mode behaviour and APK cold start are unverified.
2. PostgreSQL behaviour locally (no Docker); only the CI `server-postgres` job result (green) is available.
3. Whether the Docker image or an Expo APK was ever built or published (CD never ran; `read:packages` scope missing; `EXPO_TOKEN` presence not checked).
4. Author-to-person mapping is inferred (GitHub handle `SaudurRahman997` vs git name "Muhammad Saud Ur Rahman" are not directly linked in git metadata).
5. How each cited source (NHS, StatPearls, papers) supports the wording — sources were only checked for presence, not read; 10 items are marked `TO VERIFY` by the team.
6. The original licence text of the 3D model (untracked `license.txt`), the Sketchfab page today, and the original 5.7 M-triangle model (not in the repo).
7. "Mode A" and "Mode B" for narrowing: not defined in code or docs; I mapped nothing to them.
8. PR review timestamps and PR description text (not collected); per-job CI results for runs other than the last two.
9. Whether SQLite foreign keys are enforced on the server (PRAGMA not set) and whether icons/splash are Expo defaults or custom artwork.
10. Stats for the 5 `refs/agents/…` checkpoint commits are excluded from per-person numbers.
11. Language quality of Urdu/Roman Urdu text (machine-written, not reviewed).

## Things the team must supply

* **Phone test results:** device model, Android version, Expo Go/APK build, date, tester, pass/fail for each of D1–D13; real-phone fps and 3D load time; airplane-mode cold-start result.
* **Clinician review status:** who reviewed (role), date, version/commit, findings and decisions for the 20 questions, 19 rules, movements, structure/narrowing banks and condition table (`docs/review-log.md` rows are all "Pending"); whether the supervisor and doctor have seen `docs/clinician-shoulder-summary.md`.
* **Citations:** verified references for each `TO VERIFY` item (conditions `frozen_shoulder`, `ac_joint`, `neck_nerve_referral`; movements and muscles in `shared/narrowing_shoulder.json`), the exact pages used from NHS/StatPearls, and licences of those pages; the full reference list for the report (Michener, Hegedus, Park, Kelly, Gerber, Finucane).
* **Dates:** the iteration plan dates (the repo only shows 2026-10-09 to 2026-10-14), supervisor/panel meeting dates, milestone and demo dates, when each person started.
* **Panel statuses:** actual panel feedback and responses (`docs/panel-action-register.md` contains only implementation follow-ups, no panel findings), status of A01–A11.
* **AI-tool purposes:** per person, which tools (e.g. Claude Code, others), for which tasks, and who reviewed the output; the origin of `mobile/AGENTS.md` and the "Agent host session" commits.
* **Decisions the code cannot answer:** whether DDXPlus or any dataset is part of the planned work; who owns the real phone narrowing replacing `dev/narrowingStub.ts`; the project licence and the model-licence compliance decision (supervisor/university); whether the emergency number 1122 is approved wording; whether the on-phone privacy text should mention the server upload and Groq; what "Mode A/Mode B" refers to; Urdu/Roman Urdu reviewer.

## Files in this pack

`00-summary.md`, `01-repository.md`, `02-contribution.md`, `03-pull-requests.md`, `04-ci-cd.md`, `05-structure-and-status.md`, `06-setup-reproducibility.md`, `07-tests.md`, `08-gate-rules-and-questions.md`, `09-narrowing-and-ranking.md`, `10-data-contracts-and-schema.md`, `11-agent-and-ai-usage.md`, `12-3d-and-mobile.md`, `13-assets-and-licences.md`, `14-claims-check.md`, `15-limitations-and-todos.md`, `16-docs-inventory.md`.
