# 06 — Setup and reproducibility

Run date: 2026-10-14 (evening, machine local time). Machine: Windows 11 Home, Git Bash. All commands below were run in a **fresh clone** in a temporary directory (`git clone -b feature/B-server-screens <local repo> work`, HEAD b57b1e8), with a new Python venv and a fresh `npm ci`. The clone was made from the local repository because `feature/B-server-screens` is not on GitHub (see 01). A plain clone of GitHub (`develop`, e2d9471) was also made and inspected but not built. No source file in the repository was changed.

## Tool versions observed

| Tool | Version | How obtained |
|---|---|---|
| Node.js | v22.13.1 | `node -v` (CI uses Node 20 for `mobile`/`gate-parity`, Node 22 for `offline-storage`) |
| npm | 11.2.0 | `npm -v` |
| Expo SDK / `expo` package | 57.0.27 (installed); `npx expo --version` printed 57.0.28 (CLI resolved by npx) | `node_modules/expo/package.json` |
| react-native | 0.86.3 | `node_modules/react-native/package.json` |
| react | 19.2.3 | same |
| TypeScript | 6.0.3 | same |
| jest | 29.7.0 | same |
| three / @react-three/fiber | 0.186.1 / 9.8.1 | same |
| Python | 3.11.9 | `python --version` (CI uses 3.11) |
| FastAPI | 0.143.1 | `pip list` in the fresh venv |
| uvicorn / starlette / pydantic | 0.54.0 / 1.8.0 / 2.14.1 | same |
| SQLAlchemy / psycopg | 2.1.4 / 3.3.6 | same |
| langgraph / groq | 1.2.15 / 1.7.0 | same |
| pytest / ruff | 9.1.1 / 0.17.0 | same |
| git | 2.45.0.windows.1 | `git --version` |

`server/requirements.txt` lists nine packages with **no version pins** (`fastapi, uvicorn, pytest, ruff, httpx, langgraph, groq, sqlalchemy, psycopg[binary]`), so the Python versions above are simply the latest on the day of the run and may differ for anyone else.

## Clean-machine setup steps (as I would write them for the report)

Prerequisites: Git, Node 20 or 22 with npm, Python 3.11. Docker and PostgreSQL are optional (only for the PostgreSQL test and the server image).

```
git clone https://github.com/Taha-tech05/ShifaKinetix.git
cd ShifaKinetix                 # default branch develop

# --- mobile ---
cd mobile
npm ci                          # about 4.5 min on the test machine
npx tsc --noEmit                # typecheck
npm run lint                    # expo lint
npm test -- --ci                # jest
npm run test:storage            # needs Node 22 (built-in SQLite)
npx expo start                  # needs a phone with Expo Go or an emulator (NOT run here)
cd ..

# --- server ---
cd server
python -m venv .venv
.venv\Scripts\python -m pip install -r requirements.txt     # Windows form from docs/server-api.md:20-22
ruff check .
python -m pytest -q
copy .env.example .env          # optional: GROQ_API_KEY for the LLM planner/write-up; SHIFA_DEV_LOGIN=1 for local sign-in
python -m uvicorn app.main:app --host 0.0.0.0 --port 8000
python -m app.seed              # optional: demo patient and doctor tokens (tokens are printed once)
cd ..

# --- cross checks from the repo root ---
python scripts/check_gate_parity.py
python scripts/check_app_signal_parity.py
python scripts/check_mobile_sync.py
python -m pytest -q scripts/review_pr8_boundaries.py
```

Source of the documented parts: server steps are in `docs/server-api.md:20-23`; `npm ci` in `docs/3d-model.md:68`; CI commands in `.github/workflows/ci.yml`. `README.md` has **no setup section**.

## Results in the fresh clone

| # | Step | Command | Result | Time |
|---|---|---|---|---|
| 1 | Install mobile | `cd mobile && npm ci` | PASSED. "added 976 packages"; warnings: many deprecated transitive packages (glob@7, inflight, uuid@7, eslint@9.39.5); **56 vulnerabilities (15 moderate, 41 high)** reported by npm (docs/person-a-verification.md:138 says 61 — number changes over time; `docs/panel-action-register.md` A11: "no forced upgrades applied") | 4m28s |
| 2 | Typecheck | `npx tsc --noEmit` | PASSED (exit 0) | 14s |
| 3 | Lint | `npm run lint` | PASSED: 0 errors, **26 warnings** (4 auto-fixable; e.g. `import/no-duplicates` in `src/screens/model3d/pick.ts`) | 36s |
| 4 | Mobile tests | `npx jest --ci` | PASSED: 31 suites, 569 tests, 0 skipped | 75s |
| 5 | Storage tests | `npm run test:storage` | PASSED: 2 suites, 20 tests (real Node SQLite) | 14s |
| 6 | Install server | `python -m venv` + `pip install -r requirements.txt` | PASSED (57 distributions) | not timed (started 23:20:33, ran in parallel with `npm ci`) |
| 7 | Lint server | `ruff check .` | PASSED | 3s |
| 8 | Server tests | `python -m pytest -q` | PASSED: 2480 passed | 82s |
| 9 | PR8 boundary tests | `python -m pytest -q scripts/review_pr8_boundaries.py` | PASSED: 4 passed | 9s |
| 10 | Gate parity | `python scripts/check_gate_parity.py` | PASSED: "47 complete outputs match." | 1s |
| 11 | App-signal parity | `python scripts/check_app_signal_parity.py` | PASSED: "51 complete outputs match." | 1s |
| 12 | Mobile sync vs real API | `python scripts/check_mobile_sync.py` | PASSED | 20s |
| 13 | Server start | `DATABASE_URL=sqlite:///C:/…/fresh.db SHIFA_DEV_LOGIN=1 python -m uvicorn app.main:app --port 8765` | PASSED. `GET /health` → `{"status":"ok"}`; `POST /auth/dev-login` returned a token (not printed) and user; `GET /auth/me` without token → 401; patient token on `/intakes/x/doctor-report` and `/audit` → 403 `DOCTOR_ONLY`; `/docs` served | few seconds |
| 14 | DB "migration" | (no separate command) | PASSED by start-up: `app.main` → `create_app()` → `db.make_engine()` runs `metadata.create_all` + the append-only triggers. Result: 7 tables (`answer_events, audit_log, context_events, doctor_actions, intakes, sessions, users`) and 8 triggers on a fresh SQLite file | — |
| 15 | PostgreSQL | CI job `server-postgres` only | NOT RUN LOCALLY (no Docker or PostgreSQL on this machine). CI result for the last run (16:18 UTC): green (`gh run view 38596899607 --json jobs`) | — |
| 16 | Expo app on device/emulator | `npx expo start` | NOT RUN (needs device). No phone or emulator test was done in this pack | — |
| 17 | Docker image / EAS APK | `docker build -f server/Dockerfile .`, `eas build` | NOT RUN (no Docker; EAS needs an account token) | — |
| 18 | `npx expo-doctor`, `npm audit` details | — | NOT RUN | — |

## Failures, undocumented steps, caveats

- No test or build step failed in the fresh clone.
- **There is no migration tool.** No Alembic, no `migrations/` folder. The schema is created at start-up with `metadata.create_all`; one in-code `ALTER TABLE context_events ADD COLUMN answer_seq_before` is applied when the column is missing (`server/app/db.py:147-155`). Dropping or changing a column on an existing database is not handled.
- `server/requirements.txt` is unpinned and mixes runtime and dev tools (`pytest`, `ruff`, `httpx`), so the Docker image installs test tools too (`server/Dockerfile` installs the same file).
- `docs/server-api.md:20-23` gives Windows-only commands (`.venv\Scripts\python`, `copy`). Linux/macOS equivalents are not documented.
- My first attempt to start the server failed only because I wrote the SQLite URL with a Git-Bash path (`sqlite:////c/Users/...`); it needs a drive-letter path (`C:/Users/...`). Not a project bug, but the `DATABASE_URL` format is not explained in `.env.example` beyond one PostgreSQL example.
- Node 22 is needed for `npm run test:storage` (CI comment in `ci.yml`: "Node 22 supplies the real SQLite test engine"); this is not stated in `mobile/package.json` (no `engines` field, no `.nvmrc`).
- Three jest suites contain `describe.skip` guards that skip when the 3D pack files are missing (`animationRig.test.ts:230`, `handBehindBack.test.ts:159`, `pick.test.ts:52`). The pack is committed, so none were skipped in this run (jest reported 0 skipped).
- The slowest suite is `handBehindBack.test.ts` (70 s on its own).
- `npm ci` prints deprecation and vulnerability warnings; they do not fail the install.
