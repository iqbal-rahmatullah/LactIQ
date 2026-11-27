from datetime import datetime
from typing import Literal

from pydantic import BaseModel, Field


class PathOut(BaseModel):
    """Satu jalur: sterilizer → aseptic tank → filler."""

    path_id: str
    sterilizer: str
    aseptic_tank: str
    fillers: list[str]
    gap_min: int  # jeda CIP antar kampanye
    hold_min: int  # panjang kampanye maksimal


class RunOut(BaseModel):
    sku_id: str
    filler: str
    menit: int
    packs: int


class SlotOut(BaseModel):
    filler: str
    jenis: Literal["siap", "isi", "ganti"]
    mulai: datetime
    selesai: datetime
    sku_id: str | None
    packs: int


class VersionCampaignOut(BaseModel):
    kode: str  # "P1-K03": kampanye ke-3 jalur P1 minggu ini
    path_id: str
    cairan: str
    mulai: datetime
    selesai: datetime
    cip_selesai: datetime
    mulai_menit: int
    selesai_menit: int
    susu_l: float  # setara susu segar
    packs: int
    runs: list[RunOut]
    slots: list[SlotOut]


class SkuCover(BaseModel):
    sku_id: str
    nama: str
    target: int
    terjadwal: int


class CurvePoint(BaseModel):
    jam: datetime
    siap_l: float  # susu siap di tangki simpan, kumulatif sejak awal minggu (termasuk sisa)
    pakai_l: float  # susu yang ditarik sterilizer menurut jadwal, kumulatif


class Metrics(BaseModel):
    cakupan_pack: float
    cakupan_liter: float
    sku_penuh: int
    sku_total: int
    kampanye: int
    ganti_jam: float
    filler_jalan_jam: float
    susu_sisa_min_l: float | None
    susu_buang_l: float
    cakupan_greedy: float | None
    batas_atas: float | None
    status_solver: str
    detik: float


class ScheduleVersionOut(BaseModel):
    id: int
    minggu: int
    status: Literal["usulan", "berlaku", "arsip"]
    sumber: Literal["penjadwal", "manual"]
    induk_id: int | None
    basi: bool  # usulan yang induknya bukan lagi versi berlaku: wajib dihitung ulang
    dibuat: datetime
    disetujui: datetime | None
    mulai: datetime
    selesai: datetime
    jalur: list[PathOut]
    kampanye: list[VersionCampaignOut]
    nama_cairan: dict[str, str]
    sku: list[SkuCover]
    kurva: list[CurvePoint]
    metrik: Metrics
    catatan: list[str]


class ScheduleBundle(BaseModel):
    berlaku: ScheduleVersionOut | None
    usulan: ScheduleVersionOut | None


class RunIn(BaseModel):
    sku_id: str
    filler: str
    menit: int = Field(ge=0)


class CampaignIn(BaseModel):
    path_id: str
    cairan: str
    mulai_menit: int = Field(ge=0)
    selesai_menit: int = Field(ge=0)
    runs: list[RunIn]


class DraftIn(BaseModel):
    """Jadwal hasil seret manual, berdasar versi `dasar_id`."""

    dasar_id: int
    kampanye: list[CampaignIn]


class ViolationOut(BaseModel):
    aturan: str
    pesan: str
    aset: str | None
    jam: datetime | None


class CheckOut(BaseModel):
    pelanggaran: list[ViolationOut]
    metrik: Metrics
