"""downtime aset: mesin/pipa berhenti untuk susun ulang jadwal

Revision ID: a8d4e2f1c6b9
Revises: f6a2b9c3d7e8
Create Date: 2026-11-28 14:00:00

"""

from collections.abc import Sequence

import sqlalchemy as sa

from alembic import op

revision: str = "a8d4e2f1c6b9"
down_revision: str | Sequence[str] | None = "f6a2b9c3d7e8"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None

TS = sa.DateTime(timezone=True)


def upgrade() -> None:
    op.create_table(
        "asset_downtime",
        sa.Column("id", sa.Integer(), nullable=False),
        sa.Column("week", sa.Integer(), nullable=False),
        sa.Column("asset_id", sa.String(), nullable=False),
        sa.Column("asset_type", sa.String(), nullable=False),
        sa.Column("reason", sa.String(), nullable=False),
        sa.Column("start", TS, nullable=False),
        sa.Column("end_estimate", TS, nullable=False),
        sa.Column("end_actual", TS, nullable=True),
        sa.Column("estimate_source", sa.String(), nullable=False),
        sa.Column("note", sa.String(), server_default="", nullable=False),
        sa.Column("created_at", TS, nullable=False),
        sa.Column("proposal_id", sa.Integer(), nullable=True),
        sa.ForeignKeyConstraint(
            ["proposal_id"],
            ["schedule_run.id"],
            name=op.f("fk_asset_downtime_proposal_id_schedule_run"),
        ),
        sa.PrimaryKeyConstraint("id", name=op.f("pk_asset_downtime")),
    )
    op.create_index(op.f("ix_asset_downtime_week"), "asset_downtime", ["week"], unique=False)


def downgrade() -> None:
    op.drop_index(op.f("ix_asset_downtime_week"), table_name="asset_downtime")
    op.drop_table("asset_downtime")
