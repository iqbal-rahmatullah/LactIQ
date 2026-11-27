"""hari H 10 tombol: bay pesanan, degasser, timbang keluar

Revision ID: b7c2e4a1d9f0
Revises: 91b1a5915f91
Create Date: 2026-11-27 17:40:00

"""

from collections.abc import Sequence

import sqlalchemy as sa

from alembic import op

revision: str = "b7c2e4a1d9f0"
down_revision: str | Sequence[str] | None = "91b1a5915f91"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None

COLUMNS = [
    ("reserved_bay_id", sa.String()),
    ("degassing_id", sa.String()),
    ("weigh_out_time", sa.DateTime(timezone=True)),
    ("tare_weight_kg", sa.Double()),
    ("received_volume_l", sa.Double()),
]


def upgrade() -> None:
    for name, kind in COLUMNS:
        op.add_column("truck_trip", sa.Column(name, kind, nullable=True))


def downgrade() -> None:
    for name, _ in reversed(COLUMNS):
        op.drop_column("truck_trip", name)
