"""Chat, doctor thread, follow-up check-in and write-in matcher tables.

Six tables, and the append-only triggers on five of them (free_text_store stays deletable on purpose: it holds the
patient's raw write-ins and is purged on schedule).

Revision ID: 0002
Revises: 0001
"""

import sqlalchemy as sa
from alembic import op

revision = "0002"
down_revision = "0001"
branch_labels = None
depends_on = None

# A migration is a frozen snapshot, so this list is spelled out here, not imported from app.db.
APPEND_ONLY = ("chat_messages", "reply_drafts", "check_ins", "answer_matches", "answer_match_confirmations")


def append_only_sql(dialect: str, tables: tuple[str, ...]) -> list[str]:
    """Statements that make each table append-only (same as 0001)."""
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
        "threads",
        sa.Column("intake_id", sa.String(200), sa.ForeignKey("intakes.id"), primary_key=True),
        sa.Column("patient_id", sa.String(100), sa.ForeignKey("users.id"), nullable=False),
        sa.Column("status", sa.String(20), nullable=False),
        sa.Column("escalated_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("escalation_json", sa.Text, nullable=True),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False, server_default=_now()),
    )
    op.create_table(
        "chat_messages",
        sa.Column("id", sa.Integer, primary_key=True, autoincrement=True),
        sa.Column("intake_id", sa.String(200), sa.ForeignKey("intakes.id"), nullable=False),
        sa.Column("role", sa.String(20), nullable=False),
        sa.Column("kind", sa.String(20), nullable=False),
        sa.Column("text", sa.Text, nullable=False),
        sa.Column("meta_json", sa.Text, nullable=False, server_default="{}"),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False, server_default=_now()),
    )
    op.create_index("ix_chat_messages_intake_id", "chat_messages", ["intake_id"])
    op.create_table(
        "reply_drafts",
        sa.Column("id", sa.Integer, primary_key=True, autoincrement=True),
        sa.Column("intake_id", sa.String(200), sa.ForeignKey("intakes.id"), nullable=False),
        sa.Column("version", sa.Integer, nullable=False),
        sa.Column("author", sa.String(100), nullable=False),
        sa.Column("status", sa.String(20), nullable=False),
        sa.Column("soap_json", sa.Text, nullable=False),
        sa.Column("reply_text", sa.Text, nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False, server_default=_now()),
        sa.UniqueConstraint("intake_id", "version", name="reply_drafts_version"),
    )
    op.create_index("ix_reply_drafts_intake_id", "reply_drafts", ["intake_id"])
    op.create_table(
        "check_ins",
        sa.Column("id", sa.Integer, primary_key=True, autoincrement=True),
        sa.Column("intake_id", sa.String(200), sa.ForeignKey("intakes.id"), nullable=False),
        sa.Column("client_id", sa.String(100), nullable=False),
        sa.Column("status", sa.String(10), nullable=False),
        sa.Column("note", sa.Text, nullable=False, server_default=""),
        sa.Column("request_hash", sa.String(64), nullable=False),
        sa.Column("gate_verdict", sa.String(20), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False, server_default=_now()),
        sa.UniqueConstraint("intake_id", "client_id", name="check_ins_client_id"),
    )
    op.create_index("ix_check_ins_intake_id", "check_ins", ["intake_id"])
    op.create_table(
        "answer_matches",
        sa.Column("id", sa.Integer, primary_key=True, autoincrement=True),
        sa.Column("intake_id", sa.String(200), sa.ForeignKey("intakes.id"), nullable=False),
        sa.Column("question_id", sa.String(200), nullable=False),
        sa.Column("text_sha256", sa.String(64), nullable=False),
        sa.Column("text_length", sa.Integer, nullable=False),
        sa.Column("lang", sa.String(10), nullable=False),
        sa.Column("option_id", sa.String(100), nullable=True),
        sa.Column("confidence", sa.Float, nullable=False),
        sa.Column("needs_confirm", sa.Boolean, nullable=False),
        sa.Column("red_flag_hit", sa.Boolean, nullable=False),
        sa.Column("result", sa.String(10), nullable=False),
        sa.Column("reason", sa.String(60), nullable=False),
        sa.Column("model", sa.String(100), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False, server_default=_now()),
    )
    op.create_index("ix_answer_matches_intake_id", "answer_matches", ["intake_id"])
    op.create_table(
        "answer_match_confirmations",
        sa.Column("id", sa.Integer, primary_key=True, autoincrement=True),
        sa.Column("match_id", sa.Integer, sa.ForeignKey("answer_matches.id"), nullable=False, unique=True),
        sa.Column("intake_id", sa.String(200), nullable=False),
        sa.Column("confirmed", sa.Boolean, nullable=False),
        sa.Column("final_option_id", sa.String(100), nullable=True),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False, server_default=_now()),
    )
    op.create_index("ix_answer_match_confirmations_intake_id", "answer_match_confirmations", ["intake_id"])
    op.create_table(
        "free_text_store",
        sa.Column("match_id", sa.Integer, sa.ForeignKey("answer_matches.id"), primary_key=True),
        sa.Column("text", sa.Text, nullable=False),
        sa.Column("expires_at", sa.DateTime(timezone=True), nullable=False),
    )

    for statement in append_only_sql(op.get_bind().dialect.name, APPEND_ONLY):
        op.execute(statement)


def downgrade() -> None:
    """Destructive: drops these tables and their data. Only for throw-away databases."""
    for table in ("free_text_store", "answer_match_confirmations", "answer_matches", "check_ins", "reply_drafts",
                  "chat_messages", "threads"):
        op.drop_table(table)
