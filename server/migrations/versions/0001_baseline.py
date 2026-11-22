"""Baseline: the schema as it stands when migrations were introduced.

Seven tables and the append-only triggers on four of them. A database that the server built with create_all
before migrations existed already has exactly this; mark it with `alembic stamp head` instead of running this.

Revision ID: 0001
Revises:
"""

import sqlalchemy as sa
from alembic import op

revision = "0001"
down_revision = None
branch_labels = None
depends_on = None

# History tables: a trigger rejects UPDATE and DELETE, so what a patient said and what the gate decided cannot
# be rewritten. A migration is a frozen snapshot, so this list is spelled out here, not imported from app.db.
APPEND_ONLY = ("audit_log", "answer_events", "context_events", "doctor_actions")


def append_only_sql(dialect: str, tables: tuple[str, ...]) -> list[str]:
    """Statements that make each table append-only. Copy this helper into any later migration that adds one."""
    if dialect == "sqlite":
        return [
            f"CREATE TRIGGER IF NOT EXISTS {t}_no_{op_name.lower()} BEFORE {op_name} ON {t} "
            f"BEGIN SELECT RAISE(ABORT, '{t} is append-only'); END"
            for t in tables for op_name in ("UPDATE", "DELETE")
        ]
    statements = [
        ("CREATE OR REPLACE FUNCTION shifa_append_only() RETURNS trigger AS $$ "
         "BEGIN RAISE EXCEPTION '% is append-only', TG_TABLE_NAME; END; $$ LANGUAGE plpgsql"),
    ]
    for t in tables:
        statements += [
            f"DROP TRIGGER IF EXISTS {t}_append_only ON {t}",
            (f"CREATE TRIGGER {t}_append_only BEFORE UPDATE OR DELETE ON {t} "
             "FOR EACH ROW EXECUTE FUNCTION shifa_append_only()"),
            f"DROP TRIGGER IF EXISTS {t}_no_truncate ON {t}",
            (f"CREATE TRIGGER {t}_no_truncate BEFORE TRUNCATE ON {t} "
             "FOR EACH STATEMENT EXECUTE FUNCTION shifa_append_only()"),
        ]
    return statements


def _now() -> sa.sql.elements.ColumnElement:
    return sa.func.now()


def upgrade() -> None:
    op.create_table(
        "users",
        sa.Column("id", sa.String(100), primary_key=True),
        sa.Column("role", sa.String(20), nullable=False),
        sa.Column("display_name", sa.String(200), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False, server_default=_now()),
    )
    op.create_table(
        "sessions",
        sa.Column("token_hash", sa.String(64), primary_key=True),
        sa.Column("user_id", sa.String(100), sa.ForeignKey("users.id"), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False, server_default=_now()),
        sa.Column("expires_at", sa.DateTime(timezone=True), nullable=False),
    )
    op.create_table(
        "intakes",
        sa.Column("id", sa.String(200), primary_key=True),
        sa.Column("patient_id", sa.String(100), sa.ForeignKey("users.id"), nullable=False),
        sa.Column("content_version", sa.String(100), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False, server_default=_now()),
    )
    op.create_table(
        "answer_events",
        sa.Column("seq", sa.Integer, primary_key=True, autoincrement=True),
        sa.Column("idempotency_key", sa.String(200), nullable=False),
        sa.Column("intake_id", sa.String(200), sa.ForeignKey("intakes.id"), nullable=False),
        sa.Column("question_id", sa.String(200), nullable=False),
        sa.Column("answer_json", sa.Text, nullable=False),
        sa.Column("content_version", sa.String(100), nullable=False),
        sa.Column("request_hash", sa.String(64), nullable=False),
        sa.Column("received_at", sa.DateTime(timezone=True), nullable=False, server_default=_now()),
        sa.UniqueConstraint("idempotency_key"),
    )
    op.create_index("ix_answer_events_intake_id", "answer_events", ["intake_id"])
    op.create_table(
        "context_events",
        sa.Column("seq", sa.Integer, primary_key=True, autoincrement=True),
        sa.Column("idempotency_key", sa.String(200), nullable=False),
        sa.Column("intake_id", sa.String(200), sa.ForeignKey("intakes.id"), nullable=False),
        sa.Column("context_json", sa.Text, nullable=False),
        sa.Column("answer_seq_before", sa.Integer, nullable=False, server_default="0"),
        sa.Column("content_version", sa.String(100), nullable=False),
        sa.Column("request_hash", sa.String(64), nullable=False),
        sa.Column("received_at", sa.DateTime(timezone=True), nullable=False, server_default=_now()),
        sa.UniqueConstraint("idempotency_key"),
    )
    op.create_index("ix_context_events_intake_id", "context_events", ["intake_id"])
    op.create_table(
        "audit_log",
        sa.Column("id", sa.Integer, primary_key=True, autoincrement=True),
        sa.Column("intake_id", sa.String(200), nullable=False),
        sa.Column("ts", sa.DateTime(timezone=True), nullable=False, server_default=_now()),
        sa.Column("cause", sa.String(50), nullable=False),
        sa.Column("verdict", sa.String(20), nullable=False),
        sa.Column("fired_rules_json", sa.Text, nullable=False),
        sa.Column("matched_answers_json", sa.Text, nullable=False),
        sa.Column("rule_version", sa.String(100), nullable=False),
    )
    op.create_index("ix_audit_log_intake_id", "audit_log", ["intake_id"])
    op.create_table(
        "doctor_actions",
        sa.Column("id", sa.Integer, primary_key=True, autoincrement=True),
        sa.Column("intake_id", sa.String(200), nullable=False),
        sa.Column("doctor_id", sa.String(100), nullable=False),
        sa.Column("action", sa.String(50), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False, server_default=_now()),
    )
    op.create_index("ix_doctor_actions_intake_id", "doctor_actions", ["intake_id"])

    for statement in append_only_sql(op.get_bind().dialect.name, APPEND_ONLY):
        op.execute(statement)


def downgrade() -> None:
    """Destructive: drops every table. Only for throw-away databases."""
    for table in ("doctor_actions", "audit_log", "context_events", "answer_events", "intakes", "sessions", "users"):
        op.drop_table(table)
