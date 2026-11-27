from datetime import datetime
from typing import Any, Literal

from pydantic import BaseModel, ConfigDict, Field


class ItemOut(BaseModel):
    """Satu potongan terjadwal (≤ 1 isi tangki simpan)."""

    model_config = ConfigDict(from_attributes=True)

    kunci: str
    sku_id: str
    produk_cair: str
    jalur: str
    sterilizer: str
    aseptic_tank: str
    filler: str
    tangki_simpan: str
    blok: int
    jenis: str  # wajib | maju (dimajukan dari blok berikutnya)
    kampanye: int
    pack: int
    liter: float
    susu_l: float
    mulai: datetime
    selesai: datetime
    thermizer_mulai: datetime
    thermizer_selesai: datetime
    premix_mulai: datetime | None
    premix_selesai: datetime | None


class OrderOut(BaseModel):
    """Yang dilihat PPIC: potongan berurutan dari SKU sama di filler sama, digabung."""

    filler: str
    sku_id: str
    pack: int
    mulai: datetime
    selesai: datetime
    blok: int
    kampanye: int
    potongan: int
    dimajukan: bool


class CampaignOut(BaseModel):
    no: int
    blok: int
    jalur: str
    sterilizer: str
    aseptic_tank: str
    produk_cair: str
    mulai: datetime
    selesai: datetime
    cip_selesai: datetime


class ScheduleOut(BaseModel):
    run_id: int
    minggu: int
    status: str
    jenis: str
    alasan: str
    dibuat: datetime
    mulai_minggu: datetime
    blok_dikunci: int
    ringkasan: dict[str, Any]
    order: list[OrderOut]
    kampanye: list[CampaignOut]
    potongan: list[ItemOut]
    usulan_menunggu: list[int]


class LockIn(BaseModel):
    blok: Literal[1, 2]


class ImpactItem(BaseModel):
    kunci: str
    sku_id: str
    filler: str
    mulai: datetime
    pack: int


class MilkImpactOut(BaseModel):
    """Case 3: dampak perkiraan susu siap terbaru ke jadwal yang berlaku."""

    minggu: int
    run_id: int
    status: Literal["aman", "mundur", "maju"]
    pesan: str
    susu_sekarang_l: float
    pertama_kurang: datetime | None
    kurang_l: float
    potongan_terdampak: list[ImpactItem]
    maju_menit: int
    truk: list[str]


Reason = Literal["susu_kurang", "susu_telat", "susu_lebih_awal", "manual"]


class ProposalIn(BaseModel):
    alasan: Reason
    catatan: str = Field(default="", max_length=300)


ChangeKind = Literal[
    "geser", "pindah_filler", "dimajukan", "ke_blok_berikutnya", "dikurangi", "belum_terjadwal"
]


class ChangeOut(BaseModel):
    kunci: str
    sku_id: str
    jenis: ChangeKind
    blok: int
    filler_lama: str | None
    filler_baru: str | None
    mulai_lama: datetime | None
    mulai_baru: datetime | None
    geser_menit: int
    pack: int


class ProposalOut(BaseModel):
    run_id: int
    minggu: int
    status: str
    alasan: str
    dibuat: datetime
    ringkasan: str
    perubahan: list[ChangeOut]
    kpi_lama: dict[str, Any]
    kpi_baru: dict[str, Any]
