"""master final mitra: aset, pipa, SKU jadi, aturan & batas

Revision ID: bf829b0a4d34
Revises: e5f1a2b3c4d5
Create Date: 2026-11-28 00:46:21.254217

"""

from collections.abc import Sequence

import sqlalchemy as sa
from sqlalchemy.dialects import postgresql

from alembic import op

revision: str = "bf829b0a4d34"
down_revision: str | Sequence[str] | None = "e5f1a2b3c4d5"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.create_table(
        "app_setting",
        sa.Column("key", sa.String(), nullable=False),
        sa.Column("value", postgresql.JSONB(astext_type=sa.Text()), nullable=False),
        sa.PrimaryKeyConstraint("key", name=op.f("pk_app_setting")),
    )
    op.create_table(
        "asset",
        sa.Column("asset_id", sa.String(), nullable=False),
        sa.Column("asset_type", sa.String(), nullable=False),
        sa.Column("asset_name", sa.String(), nullable=False),
        sa.Column("compatible_product_family", postgresql.ARRAY(sa.String()), nullable=False),
        sa.Column("capacity_l", sa.Double(), nullable=True),
        sa.Column("input_flow_lph", sa.Double(), nullable=True),
        sa.Column("output_flow_lph", sa.Double(), nullable=True),
        sa.Column("process_speed_lph", sa.Double(), nullable=True),
        sa.Column("holding_time_limit_hours", sa.Double(), nullable=True),
        sa.Column("cip_duration_minutes", sa.Integer(), nullable=True),
        sa.Column("speed_packph", sa.Integer(), nullable=True),
        sa.Column("source_aseptic_tank_id", sa.String(), nullable=True),
        sa.Column("allowed_sku_ids", postgresql.ARRAY(sa.String()), nullable=True),
        sa.Column("pack_size_codes", postgresql.ARRAY(sa.String()), nullable=True),
        sa.Column("max_parallel_transfers", sa.Integer(), nullable=True),
        sa.PrimaryKeyConstraint("asset_id", name=op.f("pk_asset")),
    )
    op.create_table(
        "finished_sku",
        sa.Column("finished_sku_id", sa.String(), nullable=False),
        sa.Column("liquid_sku_id", sa.String(), nullable=False),
        sa.Column("product_name", sa.String(), nullable=False),
        sa.Column("product_family", sa.String(), nullable=False),
        sa.Column("flavour", sa.String(), nullable=False),
        sa.Column("pack_size_code", sa.String(), nullable=False),
        sa.Column("pack_ml", sa.Integer(), nullable=False),
        sa.Column("market_variant", sa.String(), nullable=False),
        sa.Column("fresh_milk_fraction", sa.Double(), nullable=False),
        sa.Column("lines", postgresql.ARRAY(sa.String()), nullable=False),
        sa.PrimaryKeyConstraint("finished_sku_id", name=op.f("pk_finished_sku")),
    )
    op.create_table(
        "asset_connection",
        sa.Column("connection_id", sa.String(), nullable=False),
        sa.Column("source_asset_id", sa.String(), nullable=False),
        sa.Column("destination_asset_id", sa.String(), nullable=False),
        sa.Column("max_flow_lph", sa.Double(), nullable=True),
        sa.Column("flow_type", sa.String(), nullable=False),
        sa.ForeignKeyConstraint(
            ["destination_asset_id"],
            ["asset.asset_id"],
            name=op.f("fk_asset_connection_destination_asset_id_asset"),
            ondelete="CASCADE",
        ),
        sa.ForeignKeyConstraint(
            ["source_asset_id"],
            ["asset.asset_id"],
            name=op.f("fk_asset_connection_source_asset_id_asset"),
            ondelete="CASCADE",
        ),
        sa.PrimaryKeyConstraint("connection_id", name=op.f("pk_asset_connection")),
    )


def downgrade() -> None:
    op.drop_table("asset_connection")
    op.drop_table("finished_sku")
    op.drop_table("asset")
    op.drop_table("app_setting")
