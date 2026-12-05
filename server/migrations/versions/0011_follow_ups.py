"""Scheduled follow-up check-ins for a consultation.

Revision ID: 0011
Revises: 0010
"""

import sqlalchemy as sa
from alembic import op

revision = "0011"
down_revision = "0010"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.create_table(
        "follow_ups",
        sa.Column("intake_id", sa.String(200), sa.ForeignKey("intakes.id"), primary_key=True),
        sa.Column("due_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("hours", sa.Integer(), nullable=False),
        sa.Column("set_by", sa.String(100), sa.ForeignKey("users.id"), nullable=False),
        sa.Column("set_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("completed_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("completed_check_in", sa.String(100), nullable=True),
    )


def downgrade() -> None:
    """Destructive: drops the scheduled times. The check-ins themselves stay in check_ins. Throw-away databases only."""
    op.drop_table("follow_ups")
