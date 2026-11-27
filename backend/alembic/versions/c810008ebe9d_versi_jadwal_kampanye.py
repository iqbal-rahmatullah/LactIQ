"""versi jadwal kampanye: usulan / berlaku / arsip, satu berlaku per minggu

Revision ID: c810008ebe9d
Revises: bf829b0a4d34
Create Date: 2026-11-28 01:00:59.274666

"""

from collections.abc import Sequence

import sqlalchemy as sa
from sqlalchemy.dialects import postgresql

from alembic import op

revision: str = "c810008ebe9d"
down_revision: str | Sequence[str] | None = "bf829b0a4d34"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.create_table(
        "schedule_version",
        sa.Column("id", sa.Integer(), nullable=False),
        sa.Column("week", sa.Integer(), nullable=False),
        sa.Column("status", sa.String(), nullable=False),
        sa.Column("source", sa.String(), nullable=False),
        sa.Column("parent_id", sa.Integer(), nullable=True),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("approved_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("horizon_start", sa.DateTime(timezone=True), nullable=False),
        sa.Column("problem", postgresql.JSONB(astext_type=sa.Text()), nullable=False),
        sa.Column("campaigns", postgresql.JSONB(astext_type=sa.Text()), nullable=False),
        sa.Column("result", postgresql.JSONB(astext_type=sa.Text()), nullable=False),
        sa.CheckConstraint(
            "source IN ('penjadwal', 'manual')", name=op.f("ck_schedule_version_source")
        ),
        sa.CheckConstraint(
            "status IN ('usulan', 'berlaku', 'arsip')", name=op.f("ck_schedule_version_status")
        ),
        sa.ForeignKeyConstraint(
            ["parent_id"],
            ["schedule_version.id"],
            name=op.f("fk_schedule_version_parent_id_schedule_version"),
        ),
        sa.PrimaryKeyConstraint("id", name=op.f("pk_schedule_version")),
    )
    op.create_index(op.f("ix_schedule_version_week"), "schedule_version", ["week"], unique=False)
    op.create_index(
        "uq_schedule_version_berlaku",
        "schedule_version",
        ["week"],
        unique=True,
        postgresql_where=sa.text("status = 'berlaku'"),
    )


def downgrade() -> None:
    op.drop_index(
        "uq_schedule_version_berlaku",
        table_name="schedule_version",
        postgresql_where=sa.text("status = 'berlaku'"),
    )
    op.drop_index(op.f("ix_schedule_version_week"), table_name="schedule_version")
    op.drop_table("schedule_version")
