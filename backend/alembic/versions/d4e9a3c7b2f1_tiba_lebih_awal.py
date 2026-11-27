"""tiba lebih awal: perkiraan tiba sebelum tombol Tiba + keputusan Majukan

Revision ID: d4e9a3c7b2f1
Revises: c3d8f2b6a1e4
Create Date: 2026-11-27 18:40:00

"""

from collections.abc import Sequence

import sqlalchemy as sa

from alembic import op

revision: str = "d4e9a3c7b2f1"
down_revision: str | Sequence[str] | None = "c3d8f2b6a1e4"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    for name in ("expected_arrival_time", "advanced_at"):
        op.add_column("truck_trip", sa.Column(name, sa.DateTime(timezone=True), nullable=True))


def downgrade() -> None:
    for name in ("advanced_at", "expected_arrival_time"):
        op.drop_column("truck_trip", name)
