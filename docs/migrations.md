# Database migrations and pinned dependencies

Draft. Demo only, not for real patients. Owner: Saud (server).

## Why

- **Migrations** change a real database in a controlled, reviewable, repeatable way. Until now the server built its
  tables with `create_all` and one hand-written `ALTER`, which cannot safely change a database that already holds
  patient data.
- **Pinned dependencies** mean everyone, CI and Docker install the same versions. Before this, CI installed
  whatever was newest on the day, so a green build could turn red with no change in the code.

## Migrations (Alembic)

Run from the `server` folder. The database is `DATABASE_URL`, as for the server, else the local SQLite file.

| Situation | Command |
|---|---|
| A new, empty database (production, staging) | `alembic upgrade head` |
| A database the server **already built** with `create_all` (your local `shifakinetix.db`, an existing deployment) | `alembic stamp head` once. It marks the database as up to date and changes nothing. Do **not** run `upgrade` on it first. |
| See where a database is | `alembic current` |
| Write a new migration | `alembic revision -m "what changes"`, then edit the file by hand |

`app/db.py` still uses `create_all` for development and tests, because it is fast and every test starts empty. The
migrations are for real databases. **A test keeps the two in step** (`tests/test_migrations.py`): it builds one
database with the migrations and one with `create_all` and compares tables, columns, indexes, foreign keys and the
append-only triggers. So **if you change `app/db.py` you must also write a migration, or that test fails.** The
failure message says what differs.

### Writing a migration
1. Change `app/db.py` (add the column or table).
2. `alembic revision -m "add check_ins"`, then fill `upgrade()` and `downgrade()` by hand. Use the file
   `migrations/versions/0001_baseline.py` as the model.
3. A new history table must be **append-only** like the audit log: add its name to `APPEND_ONLY` in `app/db.py`, and
   copy the `append_only_sql` helper from the baseline into your migration. A migration is a frozen snapshot, so
   copy the helper, do not import it from `app`.
4. Run `pytest tests/test_migrations.py`.

Keep the history one straight line (the tests require exactly one head). If two branches add a migration at the same
time, the second one to merge changes its `down_revision` to the first one's id.

### Not wired into deployment yet
The Dockerfile and the CI workflow are unchanged on purpose (they are shared). To use migrations in a deployment, run
`alembic upgrade head` before starting `uvicorn`. That is a separate, deliberate change.

### PostgreSQL
The baseline was written for both SQLite and PostgreSQL. The SQLite path is tested on every run. The PostgreSQL path is
a manual check, so CI is not affected: against an **empty** PostgreSQL database set
`MIGRATION_TEST_DATABASE_URL` and run `pytest tests/test_migrations.py`.

Downgrading the baseline drops every table. Use it only on throw-away databases.

## Dependencies

- `server/requirements.txt`: the direct dependencies, each pinned with `==`.
- `server/requirements.lock`: every package, direct and indirect, for a fully reproducible install
  (`pip install -r requirements.lock`).
- The pins are the versions CI resolves on **Python 3.11**, the version CI and Docker use. They were checked in a clean
  Python 3.11 environment built from the lock: `pip check`, ruff and the whole test suite pass.
- `tests/test_requirements_pinned.py` fails if a line in `requirements.txt` is not pinned or if the lock disagrees.

### Upgrading a dependency
1. Change its version in `requirements.txt`.
2. Resolve the full set for Python 3.11 and regenerate `requirements.lock`, for example:
   `pip install --dry-run --ignore-installed --report out.json --python-version 3.11 --platform manylinux2014_x86_64
   --platform any --only-binary=:all: --target tmp -r requirements.txt`, then write each `name==version` from the
   report into `requirements.lock`.
3. In a clean Python 3.11 environment: `pip install -r requirements.lock`, then `pip check`, `ruff check .`, `pytest -q`.
4. Open a PR.
