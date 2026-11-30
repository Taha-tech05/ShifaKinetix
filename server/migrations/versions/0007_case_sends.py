"""Safe and unclear assessments a patient sent to a doctor (docs/pending.md SD-3). Separate from the thread status.

Revision ID: 0007
Revises: 0006
"""

import sqlalchemy as sa
from alembic import op

revision = "0007"
down_revision = "0006"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.create_table(
        "case_sends",
        sa.Column("intake_id", sa.String(200), sa.ForeignKey("intakes.id"), primary_key=True),
        sa.Column("patient_id", sa.String(100), sa.ForeignKey("users.id"), nullable=False),
        sa.Column("sent_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("replied_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("replied_by", sa.String(100), nullable=True),
    )


def downgrade() -> None:
    """Destructive: drops which cases were sent. The messages themselves stay in chat_messages. Throw-away databases only."""
    op.drop_table("case_sends")
