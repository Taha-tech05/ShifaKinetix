"""Which assessments were started for early upload, and when they were finalized (docs/pending.md SD-6).

Revision ID: 0009
Revises: 0008
"""

import sqlalchemy as sa
from alembic import op

revision = "0009"
down_revision = "0008"
branch_labels = None
depends_on = None


def upgrade() -> None:
    # Existing intakes get no row: "not recorded", which is neither unfinished nor finished.
    op.create_table(
        "intake_progress",
        sa.Column("intake_id", sa.String(200), sa.ForeignKey("intakes.id"), primary_key=True),
        sa.Column("started_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("completed_at", sa.DateTime(timezone=True), nullable=True),
    )


def downgrade() -> None:
    """Destructive: an unfinished assessment could then be judged SAFE. Throw-away databases only."""
    op.drop_table("intake_progress")
