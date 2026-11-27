"""keputusan susu kurang + hasil mundur per SKU (dipisah dari target asli)

Revision ID: e5f1a2b3c4d5
Revises: d4e9a3c7b2f1
Create Date: 2026-11-27 20:10:00

"""

from collections.abc import Sequence

import sqlalchemy as sa

from alembic import op

revision: str = "e5f1a2b3c4d5"
down_revision: str | Sequence[str] | None = "d4e9a3c7b2f1"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.create_table(
        "milk_decision",
        sa.Column("id", sa.Integer(), nullable=False),
        sa.Column("week", sa.Integer(), nullable=False),
        sa.Column("pilihan", sa.String(), nullable=False),
        sa.Column("decided_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("kekurangan_l", sa.Double(), nullable=False),
        sa.Column("penyebab", sa.String(), nullable=False),
        sa.Column("packs", sa.Integer(), nullable=False),
        sa.PrimaryKeyConstraint("id", name=op.f("pk_milk_decision")),
    )
    op.add_column("weekly_target", sa.Column("carried_from_week", sa.Integer(), nullable=True))
    op.add_column(
        "weekly_target",
        sa.Column("carried_packs", sa.Integer(), server_default="0", nullable=False),
    )
    op.add_column("weekly_target", sa.Column("decision_id", sa.Integer(), nullable=True))
    op.create_foreign_key(
        op.f("fk_weekly_target_decision_id_milk_decision"),
        "weekly_target",
        "milk_decision",
        ["decision_id"],
        ["id"],
    )


def downgrade() -> None:
    op.drop_constraint(
        op.f("fk_weekly_target_decision_id_milk_decision"), "weekly_target", type_="foreignkey"
    )
    for name in ("decision_id", "carried_packs", "carried_from_week"):
        op.drop_column("weekly_target", name)
    op.drop_table("milk_decision")
