from datetime import datetime
from typing import Any

from sqlalchemy import JSON, CheckConstraint, ForeignKey
from sqlalchemy.orm import Mapped, mapped_column

from app.db.base import Base


class ScheduleRun(Base):
    """Satu hasil penjadwal untuk satu minggu: jadwal berlaku (`aktif`) atau `usulan` susun ulang.

    Jadwal berlaku hanya berganti saat usulan disetujui. `locked_block` = blok yang sudah dikunci
    (0 belum, 1 = Min–Rab, 2 = seminggu). `supply` = jam susu siap per truk saat jadwal disusun,
    dipakai untuk mendeteksi truk yang lebih lambat / lebih awal (case 3).
    """

    __tablename__ = "schedule_run"
    __table_args__ = (
        CheckConstraint("kind IN ('generate', 'susun_ulang')", name="kind"),
        CheckConstraint("status IN ('aktif', 'usulan', 'ditolak', 'diganti')", name="status"),
    )

    id: Mapped[int] = mapped_column(primary_key=True)
    week: Mapped[int] = mapped_column(index=True)
    week_start: Mapped[datetime]  # Minggu 06:00 WIB, disimpan UTC
    kind: Mapped[str]
    status: Mapped[str]
    reason: Mapped[str]
    created_at: Mapped[datetime]
    locked_block: Mapped[int] = mapped_column(default=0, server_default="0")
    parent_id: Mapped[int | None] = mapped_column(ForeignKey("schedule_run.id"))
    summary: Mapped[dict[str, Any]] = mapped_column(JSON)
    supply: Mapped[list[Any]] = mapped_column(JSON)


class ScheduleItem(Base):
    """Satu potongan terjadwal (≤ 1 isi tangki simpan) di satu filler."""

    __tablename__ = "schedule_item"

    id: Mapped[int] = mapped_column(primary_key=True)
    run_id: Mapped[int] = mapped_column(
        ForeignKey("schedule_run.id", ondelete="CASCADE"), index=True
    )
    chunk_key: Mapped[str]
    seq: Mapped[int]  # urutan tetap di dalam grup (jalur, produk cair)
    kind: Mapped[str]  # wajib | maju
    block: Mapped[int]
    sku_id: Mapped[str]
    liquid_sku_id: Mapped[str]
    line_id: Mapped[str]
    sterilizer_id: Mapped[str]
    aseptic_tank_id: Mapped[str]
    filler_id: Mapped[str]
    sfp_tank_id: Mapped[str]
    campaign_no: Mapped[int]
    packs: Mapped[int]
    liters: Mapped[float]
    milk_l: Mapped[float]
    start: Mapped[datetime]
    end: Mapped[datetime]
    thermizer_start: Mapped[datetime]
    thermizer_end: Mapped[datetime]
    blend_start: Mapped[datetime | None]
    blend_end: Mapped[datetime | None]


class ScheduleCampaign(Base):
    """Kampanye: 1 produk cair jalan terus di 1 jalur; CIP sterilizer & aseptic tank di akhir."""

    __tablename__ = "schedule_campaign"

    id: Mapped[int] = mapped_column(primary_key=True)
    run_id: Mapped[int] = mapped_column(
        ForeignKey("schedule_run.id", ondelete="CASCADE"), index=True
    )
    campaign_no: Mapped[int]
    block: Mapped[int]
    line_id: Mapped[str]
    sterilizer_id: Mapped[str]
    aseptic_tank_id: Mapped[str]
    liquid_sku_id: Mapped[str]
    start: Mapped[datetime]
    end: Mapped[datetime]
    cip_end: Mapped[datetime]


class AssetDowntime(Base):
    """Mesin/pipa berhenti yang dilaporkan PPIC. Semua generate & usulan minggu itu memakainya
    sebagai aset yang tidak bisa dipakai selama berhenti (`end_actual` kalau sudah jalan lagi,
    selain itu `end_estimate`)."""

    __tablename__ = "asset_downtime"

    id: Mapped[int] = mapped_column(primary_key=True)
    week: Mapped[int] = mapped_column(index=True)
    asset_id: Mapped[str]
    asset_type: Mapped[str]
    reason: Mapped[str]
    start: Mapped[datetime]
    end_estimate: Mapped[datetime]
    end_actual: Mapped[datetime | None]
    estimate_source: Mapped[str]
    note: Mapped[str] = mapped_column(default="", server_default="")
    created_at: Mapped[datetime]
    proposal_id: Mapped[int | None] = mapped_column(ForeignKey("schedule_run.id"))
