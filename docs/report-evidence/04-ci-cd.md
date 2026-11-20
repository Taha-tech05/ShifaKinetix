# 04 — CI/CD

Sources: `.github/workflows/ci.yml`, `.github/workflows/cd.yml`, `.github/CODEOWNERS`; identical on `develop` (GitHub) and on `feature/B-server-screens` (`git diff --stat origin/develop HEAD -- .github` empty). `gh` commands as shown. Run date 2026-10-14.

## Workflows, jobs, triggers

### CI — `.github/workflows/ci.yml`
Triggers: `pull_request` to `main, develop, feature/A-gate, feature/C-server`; `push` to `develop`. (Note: PRs targeting other branches, e.g. `feature/C-server`'s successors, are not covered; branch list is hardcoded.)

| Job | Runner / versions | Steps (what it runs) |
|---|---|---|
| `mobile` | ubuntu-latest, Node 20, working dir `mobile` | `npm ci`; `npx tsc --noEmit`; `npm run lint`; `npm test -- --ci` |
| `offline-storage` | ubuntu-latest, Node 22 (real SQLite engine) | `npm ci`; `npm run test:storage`; if `server/app/api.py` exists: Python 3.11, `pip install -r ../server/requirements.txt`, `python ../scripts/check_mobile_sync.py` (mobile SQLite upload + doctor access against the real API) |
| `server` | ubuntu-latest, Python 3.11, dir `server` | `pip install -r requirements.txt`; `ruff check .`; `pytest -q`; `python -m pytest -q ../scripts/review_pr8_boundaries.py` |
| `server-postgres` | ubuntu-latest + service `postgres:16`; `TEST_DATABASE_URL=postgresql+psycopg://postgres:postgres@localhost:5432/postgres` (CI throwaway credentials) | `pip install -r requirements.txt`; `pytest -q tests/test_api.py` (includes the append-only triggers) |
| `gate-parity` | ubuntu-latest, Node 20 + Python 3.11 | `npm ci` (mobile); `pip install -r requirements.txt` (server); `npm test -- --ci gate`; `pytest -q tests/test_gate.py`; then (even if earlier steps failed: `if: success() || failure()`) `python scripts/check_gate_parity.py` and `python scripts/check_app_signal_parity.py` |

### CD — `.github/workflows/cd.yml`
Trigger: `push` to `main` only.

| Job | What it does |
|---|---|
| `server-image` | Logs in to ghcr.io with `GITHUB_TOKEN`; `docker/build-push-action@v6` with `context: .`, `file: server/Dockerfile`, pushes `ghcr.io/<owner>/<repo lowercased>/server:latest` |
| `check-expo-token` | Sets output `has_token` true/false depending on whether secret `EXPO_TOKEN` is set (value never printed) |
| `android-apk` | Needs `check-expo-token`; runs only if token present; Node 20, `npm ci`, `eas build --platform android --profile preview --non-interactive --no-wait` in `mobile/` |

## What gate-parity compares

Two scripts, both run from repo root after the unit tests:

1. `scripts/check_gate_parity.py:13-37` — **inputs**: every case in `shared/gate_test_cases.json` (`cases[].answers`, `cases[].expectedOutput`). **Evaluators**: Python `server/app/gate.py::evaluate` and the TypeScript gate, run through `node mobile/scripts/export-gate.cjs` (prints `[{caseId, output}]`). **Assertions** (per case): TypeScript output == `expectedOutput`; Python output == `expectedOutput`; Python output == TypeScript output (whole object: verdict and `firedRules`). Any difference → exit 1.
2. `scripts/check_app_signal_parity.py:21-45` — **inputs**: every case in `shared/app_signal_test_cases.json` (`answers`, `movements`, `reviewed`, `expectedVerdict`, `expectedRuleIds`). **Evaluators**: Python `server/app/session_gate.py::evaluate_session_gate` vs TypeScript pipeline (`gateInputs`, `sessionEvaluator`, `sessionAdapter`) via `mobile/scripts/export-session-gate.cjs`. **Assertions**: both give the expected verdict, both give the expected ordered list of rule ids, and the complete outputs are identical.

Case counts: see `07-tests.md`.

## Last 15 workflow runs

Command: `gh run list --limit 15 --json databaseId,name,status,conclusion,headBranch,event,url,createdAt,updatedAt,startedAt,workflowName,displayTitle`. Duration = `updatedAt − startedAt` (approximate wall time, includes queue/retry edge cases).

| Run ID | Workflow | Branch | Event | Status/conclusion | Commit title | Duration | URL |
|---|---|---|---|---|---|---|---|
| 38596899607 | CI | feature/C-docs-auth | pull_request | completed/success | fix: let /docs send the sign-in token (Bearer security schem | 1m15s | https://github.com/Taha-tech05/ShifaKinetix/actions/runs/38596899607 |
| 38360506257 | CI | develop | push | completed/success | Merge pull request #2 from Taha-tech05/feature/A-gate | 1m05s | https://github.com/Taha-tech05/ShifaKinetix/actions/runs/38360506257 |
| 38360175000 | CI | feature/A-gate | pull_request | completed/success | feat: integrate draft shoulder safety gate and offline intak | 1m29s | https://github.com/Taha-tech05/ShifaKinetix/actions/runs/38360175000 |
| 38356238310 | CI | feature/A-gate | pull_request | completed/success | feat: integrate draft shoulder safety gate and offline intak | 1m26s | https://github.com/Taha-tech05/ShifaKinetix/actions/runs/38356238310 |
| 38354019973 | CI | feature/C-server | pull_request | completed/success | feat: Python gate parity, live-signal gate, sync and doctor- | 1m32s | https://github.com/Taha-tech05/ShifaKinetix/actions/runs/38354019973 |
| 38343675193 | CI | feature/A-gate | pull_request | completed/failure | feat: integrate draft shoulder safety gate and offline intak | 1m02s | https://github.com/Taha-tech05/ShifaKinetix/actions/runs/38343675193 |
| 38340555051 | CI | feature/A-gate | pull_request | completed/failure | feat: integrate draft shoulder safety gate and offline intak | 1m12s | https://github.com/Taha-tech05/ShifaKinetix/actions/runs/38340555051 |
| 38340466048 | CI | feature/A-gate | pull_request | completed/failure | feat: integrate draft shoulder safety gate and offline intak | 1m03s | https://github.com/Taha-tech05/ShifaKinetix/actions/runs/38340466048 |
| 38340310738 | CI | feature/A-pr8-safety-fixes | pull_request | completed/success | fix: preserve server safety checks for malformed input and l | 1m18s | https://github.com/Taha-tech05/ShifaKinetix/actions/runs/38340310738 |
| 38339544219 | CI | feature/A-gate | pull_request | completed/failure | feat: integrate draft shoulder safety gate and offline intak | 1m30s | https://github.com/Taha-tech05/ShifaKinetix/actions/runs/38339544219 |
| 38299540995 | CI | feature/A-gate | pull_request | completed/failure | feat: integrate draft shoulder safety gate and offline intak | 1m26s | https://github.com/Taha-tech05/ShifaKinetix/actions/runs/38299540995 |
| 38297405865 | CI | feature/A-gate | pull_request | completed/failure | feat: integrate draft shoulder safety gate and offline intak | 1m18s | https://github.com/Taha-tech05/ShifaKinetix/actions/runs/38297405865 |
| 38294957921 | CI | feature/A-gate | pull_request | completed/failure | feat: integrate draft shoulder safety gate and offline intak | 1m32s | https://github.com/Taha-tech05/ShifaKinetix/actions/runs/38294957921 |
| 38291221904 | CI | develop | push | completed/success | Merge pull request #6 from Taha-tech05/feature/B-lint-fixes | 1m31s | https://github.com/Taha-tech05/ShifaKinetix/actions/runs/38291221904 |
| 38288521787 | CI | feature/A-gate | pull_request | completed/failure | feat: integrate draft shoulder safety gate and offline intak | 1m29s | https://github.com/Taha-tech05/ShifaKinetix/actions/runs/38288521787 |

All runs ever (gh run list --limit 200): {'CI:success': 23, 'CI:failure': 10}

Totals from `gh run list --limit 200`: 33 runs ever, all workflow CI (23 success, 10 failure). All 10 failures were on `feature/A-gate` pull-request runs (2026-10-10 to 2026-10-13, before PR #2 merged); the last 5 runs are green. Per-job pass/fail for older runs: NOT COLLECTED (`gh run view <id> --json jobs` can show it).
CD workflow: registered (`gh workflow list` → CD active) but **0 runs** (`gh run list --workflow CD`) — nothing has been pushed to `main` since the initial commit.

## Branch protection (`gh api repos/Taha-tech05/ShifaKinetix/branches/<b>/protection`)

Permitted (admin token). Result:

| Rule | main | develop |
|---|---|---|
| Required status checks | `mobile`, `server`, `gate-parity` | `mobile`, `server`, `gate-parity` |
| Require branch up to date (strict) | true | true |
| Required approving reviews | 1 | 1 |
| Dismiss stale reviews | true | true |
| Require code-owner review | false | false |
| Require approval of last push | false | false |
| Enforce for admins | true | true |
| Require conversation resolution | true | **false** |
| Allow force pushes / deletions | false / false | false / false |
| Linear history | false | false |

Not required checks: `offline-storage` and `server-postgres` run in CI but are NOT in the required list. Rulesets (`gh api .../rulesets`): `[]`. The `docs/team-workflow.md` table says develop requires "conversations resolved" only for main; consistent with the table above. CODEOWNERS exists (`.github/CODEOWNERS`) but "require code-owner review" is off.

## CD outputs — do artifacts exist?

- Docker image: workflow step exists (`cd.yml server-image`); a `server/Dockerfile` exists. Whether an image was ever published: **NOT FOUND** — CD never ran, `gh api repos/.../actions/artifacts --jq .total_count` = 0, `gh api repos/.../releases --jq length` = 0, package listing needs a `read:packages` scope (403, UNVERIFIED).
- APK: build step exists (EAS cloud build, only with `EXPO_TOKEN`); `eas build --no-wait` queues on Expo servers and uploads nothing to GitHub. Whether `EXPO_TOKEN` is configured: `gh secret list` not run (UNVERIFIED). No APK artifact in the repo or Actions. Local Android build files under `mobile/android/` are untracked/ignored (`git ls-files mobile/android` returns nothing in the clean clone).
