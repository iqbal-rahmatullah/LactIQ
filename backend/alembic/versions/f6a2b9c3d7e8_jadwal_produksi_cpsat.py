"""jadwal produksi CP-SAT: run (aktif/usulan), potongan, kampanye

Revision ID: f6a2b9c3d7e8
Revises: e5f1a2b3c4d5
Create Date: 2026-11-28 10:00:00

"""

from collections.abc import Sequence

import sqlalchemy as sa

from alembic import op

revision: str = "f6a2b9c3d7e8"
down_revision: str | Sequence[str] | None = "e5f1a2b3c4d5"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None

TS = sa.DateTime(timezone=True)


def upgrade() -> None:
    op.create_table(
        "schedule_run",
        sa.Column("id", sa.Integer(), nullable=False),
        sa.Column("week", sa.Integer(), nullable=False),
        sa.Column("week_start", TS, nullable=False),
        sa.Column("kind", sa.String(), nullable=False),
        sa.Column("status", sa.String(), nullable=False),
        sa.Column("reason", sa.String(), nullable=False),
        sa.Column("created_at", TS, nullable=False),
        sa.Column("locked_block", sa.Integer(), server_default="0", nullable=False),
        sa.Column("parent_id", sa.Integer(), nullable=True),
        sa.Column("summary", sa.JSON(), nullable=False),
        sa.Column("supply", sa.JSON(), nullable=False),
        sa.CheckConstraint(
            "kind IN ('generate', 'susun_ulang')", name=op.f("ck_schedule_run_kind")
        ),
        sa.CheckConstraint(
            "status IN ('aktif', 'usulan', 'ditolak', 'diganti')",
            name=op.f("ck_schedule_run_status"),
        ),
        sa.ForeignKeyConstraint(
            ["parent_id"], ["schedule_run.id"], name=op.f("fk_schedule_run_parent_id_schedule_run")
        ),
        sa.PrimaryKeyConstraint("id", name=op.f("pk_schedule_run")),
    )
    op.create_index(op.f("ix_schedule_run_week"), "schedule_run", ["week"])
    op.create_table(
        "schedule_item",
        sa.Column("id", sa.Integer(), nullable=False),
        sa.Column("run_id", sa.Integer(), nullable=False),
        sa.Column("chunk_key", sa.String(), nullable=False),
        sa.Column("seq", sa.Integer(), nullable=False),
        sa.Column("kind", sa.String(), nullable=False),
        sa.Column("block", sa.Integer(), nullable=False),
        sa.Column("sku_id", sa.String(), nullable=False),
        sa.Column("liquid_sku_id", sa.String(), nullable=False),
        sa.Column("line_id", sa.String(), nullable=False),
        sa.Column("sterilizer_id", sa.String(), nullable=False),
        sa.Column("aseptic_tank_id", sa.String(), nullable=False),
        sa.Column("filler_id", sa.String(), nullable=False),
        sa.Column("sfp_tank_id", sa.String(), nullable=False),
        sa.Column("campaign_no", sa.Integer(), nullable=False),
        sa.Column("packs", sa.Integer(), nullable=False),
        sa.Column("liters", sa.Double(), nullable=False),
        sa.Column("milk_l", sa.Double(), nullable=False),
        sa.Column("start", TS, nullable=False),
        sa.Column("end", TS, nullable=False),
        sa.Column("thermizer_start", TS, nullable=False),
        sa.Column("thermizer_end", TS, nullable=False),
        sa.Column("blend_start", TS, nullable=True),
        sa.Column("blend_end", TS, nullable=True),
        sa.ForeignKeyConstraint(
            ["run_id"],
            ["schedule_run.id"],
            name=op.f("fk_schedule_item_run_id_schedule_run"),
            ondelete="CASCADE",
        ),
        sa.PrimaryKeyConstraint("id", name=op.f("pk_schedule_item")),
    )
    op.create_index(op.f("ix_schedule_item_run_id"), "schedule_item", ["run_id"])
    op.create_table(
        "schedule_campaign",
        sa.Column("id", sa.Integer(), nullable=False),
        sa.Column("run_id", sa.Integer(), nullable=False),
        sa.Column("campaign_no", sa.Integer(), nullable=False),
        sa.Column("block", sa.Integer(), nullable=False),
        sa.Column("line_id", sa.String(), nullable=False),
        sa.Column("sterilizer_id", sa.String(), nullable=False),
        sa.Column("aseptic_tank_id", sa.String(), nullable=False),
        sa.Column("liquid_sku_id", sa.String(), nullable=False),
        sa.Column("start", TS, nullable=False),
        sa.Column("end", TS, nullable=False),
        sa.Column("cip_end", TS, nullable=False),
        sa.ForeignKeyConstraint(
            ["run_id"],
            ["schedule_run.id"],
            name=op.f("fk_schedule_campaign_run_id_schedule_run"),
            ondelete="CASCADE",
        ),
        sa.PrimaryKeyConstraint("id", name=op.f("pk_schedule_campaign")),
    )
    op.create_index(op.f("ix_schedule_campaign_run_id"), "schedule_campaign", ["run_id"])


def downgrade() -> None:
    op.drop_index(op.f("ix_schedule_campaign_run_id"), table_name="schedule_campaign")
    op.drop_table("schedule_campaign")
    op.drop_index(op.f("ix_schedule_item_run_id"), table_name="schedule_item")
    op.drop_table("schedule_item")
    op.drop_index(op.f("ix_schedule_run_week"), table_name="schedule_run")
    op.drop_table("schedule_run")
