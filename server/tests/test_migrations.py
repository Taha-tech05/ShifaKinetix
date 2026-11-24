"""Migrations must produce exactly the schema the server builds with create_all (the drift check)."""

import os
from pathlib import Path

import pytest
from alembic import command
from alembic.config import Config
from alembic.script import ScriptDirectory
from sqlalchemy import create_engine, inspect, text

from app import db

SERVER = Path(__file__).resolve().parents[1]


def alembic_config(url: str) -> Config:
    config = Config(str(SERVER / "alembic.ini"))
    config.set_main_option("script_location", str(SERVER / "migrations"))
    config.set_main_option("sqlalchemy.url", url.replace("%", "%%"))
    return config


def shape(engine) -> dict:
    """Everything about the schema that matters: columns, keys, indexes, foreign keys, triggers."""
    inspector = inspect(engine)
    out = {}
    for table in sorted(inspector.get_table_names()):
        if table == "alembic_version":
            continue
        out[table] = {
            "columns": [
                (c["name"], type(c["type"]).__name__, getattr(c["type"], "length", None), c["nullable"],
                 None if c.get("default") is None else str(c["default"]).strip("'\"()"))
                for c in inspector.get_columns(table)
            ],
            "primary_key": inspector.get_pk_constraint(table)["constrained_columns"],
            "unique": sorted(tuple(u["column_names"]) for u in inspector.get_unique_constraints(table)),
            "indexes": sorted((i["name"], tuple(i["column_names"]), bool(i["unique"])) for i in inspector.get_indexes(table)),
            "foreign_keys": sorted((tuple(f["constrained_columns"]), f["referred_table"], tuple(f["referred_columns"]))
                                   for f in inspector.get_foreign_keys(table)),
        }
    return out


def triggers(engine) -> set[str]:
    with engine.connect() as c:
        return {r[0] for r in c.execute(text("SELECT name FROM sqlite_master WHERE type = 'trigger'"))}


@pytest.fixture
def pair(tmp_path):
    """(migrated, built): the same schema made two ways."""
    migrated_url, built_url = f"sqlite:///{tmp_path / 'migrated.db'}", f"sqlite:///{tmp_path / 'built.db'}"
    command.upgrade(alembic_config(migrated_url), "head")
    built = db.make_engine(built_url)
    migrated = create_engine(migrated_url)
    yield migrated, built
    migrated.dispose()
    built.dispose()


def test_migrations_build_exactly_the_schema_the_server_builds(pair):
    migrated, built = pair
    assert shape(migrated) == shape(built)


def test_the_append_only_triggers_match_too(pair):
    migrated, built = pair
    assert triggers(migrated) == triggers(built) and len(triggers(built)) == 2 * len(db.APPEND_ONLY)


def test_every_table_in_the_code_is_covered_by_a_migration(pair):
    """Fails when someone adds a table or column in db.py without writing a migration."""
    migrated, _ = pair
    assert set(shape(migrated)) == set(db.metadata.tables)


def test_a_migrated_database_works_like_any_other(tmp_path):
    url = f"sqlite:///{tmp_path / 'm.db'}"
    command.upgrade(alembic_config(url), "head")
    engine = create_engine(url)
    with engine.begin() as c:
        c.execute(text("INSERT INTO users (id, role, display_name) VALUES ('u', 'patient', '')"))
        c.execute(text("INSERT INTO doctor_actions (intake_id, doctor_id, action) VALUES ('i', 'd', 'a')"))
    with pytest.raises(Exception, match="append-only"), engine.begin() as c:
        c.execute(text("DELETE FROM doctor_actions"))
    engine.dispose()


def test_there_is_exactly_one_head():
    heads = ScriptDirectory.from_config(alembic_config("sqlite://")).get_heads()
    assert len(heads) == 1


def test_an_existing_database_is_adopted_by_stamping_not_rebuilt(tmp_path):
    """A database the server already built with create_all is marked up to date, and upgrade then does nothing."""
    url = f"sqlite:///{tmp_path / 'old.db'}"
    engine = db.make_engine(url)
    with engine.begin() as c:
        c.execute(text("INSERT INTO users (id, role, display_name) VALUES ('keep', 'patient', '')"))
    config = alembic_config(url)
    command.stamp(config, "head")
    command.upgrade(config, "head")  # would fail with "table already exists" if it tried to rebuild
    with engine.connect() as c:
        assert c.execute(text("SELECT COUNT(*) FROM users WHERE id = 'keep'")).scalar() == 1
        assert c.execute(text("SELECT version_num FROM alembic_version")).scalar() == ScriptDirectory.from_config(config).get_current_head()
    engine.dispose()


def test_upgrade_is_safe_to_run_twice(tmp_path):
    config = alembic_config(f"sqlite:///{tmp_path / 'twice.db'}")
    command.upgrade(config, "head")
    command.upgrade(config, "head")


@pytest.mark.skipif(not os.environ.get("MIGRATION_TEST_DATABASE_URL"),
                    reason="set MIGRATION_TEST_DATABASE_URL to an EMPTY PostgreSQL database to run this by hand")
def test_postgres_migration_builds_the_same_tables():
    """Manual check (not run in CI): upgrade an empty PostgreSQL database and compare table names and triggers."""
    url = os.environ["MIGRATION_TEST_DATABASE_URL"]
    command.upgrade(alembic_config(url), "head")
    engine = create_engine(url)
    with engine.connect() as c:
        names = set(inspect(engine).get_table_names()) - {"alembic_version"}
        found = {r[0] for r in c.execute(text("SELECT tgname FROM pg_trigger WHERE NOT tgisinternal"))}
    engine.dispose()
    assert names == set(db.metadata.tables)
    assert {f"{t}_append_only" for t in db.APPEND_ONLY} <= found


def test_the_new_history_tables_are_append_only_after_migrating_and_no_free_text_table_exists(tmp_path):
    url = f"sqlite:///{tmp_path / 'n.db'}"
    command.upgrade(alembic_config(url), "head")
    engine = create_engine(url)
    with engine.begin() as c:
        c.execute(text("INSERT INTO users (id, role, display_name) VALUES ('u', 'patient', '')"))
        c.execute(text("INSERT INTO intakes (id, patient_id, content_version) VALUES ('i', 'u', 'v')"))
        c.execute(text("INSERT INTO chat_messages (intake_id, role, kind, text) VALUES ('i', 'patient', 'message', 'hi')"))
        c.execute(text(
            "INSERT INTO answer_matches (id, intake_id, question_id, text_sha256, text_length, lang, confidence, "
            "needs_confirm, red_flag_hit, result, reason, model) VALUES (1, 'i', 'q', 'h', 2, 'en', 0, 0, 0, "
            "'unknown', 'r', 'none')"))
    for statement in ("DELETE FROM chat_messages", "UPDATE answer_matches SET lang = 'ur'"):
        with pytest.raises(Exception, match="append-only"), engine.begin() as c:
            c.execute(text(statement))
    assert "free_text_store" not in inspect(engine).get_table_names()  # the server keeps no copy of write-in words
    engine.dispose()


def test_migration_0005_deletes_the_old_table_and_its_words(tmp_path):
    url = f"sqlite:///{tmp_path / 'm5.db'}"
    config = alembic_config(url)
    command.upgrade(config, "0004")
    engine = create_engine(url)
    with engine.begin() as c:
        c.execute(text("INSERT INTO users (id, role, display_name) VALUES ('u', 'patient', '')"))
        c.execute(text("INSERT INTO intakes (id, patient_id, content_version) VALUES ('i', 'u', 'v')"))
        c.execute(text(
            "INSERT INTO answer_matches (id, intake_id, question_id, text_sha256, text_length, lang, confidence, "
            "needs_confirm, red_flag_hit, result, reason, model) VALUES (1, 'i', 'q', 'h', 2, 'en', 0, 0, 0, "
            "'unknown', 'r', 'none')"))
        c.execute(text("INSERT INTO free_text_store (match_id, text, expires_at) VALUES (1, 'x', '2030-01-01')"))
    command.upgrade(config, "head")
    assert "free_text_store" not in inspect(engine).get_table_names()
    with engine.connect() as c:
        assert c.execute(text("SELECT COUNT(*) FROM answer_matches")).scalar() == 1  # the audit row stays
    command.downgrade(config, "0004")
    with engine.connect() as c:
        assert c.execute(text("SELECT COUNT(*) FROM free_text_store")).scalar() == 0  # back, empty: the words are gone for good
    engine.dispose()
