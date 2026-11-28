"""selesai pompa: tangki susu mentah tujuan tiap truk

Revision ID: c5e8a1f4d7b2
Revises: b3f9c1d2e4a6
Create Date: 2026-11-28 14:00:00

"""

from collections.abc import Sequence

import sqlalchemy as sa

from alembic import op

revision: str = "c5e8a1f4d7b2"
down_revision: str | Sequence[str] | None = "b3f9c1d2e4a6"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    """Kosong = belum dicatat, atau lewat DG-02 (langsung ke thermizer)."""
    op.add_column("truck_trip", sa.Column("tank_id", sa.String(), nullable=True))


def downgrade() -> None:
    op.drop_column("truck_trip", "tank_id")
