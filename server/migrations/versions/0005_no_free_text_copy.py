"""The server keeps no copy of a patient's write-in words: drop free_text_store.

The audit row of a match already holds only the SHA-256 and the length. The second table that held the words (with a
retention date) goes, and with it any words already stored: they cannot be recovered. That is the point.

Revision ID: 0005
Revises: 0004
"""

import sqlalchemy as sa
from alembic import op

revision = "0005"
down_revision = "0004"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.drop_table("free_text_store")


def downgrade() -> None:
    """Brings back the EMPTY table (the deleted words are gone for good). Throw-away databases only."""
    op.create_table(
        "free_text_store",
        sa.Column("match_id", sa.Integer, sa.ForeignKey("answer_matches.id"), primary_key=True),
        sa.Column("text", sa.Text, nullable=False),
        sa.Column("expires_at", sa.DateTime(timezone=True), nullable=False),
    )
