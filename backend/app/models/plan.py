from datetime import date, datetime

from sqlalchemy import ForeignKey, UniqueConstraint
from sqlalchemy.orm import Mapped, mapped_column

from app.db.base import Base


class MilkDecision(Base):
    """Keputusan PPIC saat susu satu minggu kurang (mundur / kurangi / tambah truk / aman)."""

    __tablename__ = "milk_decision"

    id: Mapped[int] = mapped_column(primary_key=True)
    week: Mapped[int]
    pilihan: Mapped[str]
    decided_at: Mapped[datetime]
    kekurangan_l: Mapped[float]
    penyebab: Mapped[str]  # penyebab terbesar saat keputusan diambil
    packs: Mapped[int]  # pack yang dikurangi / dipindah


class WeeklyTarget(Base):
    """Target pack satu SKU untuk satu minggu (9 kolom file mitra `06_Future_Production_Planning`).

    `adjusted_packs` diisi kalau PPIC mengurangi/memundurkan target minggu ini saat susu kurang.
    `carried_packs` = pack hasil mundur dari minggu `carried_from_week`, dipisah dari target asli.
    """

    __tablename__ = "weekly_target"
    __table_args__ = (UniqueConstraint("week", "sku_id"),)

    proposal_id: Mapped[str] = mapped_column(primary_key=True)
    week: Mapped[int]
    week_start_sunday: Mapped[date]
    sku_id: Mapped[str]
    product_name: Mapped[str]
    pack_size_ml: Mapped[int]
    market: Mapped[str]
    target_packs: Mapped[int]
    target_volume_l: Mapped[float]
    adjusted_packs: Mapped[int | None]
    carried_from_week: Mapped[int | None]
    carried_packs: Mapped[int] = mapped_column(default=0, server_default="0")
    decision_id: Mapped[int | None] = mapped_column(ForeignKey("milk_decision.id"))
