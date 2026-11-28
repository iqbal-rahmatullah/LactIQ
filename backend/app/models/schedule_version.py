from datetime import datetime
from typing import Any

from sqlalchemy import CheckConstraint, ForeignKey, Index, text
from sqlalchemy.dialects.postgresql import JSONB
from sqlalchemy.orm import Mapped, mapped_column

from app.db.base import Base


class ScheduleVersion(Base):
    """Satu versi jadwal kampanye seminggu (#11, #40). TIDAK DIPAKAI LAGI.

    Penjadwal kampanye lama (`/api/schedules`) sudah dihapus; jadwal sekarang = `ScheduleRun`
    (`app/models/schedule.py`). Model ini hanya menjaga skema sama dengan migrasi: tabelnya masih
    berisi versi lama dan baru dibuang lewat migrasi tersendiri kalau owner setuju datanya dihapus.
    """

    __tablename__ = "schedule_version"
    __table_args__ = (
        CheckConstraint("status IN ('usulan', 'berlaku', 'arsip')", name="status"),
        CheckConstraint("source IN ('penjadwal', 'manual')", name="source"),
        Index(
            "uq_schedule_version_berlaku",
            "week",
            unique=True,
            postgresql_where=text("status = 'berlaku'"),
        ),
    )

    id: Mapped[int] = mapped_column(primary_key=True)
    week: Mapped[int] = mapped_column(index=True)
    status: Mapped[str]
    source: Mapped[str]
    # Versi berlaku saat usulan dibuat; usulan basi kalau induknya bukan lagi versi berlaku.
    parent_id: Mapped[int | None] = mapped_column(ForeignKey("schedule_version.id"))
    created_at: Mapped[datetime]
    approved_at: Mapped[datetime | None]
    horizon_start: Mapped[datetime]
    problem: Mapped[dict[str, Any]] = mapped_column(JSONB)
    campaigns: Mapped[list[dict[str, Any]]] = mapped_column(JSONB)
    result: Mapped[dict[str, Any]] = mapped_column(JSONB)
