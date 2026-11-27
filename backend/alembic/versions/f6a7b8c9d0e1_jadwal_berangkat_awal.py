"""jadwal berangkat awal: jam berangkat sebelum dimundurkan supaya bay tidak bentrok

Revision ID: f6a7b8c9d0e1
Revises: 64c086542745
Create Date: 2026-11-28 10:00:00

"""

from collections.abc import Sequence

import sqlalchemy as sa

from alembic import op

revision: str = "f6a7b8c9d0e1"
down_revision: str | Sequence[str] | None = "64c086542745"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.add_column(
        "truck_trip",
        sa.Column("original_departure_time", sa.DateTime(timezone=True), nullable=True),
    )


def downgrade() -> None:
    op.drop_column("truck_trip", "original_departure_time")
