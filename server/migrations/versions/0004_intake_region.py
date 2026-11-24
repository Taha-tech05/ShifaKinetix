"""The region an intake is judged under (the bank), set when the intake is created.

Every existing intake is a shoulder intake, so the column is not null with the default `shoulder`.

Revision ID: 0004
Revises: 0003
"""

import sqlalchemy as sa
from alembic import op

revision = "0004"
down_revision = "0003"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.add_column("intakes", sa.Column("region", sa.String(40), nullable=False, server_default="shoulder"))


def downgrade() -> None:
    """Drops the region of every intake: a non-shoulder intake would then be judged as a shoulder one. Throw-away databases only."""
    with op.batch_alter_table("intakes") as batch:
        batch.drop_column("region")
