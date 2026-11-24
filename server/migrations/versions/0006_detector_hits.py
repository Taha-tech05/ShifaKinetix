"""Every phrase-detector hit, append-only (a hit is not an answer; see shared/formats.md version 3).

Revision ID: 0006
Revises: 0005
"""

import sqlalchemy as sa
from alembic import op

revision = "0006"
down_revision = "0005"
branch_labels = None
depends_on = None


def _now() -> sa.sql.elements.ColumnElement:
    return sa.func.now()


def upgrade() -> None:
    op.create_table(
        "detector_hits",
        sa.Column("id", sa.Integer, primary_key=True, autoincrement=True),
        sa.Column("intake_id", sa.String(200), sa.ForeignKey("intakes.id"), nullable=False),
        sa.Column("question_id", sa.String(200), nullable=False),
        sa.Column("source", sa.String(20), nullable=False),
        sa.Column("source_ref", sa.String(100), nullable=False),
        sa.Column("entry_id", sa.String(100), nullable=False),
        sa.Column("lang", sa.String(10), nullable=False),
        sa.Column("answer_seq_at_hit", sa.Integer, nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False, server_default=_now()),
    )
    op.create_index("ix_detector_hits_intake_id", "detector_hits", ["intake_id"])
    if op.get_bind().dialect.name == "sqlite":
        for operation in ("UPDATE", "DELETE"):
            op.execute(f"CREATE TRIGGER IF NOT EXISTS detector_hits_no_{operation.lower()} BEFORE {operation} ON detector_hits "
                       "BEGIN SELECT RAISE(ABORT, 'detector_hits is append-only'); END")
    else:
        op.execute("CREATE OR REPLACE FUNCTION shifa_append_only() RETURNS trigger AS $$ "
                   "BEGIN RAISE EXCEPTION '% is append-only', TG_TABLE_NAME; END; $$ LANGUAGE plpgsql")
        op.execute("DROP TRIGGER IF EXISTS detector_hits_append_only ON detector_hits")
        op.execute("CREATE TRIGGER detector_hits_append_only BEFORE UPDATE OR DELETE ON detector_hits "
                   "FOR EACH ROW EXECUTE FUNCTION shifa_append_only()")
        op.execute("DROP TRIGGER IF EXISTS detector_hits_no_truncate ON detector_hits")
        op.execute("CREATE TRIGGER detector_hits_no_truncate BEFORE TRUNCATE ON detector_hits "
                   "FOR EACH STATEMENT EXECUTE FUNCTION shifa_append_only()")


def downgrade() -> None:
    """Destructive: drops the record of every detector hit. Throw-away databases only."""
    op.drop_table("detector_hits")
