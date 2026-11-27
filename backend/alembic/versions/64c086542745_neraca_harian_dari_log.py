"""neraca harian per tahap dari log pabrik 01/02/03

Revision ID: 64c086542745
Revises: c810008ebe9d
Create Date: 2026-11-28 01:12:26.870518

"""

from collections.abc import Sequence

import sqlalchemy as sa

from alembic import op

revision: str = "64c086542745"
down_revision: str | Sequence[str] | None = "c810008ebe9d"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.create_table(
        "neraca_day",
        sa.Column("day", sa.Date(), nullable=False),
        sa.Column("trucks", sa.Integer(), nullable=False),
        sa.Column("received_l", sa.Double(), nullable=False),
        sa.Column("sfp_in_l", sa.Double(), nullable=False),
        sa.Column("sterilized_l", sa.Double(), nullable=False),
        sa.Column("filled_l", sa.Double(), nullable=False),
        sa.Column("good_l", sa.Double(), nullable=False),
        sa.Column("reject_l", sa.Double(), nullable=False),
        sa.Column("sample_l", sa.Double(), nullable=False),
        sa.Column("good_packs", sa.Integer(), nullable=False),
        sa.Column("complete", sa.Boolean(), nullable=False),
        sa.PrimaryKeyConstraint("day", name=op.f("pk_neraca_day")),
    )


def downgrade() -> None:
    op.drop_table("neraca_day")
