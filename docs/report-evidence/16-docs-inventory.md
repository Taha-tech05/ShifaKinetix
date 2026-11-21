# 16 — Docs inventory

Command: `git ls-files docs` on branch feature/B-server-screens (HEAD b57b1e8). 'Last commit' = `git log -1 --format='%ad (%an)' --date=short -- <file>` (last time the file changed in git history reachable from this branch, not file-system mtime). 'Summary' = first prose line(s) of the file after any Status/Draft/Demo-only banner, copied verbatim and truncated (not rewritten); 'Title' = first Markdown heading (or `<title>` for HTML). A human should write the one-line summaries for the report.

Files under `docs/`: 135 tracked; `docs/model-audit/` holds 111 script-generated audit files (CSV/JSON/MD/PNG); `docs/design/` holds one HTML design export.

## Documents

| File | Title | Last commit | Summary (verbatim first lines) |
|---|---|---|---|
| `docs/3d-model.md` | 3D body model | 2026-10-10 (Taha-tech05) | Credit line, copied exactly from the `license.txt` that came with the Sketchfab download: |
| `docs/clinician-shoulder-summary.md` | Shoulder safety screen: one-page review brief | 2026-10-10 (Zaid2004fast) | Reviewers available: faculty supervisor and a doctor (names omitted at Zaid's request). Review date, findings and sign-off are **pending**. |
| `docs/design/ShifaKinetix-Unified.html` | ShifaKinetix - Unified Demo | 2026-10-10 (Taha-tech05) | HTML design export; not summarised |
| `docs/gate-contract.md` | Shoulder gate contract v1.2 | 2026-10-13 (Zaid2004fast) | `shared/questions_shoulder.json` and `shared/gate_rules.json` are a versioned pair. A clinical source supports the symptom being screened; it does not validate this software policy. This document is the source for software-only |
| `docs/intake-flow.md` | Symptom-intake flow (Person B) | 2026-10-10 (Taha-tech05) | Home -> intro (P4) -> fork -> body (P5) -> confirm (P6) -> basics (P27) -> red-flag questions -> gate stub |
| `docs/mobile-sync.md` | Ordered offline sync and authorized doctor report | 2026-10-13 (Zaid2004fast) | A's safety screens have **Saved assessment and sync**. A patient can explicitly upload the selected saved assessment. A server-authenticated doctor can enter its ID and load recorded facts and the draft differential. The normal ap |
| `docs/model-audit/ANIMATION.md` | Movement animation on the real 3D body | 2026-10-11 (Taha-tech05) | `mobile/src/data/movements_shoulder.json`, labelled "draft, awaiting clinician review"). Nothing here is clinical advice. Nothing has been pushed. The 3D pack files are unchanged (SHA-256 checked at the end, see "Pack unchanged"). |
| `docs/model-audit/REPORT.md` | Lite model audit | 2026-10-10 (Taha-tech05) | Date: 2026-10-10. Branch: `feature/B-model-lite`. This was a read-only audit: `body-lite.bin`, `body-lite.json` and the original `model.glb` were not changed, rebuilt or regenerated (SHA-256 of the pack files still match `docs/3d- |
| `docs/model-audit/part2-tables.md` | Part 2 totals | 2026-10-10 (Taha-tech05) | Structures compared: 1074. PASS 676, WARN 348, FAIL 50. |
| `docs/movement-ux-findings.md` | Movement UX fixes: findings, fixes, review list | 2026-10-11 (Taha-tech05) | Branch `feature/B-movement-ux-fixes` (from `feature/B-intake-flow`). Nothing pushed. All clinical content here (movements, angles, questions, expected-response profiles, camera presets, band thresholds, |
| `docs/narrowing-ux-findings.md` | Narrowing UX fixes: findings, fixes, review list | 2026-10-11 (Taha-tech05) | Branch `feature/B-narrowing-ux-fixes` (from `feature/B-structure-type`). Nothing pushed. All clinical content and thresholds are **placeholder - draft from published sources, awaiting clinician review**. |
| `docs/panel-action-register.md` | Panel Action Register | 2026-10-10 (Zaid2004fast) | not invented findings from a panel meeting. Add actual panel feedback verbatim with its date when available. |
| `docs/person-a-handoff.md` | Person A handoff ? 2026-10-13 | 2026-10-13 (Zaid2004fast) | The three reproduced PR8 boundary issues are now fixed in [PR9](https://github.com/Taha-tech05/ShifaKinetix/pull/9), branch feature/A-pr8-safety-fixes, head c188c40. User authorized implementing the fixes and notifying Saud. A not |
| `docs/person-a-plan.md` | Person A implementation and review plan | 2026-10-13 (Zaid2004fast) | Start point: PR #1 merged into develop at 27455cb. Work lives on feature/A-gate; never push directly to develop or main. Preserve small commits with a normal merge, without Co-authored-by trailers. |
| `docs/person-a-pr.md` | (no heading) | 2026-10-13 (Zaid2004fast) | The team app now runs the real draft shoulder safety gate before narrowing or movement checks. Broad onset/sensory/movement signals request focused follow-ups; confirmed danger stops, and unresolved uncertainty remains CLARIFY. Fr |
| `docs/person-a-verification.md` | Person A verification — 2026-10-10 | 2026-10-13 (Zaid2004fast) | Current A implementation: `npm test -- --runInBand --silent`: **450 passed**; `npm run test:storage -- --silent`: **20 passed** using real Node SQLite; typecheck passes; lint passes with the same 25 existing warnings; Android expo |
| `docs/person-c-integration-request.md` | Saud: requirements for Person A integration | 2026-10-13 (Zaid2004fast) | A implemented the three findings with the user's authorization. Review https://github.com/Taha-tech05/ShifaKinetix/pull/9 (base feature/C-server, head c188c40) and merge normally after CI passes. All 2484 local tests and both pari |
| `docs/person-c-rules-review.md` | Person C: independent review of the shoulder gate rules | 2026-10-13 (Muhammad Saud Ur Rahman) | Reviewed by Person C (Saud). First review 2026-10-12 at `shoulder-1`; re-reviewed 2026-10-13 at `shoulder-2` (gate contract v1.2, `feature/A-gate` at `d002a65`). Files: `shared/gate_rules.json`, `shared/questions_shoulder.json`, |
| `docs/pr8-fixes.md` | PR8 boundary fixes — 2026-10-13 | 2026-10-13 (Zaid2004fast) | Prepared on feature/A-pr8-safety-fixes, based on PR8 f6c5601 and merged with feature/A-gate ba6ba6e. This supplements the historical findings in pr8-review.md. |
| `docs/pr8-review.md` | PR8 and PR7 review — 2026-10-13 | 2026-10-13 (Zaid2004fast) | **Update:** The findings below describe PR8 f6c5601. They are fixed and locally verified in [PR9](https://github.com/Taha-tech05/ShifaKinetix/pull/9), head c188c40: 2484 tests pass, including all four boundary regressions, and bot |
| `docs/region-map-report.md` | Shoulder region map report | 2026-10-10 (Taha-tech05) | - Shoulder-area structures with a rule: **98** (sides counted separately). - Shoulder-area structures with no rule (**unmapped**): **2**. |
| `docs/review-log.md` | Clinical and engineering review log | 2026-10-10 (Zaid2004fast) | For each review add: date, role (name optional), content version/commit, question/rule ID, finding, proposed change, source, disposition, owner and verification evidence. Keep previous findings; append corrections instead |
| `docs/safety-integration.md` | Safety integration into the team app | 2026-10-13 (Zaid2004fast) | Current shared content is `shoulder-2`, with 47 full-output fixtures. Redness=true makes infection_risk conditionally required through shared `requiredWhen` data. Missing/unknown risk gives CLARIFY; repeated unknown stays CLARIFY  |
| `docs/server-api.md` | Server API contract (Person C) | 2026-10-13 (Zaid2004fast) | This answers `docs/person-c-integration-request.md`. Everything under "Implemented" exists in `server/app/api.py` and is covered by `server/tests/test_api.py`. "Proposed" items are for A and B to agree before |
| `docs/structure-type-findings.md` | Structure type before muscle: findings, design, review list | 2026-10-11 (Taha-tech05) | Branch `feature/B-structure-type` (from `feature/B-movement-ux-fixes`). Nothing pushed. All clinical content is **placeholder - draft from published sources, awaiting clinician review**. |
| `docs/team-workflow.md` | Team workflow | 2026-10-09 (Taha-tech05) | Required CI checks on both protected branches: `mobile`, `server`, `gate-parity`. |
| `docs/viewer-selection.md` | Body viewer selection | 2026-10-10 (Taha-tech05) | The viewer has two layers, chosen in a small menu on the 3D body: **Muscle** (default) and **Bone**. There is no skin layer (the source model has none) and no Surface / Middle / Deep picker. |

## Findings documents (`docs/*-findings.md`)

- `docs/movement-ux-findings.md` — 2026-10-11 (Taha-tech05)
- `docs/narrowing-ux-findings.md` — 2026-10-11 (Taha-tech05)
- `docs/structure-type-findings.md` — 2026-10-11 (Taha-tech05)

## `docs/model-audit/` (generated data files)

- `docs/model-audit/animation/fps.json`
- `docs/model-audit/image-diff.json`
- `docs/model-audit/part1-names.csv`
- `docs/model-audit/part1-shoulder-checks.csv`
- `docs/model-audit/part1-summary.json`
- `docs/model-audit/part3-disagreements.csv`
- `docs/model-audit/part3-rays.csv`
- `docs/model-audit/part3-summary.json`
- `docs/model-audit/part4-tappable.json`
- `docs/model-audit/part4-taps.json`
- `docs/model-audit/per-muscle.csv`
- plus 97 PNG screenshots under `docs/model-audit/` subfolders (animation, emulator, offline, screens)
