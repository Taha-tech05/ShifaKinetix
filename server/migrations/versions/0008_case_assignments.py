"""Which doctor a patient chose for a case, or that any available doctor may take it, and the danger-sign clocks (SD-4).

Revision ID: 0008
Revises: 0007
"""

import sqlalchemy as sa
from alembic import op

revision = "0008"
down_revision = "0007"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.create_table(
        "case_assignments",
        sa.Column("intake_id", sa.String(200), sa.ForeignKey("intakes.id"), primary_key=True),
        sa.Column("patient_id", sa.String(100), sa.ForeignKey("users.id"), nullable=False),
        sa.Column("choice", sa.String(10), nullable=False),
        sa.Column("doctor_id", sa.String(100), sa.ForeignKey("users.id"), nullable=True),
        sa.Column("chosen_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("assigned_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("clock_from", sa.DateTime(timezone=True), nullable=True),
        sa.Column("acknowledged_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("first_acknowledged_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("opened_to_all_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("opened_reason", sa.String(30), nullable=True),
    )
    op.create_table(
        "case_flags",
        sa.Column("id", sa.Integer(), primary_key=True, autoincrement=True),
        sa.Column("intake_id", sa.String(200), sa.ForeignKey("intakes.id"), nullable=False),
        sa.Column("flagged_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("rules_json", sa.Text(), nullable=False),
    )
    op.create_index("ix_case_flags_intake_id", "case_flags", ["intake_id"])


def downgrade() -> None:
    """Destructive: drops the choices, so every doctor could open every case again. Throw-away databases only."""
    op.drop_index("ix_case_flags_intake_id", table_name="case_flags")
    op.drop_table("case_flags")
    op.drop_table("case_assignments")
