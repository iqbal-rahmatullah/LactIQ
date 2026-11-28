"""neraca: isi tangki simpan dalam setara susu segar

Revision ID: b3f9c1d2e4a6
Revises: a5bae4a53507
Create Date: 2026-11-28 12:00:00.000000

"""

from collections.abc import Sequence

import sqlalchemy as sa

from alembic import op

revision: str = "b3f9c1d2e4a6"
down_revision: str | Sequence[str] | None = "a5bae4a53507"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    """Kosong (NULL) sampai log diimpor ulang (`scripts.import_neraca`)."""
    op.add_column("neraca_day", sa.Column("sfp_milk_l", sa.Double(), nullable=True))


def downgrade() -> None:
    op.drop_column("neraca_day", "sfp_milk_l")
