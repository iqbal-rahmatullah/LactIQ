"""Gabung dua cabang migrasi: jadwal berangkat (bay) dan jadwal produksi CP-SAT.

Revision ID: a5bae4a53507
Revises: f6a7b8c9d0e1, a8d4e2f1c6b9
Create Date: 2026-11-28 05:30:02.246237

"""

from collections.abc import Sequence

revision: str = "a5bae4a53507"
down_revision: str | Sequence[str] | None = ("f6a7b8c9d0e1", "a8d4e2f1c6b9")
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    """Tidak mengubah skema: hanya menyatukan dua cabang migrasi."""


def downgrade() -> None:
    """Tidak mengubah skema."""
