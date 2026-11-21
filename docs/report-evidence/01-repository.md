# 01 — Repository

Generated from a local clone (`git clone` of the working repo + `git remote add gh https://github.com/Taha-tech05/ShifaKinetix.git; git fetch gh --tags`). Date of run: 2026-10-14. Commands are given per item.

## Remote and default branch

- Remote URL: `https://github.com/Taha-tech05/ShifaKinetix.git` (`git remote -v`)
- Visibility: PUBLIC; created 2026-10-09T10:27:18Z; last push 2026-10-14T16:18:00Z (`gh repo view Taha-tech05/ShifaKinetix --json defaultBranchRef,visibility,createdAt,pushedAt`)
- Default branch on GitHub: `develop` (same command)
- Tags: NONE (`git tag` and `git ls-remote --tags origin` both empty)

## Branches on GitHub (`git ls-remote --heads origin`)

| Branch | Last commit date | Last author | Subject |
|---|---|---|---|
| feature/C-docs-auth | 2026-10-14 | Muhammad Saud Ur Rahman | fix: declare bearer sign-in as a security scheme so /docs can send the token |
| feature/A-device-testing | 2026-10-13 | Zaid2004fast | docs: record merged baseline and prepare Android acceptance |
| develop | 2026-10-13 | Muhammad Taha Irfan | Merge pull request #2 from Taha-tech05/feature/A-gate |
| feature/B-narrowing-signal | 2026-10-11 | Taha-tech05 | fix: muscle candidates move with the structure-type answers and reach Higher; fewer matches needed for a full match |
| feature/B-narrowing-ux-fixes | 2026-10-11 | Taha-tech05 | fix: question screen shows every option and the full muscle names; the viewer takes the height that is left |
| main | 2026-10-09 | Taha-tech05 | chore: initial project structure |

## Local branches in the working repo (`git for-each-ref refs/heads`) vs GitHub

Compared with `git ls-remote --heads` on 2026-10-14. Local `develop` is a stale copy (2026-10-09, `chore: ignore local Claude Code settings`); GitHub `develop` is at e2d9471 (2026-10-13). The working repo also has stale remote-tracking refs `origin/*` for branches that were deleted on GitHub.

| Local branch | Head | Last commit date | Last author | GitHub status | Subject |
|---|---|---|---|---|---|
| feature/B-server-screens | b57b1e8 | 2026-10-14 | Taha-tech05 | NOT on GitHub | feat: doctor screens (assessment lookup, existing DoctorReportScreen wired to the server, audit trail); role c |
| feature/B-live-safety-clearance | e2d9471 | 2026-10-13 | Muhammad Taha Irfan | NOT on GitHub | Merge pull request #2 from Taha-tech05/feature/A-gate |
| feature/B-lint-fixes | eff73fc | 2026-10-12 | Taha-tech05 | NOT on GitHub | fix: MovementStage starts in the bone layer when the first highlights are all bones; add first-render test |
| feature/B-gate-output-store | e89fdba | 2026-10-12 | Taha-tech05 | NOT on GitHub | feat: session store keeps the complete gate output; a SAFE result is dropped when an answer changes |
| feature/B-narrowing-signal | 9786c2c | 2026-10-11 | Taha-tech05 | same commit as GitHub | fix: muscle candidates move with the structure-type answers and reach Higher; fewer matches needed for a full  |
| feature/B-narrowing-ux-fixes | ea459b1 | 2026-10-11 | Taha-tech05 | same commit as GitHub | fix: question screen shows every option and the full muscle names; the viewer takes the height that is left |
| feature/B-structure-type | 5cbd52e | 2026-10-11 | Taha-tech05 | NOT on GitHub | fix: guided movements open on the animated movements; structure-type questions follow them |
| feature/B-movement-ux-fixes | 6d7716b | 2026-10-11 | Taha-tech05 | NOT on GitHub | docs: movement UX findings, fixes, clinician review list and phone checklist |
| feature/B-intake-flow | 5b482d2 | 2026-10-11 | Taha-tech05 | NOT on GitHub | docs: animation report with feasibility, rig, tests, fps, artefacts and limits |
| feature/B-model-lite | 7550265 | 2026-10-10 | Taha-tech05 | NOT on GitHub | docs: describe the viewer selection contract and layers |
| feature/B-app-shell-clean | 5b7837d | 2026-10-10 | Taha-tech05 | NOT on GitHub | test: stub icons in jest and update i18n test |
| feature/B-app-shell | e8c939f | 2026-10-10 | Taha-tech05 | NOT on GitHub | test: add i18n tests |
| feature/model3d-test | 6b82212 | 2026-10-09 | Taha-tech05 | NOT on GitHub | chore: add EAS development client build profile |
| feature/ci-skeleton | 9060c10 | 2026-10-09 | Taha-tech05 | NOT on GitHub | docs: add team workflow guide |
| develop | f00a07f | 2026-10-09 | Taha-tech05 | on GitHub at a different commit | chore: ignore local Claude Code settings |
| main | 2bc8cc4 | 2026-10-09 | Taha-tech05 | same commit as GitHub | chore: initial project structure |

Note: `feature/B-server-screens` (current branch) is **not on GitHub**; every `feature/B-*` branch except `B-narrowing-signal` and `B-narrowing-ux-fixes` is local only. `feature/A-gate`, `feature/C-server`, `feature/A-pr8-safety-fixes` were merged (PRs #2, #8, #9) and deleted on GitHub; `feature/C-docs-auth` exists only on GitHub.

## Weekly commit counts (ISO week), all refs, all commits (incl. merges)

Command: `git log --all --format=%ad --date=format:%G-W%V | sort | uniq -c`. Total commits reachable from any ref: 184 (merges: 16).

| ISO week | Commits (all) | Non-merge commits |
|---|---|---|
| 2026-W41 | 117 | 115 |
| 2026-W42 | 67 | 53 |

## Commits per day (for finer charts)

| Date | Commits |
|---|---|
| 2026-10-09 | 20 |
| 2026-10-10 | 64 |
| 2026-10-11 | 33 |
| 2026-10-12 | 32 |
| 2026-10-13 | 29 |
| 2026-10-14 | 6 |

Caveat: the whole history spans 2026-10-09 to 2026-10-14 — only two ISO weeks (W41 covers 10-09 to 10-11; W42 covers 10-12 onward), so the weekly chart has two bars; the per-day table is more useful for an iteration chart. Timestamps are author dates in each author's own timezone.

Commit totals: `git log --all` in a clone with every branch gives 184 commits (168 non-merge + 16 merges). The working repository additionally holds 5 commits only reachable through local refs `refs/agents/863d3b46-…/checkpoints/turn/0|1|2` (agent-hosting checkpoints dated 2026-10-11; see 02); `git rev-list --all` there gives 188 (= 184 − 1 commit that exists only on GitHub + 5 checkpoints). The weekly and daily tables above use the 184 (clone) set.

## What each branch holds (relative to GitHub `develop` e2d9471; `git rev-list --count`, `git diff --stat`)

| Branch | Where | Relation to develop | Note |
|---|---|---|---|
| `main` (2bc8cc4) | GitHub | `develop` adds 431 files / 66,479 lines on top of it (`git diff --shortstat gh/main gh/develop`) | only "initial project structure"; CD would run on push to main |
| `develop` (e2d9471) | GitHub (default) | — | contains merged PRs #1–#6, #2, #8, #9; local stale copy of develop at 2026-10-09 |
| `feature/B-server-screens` (b57b1e8) | local only | 5 commits ahead of develop, 0 behind (22 files, +1,409/−18: server screens, doctor screens, integration test, `server/.env.example`) | **the branch all findings in this pack come from** |
| `feature/A-device-testing` (c00e92f) | GitHub | 2 docs changes: `docs/device-test-record.md` (new), `docs/person-a-handoff.md` | all 13 device cases D1–D13 are "Pending"; "No Android device connected through ADB" |
| `feature/C-docs-auth` (306d99f) | GitHub, open PR #10 | 1 commit: `server/app/api.py` +10/−5 | not in `B-server-screens` |
| `feature/B-narrowing-signal`, `B-narrowing-ux-fixes` | GitHub | merged into develop through PR #4 and ancestors | |
| `feature/B-structure-type`, `B-movement-ux-fixes`, `B-intake-flow`, `B-model-lite`, `B-lint-fixes`, `B-gate-output-store`, `B-live-safety-clearance`, `ci-skeleton` | local (some deleted on GitHub after merge) | all are ancestors of `B-server-screens` | history of the same line of work |
| `feature/B-app-shell` (15 commits not in B-server-screens) and `feature/model3d-test` (6 commits) | local only | not ancestors of HEAD | earlier versions of the app shell and 3D test screens; `B-app-shell-clean` (merged as PR #3) replaced them (same commit subjects, different hashes) |
| `feature/A-gate`, `feature/C-server`, `feature/A-pr8-safety-fixes` | deleted on GitHub after PRs #2, #8, #9 | merged | commits survive inside develop |
