"""master truk tangki

Revision ID: c3d8f2b6a1e4
Revises: b7c2e4a1d9f0
Create Date: 2026-11-27 18:10:00

"""

from collections.abc import Sequence

import sqlalchemy as sa

from alembic import op

revision: str = "c3d8f2b6a1e4"
down_revision: str | Sequence[str] | None = "b7c2e4a1d9f0"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.create_table(
        "tanker",
        sa.Column("tanker_id", sa.String(), nullable=False),
        sa.Column("farm_id", sa.String(), nullable=False),
        sa.Column("plate_no", sa.String(), nullable=False),
        sa.PrimaryKeyConstraint("tanker_id", name=op.f("pk_tanker")),
    )


def downgrade() -> None:
    op.drop_table("tanker")
