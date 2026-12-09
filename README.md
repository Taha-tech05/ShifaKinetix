# ShifaKinetix

[![CI](https://github.com/Taha-tech05/ShifaKinetix/actions/workflows/ci.yml/badge.svg)](https://github.com/Taha-tech05/ShifaKinetix/actions/workflows/ci.yml)

ShifaKinetix is a university final-year project: a mobile app for musculoskeletal (muscle and joint) pain triage. The patient points to the pain on a 3D body, answers fixed safety questions, and a rule-based safety gate decides whether they should see a doctor. If it is safe, further questions and movement checks narrow down which muscles may be involved. A doctor can review a structured report and reply.

> **Demo only, not for real patients.** This is not a medical device and must not be used for diagnosis or treatment. Clinical content (questions, rules, thresholds, condition lists) is draft, awaiting clinician review.

## What it does

- **Safety gate first.** Deterministic rules, no AI, written in TypeScript (phone, works offline) and Python (server). A parity check compares the two.
- **13 body regions** with their own safety questions. Guided movements cover the shoulder, knee, ankle and lower back only.
- **3D body** (male and female) for pointing at the pain and showing movements.
- **Patient AI chat** after a safe, routine result, with an output filter. AI content is labelled as not a diagnosis.
- **Doctor side:** ranked differential (ranked by code, doctor only), quoted reference text (RAG, optional), and a message thread.
- **Accounts:** patient, doctor and physiotherapist (in development, no data access). The server decides the role.
- **Languages:** English, Urdu and Roman Urdu screens. Typed input is English only.

## How it works

Region selection, optional pain trace and description, safety questions, safety gate, then (only if safe) narrowing and movements, report, and optional AI chat or doctor.

| Part | Technology |
|---|---|
| Mobile app | Expo SDK 58, React Native, TypeScript, three.js, SQLite |
| Server | Python 3.11, FastAPI, LangGraph; SQLite locally, PostgreSQL in CI |
| Language model | Groq (optional; there is a code fallback and a mock mode) |
| Reference search | Keyword index by default, pgvector optional |

## Repository layout

| Folder | Contents |
|---|---|
| `mobile/` | Expo app |
| `server/` | FastAPI server |
| `shared/` | Data formats, gate rules, questions and test cases used by both sides |
| `scripts/` | Parity checks and content builders |
| `docs/` | Contracts, reviews and guides |

## Setup

Commands are for Windows PowerShell.

### Requirements

- Git
- Python 3.11
- Node.js 22
- A phone with Expo Go (a version that supports SDK 58), or an Android emulator
- Docker Desktop, only for PostgreSQL or pgvector

```powershell
git clone https://github.com/Taha-tech05/ShifaKinetix.git
cd ShifaKinetix
git checkout develop
```

### 1. Server

```powershell
cd server
python -m venv .venv
.venv\Scripts\python -m pip install -r requirements.txt
Copy-Item .env.example .env
.venv\Scripts\python -m uvicorn app.main:app --reload --host 0.0.0.0 --port 8000
```

Check `http://localhost:8000/health`. It should show `{"status":"ok"}`.

Useful settings in `server/.env` (all explained in [.env.example](server/.env.example); never commit `.env`):

| Setting | Use |
|---|---|
| `GROQ_API_KEY` | Real language model. Empty: code and templates are used instead |
| `SHIFA_LLM=mock` | Stand-in model, no key or network needed |
| `DATABASE_URL` | Empty: local SQLite file |
| `DOCTOR_INVITE_CODE` | Needed to sign up as a doctor (at least 12 characters) |
| `SHIFA_DEMO_DOCTORS` | Doctors a patient can choose from |
| `SHIFA_AI_DRAFT=1` | AI draft wording for doctors |
| `RAG_CHUNKS_PATH` | Local reference text file for the doctor report |

Optional demo cases (fake data), in a second terminal:

```powershell
cd server
.venv\Scripts\python -m app.seed_cases
```

### 2. Mobile app

```powershell
cd mobile
npm ci
.\scripts\start-demo.ps1 -ApiUrl http://<laptop-ip>:8000
```

Find `<laptop-ip>` with `ipconfig`. The phone and laptop must be on the same Wi-Fi; allow Python through Windows Firewall on private networks if asked. Then scan the QR code with Expo Go.

The demo script stops if `mobile/` holds a `.env` file. For normal development use `npm start`.

To build an APK, see [docs/demo-apk.md](docs/demo-apk.md).

### 3. PostgreSQL (optional)

```powershell
docker compose up -d db
```

It listens on `127.0.0.1:5433`. Set this in `server/.env`, then create the tables:

```
DATABASE_URL=postgresql+psycopg://postgres:postgres@127.0.0.1:5433/shifakinetix
```

```powershell
cd server
.venv\Scripts\alembic upgrade head
```

### 4. Reference text for the doctor report (optional)

The reference files are not in the repository (licence limits). Without them the report simply has no quoted evidence. Build them with [docs/rag-corpora.md](docs/rag-corpora.md); for the vector store see [docs/rag-pgvector.md](docs/rag-pgvector.md).

## Tests

```powershell
# in mobile/
npm test
npm run test:storage
npm run typecheck
npm run lint

# in server/
.venv\Scripts\python -m pytest -q
ruff check .

# in the repository root, with the server environment
server\.venv\Scripts\python scripts\check_gate_parity.py
server\.venv\Scripts\python scripts\check_app_signal_parity.py
server\.venv\Scripts\python scripts\check_mobile_sync.py
```

## Known limits

- No clinician has validated the content, and clinical accuracy has not been measured.
- Urdu and Roman Urdu text awaits native review.
- The female model is a schematic reshaping of the male model, not validated anatomy.

## Documentation

- [Safety gate contract](docs/gate-contract.md)
- [Server API](docs/server-api.md)
- [Data formats](shared/formats.md)
- [3D model](docs/3d-model.md)
- [Pending work](docs/pending.md)

## Team

| Person | GitHub | Main areas |
|---|---|---|
| A | @Zaid2004fast | Safety flow, questions, offline storage, tests |
| B | @Taha-tech05 | Mobile app, 3D body and movements |
| C | @SaudurRahman997 | Server, reasoning, agent |

## How to contribute

- Branch naming: `feature/<person>-<task>`.
- Open pull requests into `develop`.
- Every PR needs one approval from a different person, and CI must pass.
- Commit prefixes: `feat:`, `fix:`, `test:`, `docs:`, `ci:`, `chore:`.

See [docs/team-workflow.md](docs/team-workflow.md).

## Credits

The 3D body in the app is a simplified (decimated, merged, quantized) version of a model, shared under the same licence. Details: [docs/3d-model.md](docs/3d-model.md).

This work is based on "Myology" (https://sketchfab.com/3d-models/myology-31b40fd809b14665b93773936d67c52c) by Z-Anatomy (https://sketchfab.com/Z-Anatomy) licensed under CC-BY-SA-4.0 (http://creativecommons.org/licenses/by-sa/4.0/)
