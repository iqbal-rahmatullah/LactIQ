from datetime import date, datetime
from typing import Literal

from pydantic import BaseModel, ConfigDict, Field, ValidationInfo, field_validator


class WeeklyTargetRow(BaseModel):
    """Satu baris Excel target SKU mingguan, format file mitra (sheet Proposed Planning)."""

    model_config = ConfigDict(extra="ignore")

    proposal_id: str = Field(min_length=1, max_length=40)
    week: int = Field(ge=1)
    week_start_sunday: date
    sku_id: str = Field(pattern=r"^[A-Z]+-[A-Z]{2}-\d+-[A-Z]+$")
    product_name: str = Field(min_length=1)
    pack_size_ml: int = Field(gt=0)
    market: str = Field(min_length=1)
    target_packs: int = Field(ge=0)
    target_volume_l: float = Field(ge=0)

    @field_validator("week_start_sunday", mode="before")
    @classmethod
    def ke_tanggal(cls, v: object) -> object:
        return v.date() if isinstance(v, datetime) else v

    @field_validator("week_start_sunday")
    @classmethod
    def hari_minggu(cls, v: date) -> date:
        if v.weekday() != 6:
            raise ValueError("week_start_sunday harus hari Minggu")
        return v

    @field_validator("target_volume_l")
    @classmethod
    def volume_sesuai_pack(cls, v: float, info: ValidationInfo) -> float:
        packs, ml = info.data.get("target_packs"), info.data.get("pack_size_ml")
        if packs is not None and ml is not None and abs(v - packs * ml / 1000) > 1:
            raise ValueError("target_volume_l harus = target_packs × pack_size_ml / 1000")
        return v


class WeeklyImportResult(BaseModel):
    minggu: int
    week_start_sunday: date
    jumlah_sku: int
    total_pack: int
    total_volume_l: float


class TargetOut(BaseModel):
    proposal_id: str
    sku_id: str
    product_name: str
    pack_size_ml: int
    market: str
    target_packs: int
    final_packs: int  # setelah keputusan: target (dikurangi) + hasil mundur dari minggu lalu
    susu_l: float  # kebutuhan susu segar SKU ini
    mundur_packs: int  # bagian final_packs yang berasal dari minggu `mundur_dari_minggu`
    mundur_dari_minggu: int | None


CauseKind = Literal[
    "selisih_timbang",
    "lab_gagal",
    "tidak_datang",
    "pindah_minggu",
    "dari_minggu_lain",
    "truk_tambahan",
    "target_dikurangi",
    "mundur_masuk",
]


class MilkCause(BaseModel):
    """Satu perubahan sejak rencana awal minggu ini. `liter` = pengaruh ke selisih (+/−)."""

    jenis: CauseKind
    label: str
    liter: float
    truk: list[str]


class MundurInfo(BaseModel):
    """Asal pack hasil mundur di minggu ini."""

    minggu: int
    packs: int
    liter: float
    keputusan_id: int | None
    diputuskan: datetime | None
    penyebab: str


class MilkCheck(BaseModel):
    """selisih = sisa minggu lalu + diterima + akan datang − kebutuhan (jendela Minggu 06.00)."""

    minggu: int
    week_start_sunday: date
    sisa_minggu_lalu_l: float
    sisa_perkiraan: bool  # True = belum ada neraca volume: tersedia − kebutuhan minggu lalu
    diterima_l: float  # volume resmi truk yang sudah timbang keluar
    diterima_truk: int
    akan_datang_l: float  # volume rencana truk lain yang susunya siap minggu ini
    akan_datang_truk: int
    kebutuhan_plan_l: float
    kebutuhan_mundur_l: float
    mundur_dari: MundurInfo | None
    kebutuhan_susu_l: float
    tersedia_l: float
    selisih_l: float  # tersedia − kebutuhan (negatif = kurang)
    cukup: bool
    status: Literal["cukup", "tidak_cukup"]
    rencana_awal_selisih_l: float  # selisih menurut jadwal & target yang diunggah
    penyebab: list[MilkCause]  # terbesar dulu; rencana awal + Σ liter = selisih
    saran_truk: int  # jumlah truk tambahan agar cukup
    kurang_pack: int  # kekurangan setara pack (rata-rata susu per pack minggu ini)


class ExtraTruck(BaseModel):
    farm_id: str = Field(pattern=r"^FARM-\d{2}$")
    planned_departure_time: datetime


class ShortageDecision(BaseModel):
    pilihan: Literal["mundur", "kurangi", "tambah_truk", "aman"]
    truk: list[ExtraTruck] = []


class Reduction(BaseModel):
    sku_id: str
    dari: int
    jadi: int
    kurang: int


class DecisionResult(BaseModel):
    pilihan: str
    pengurangan: list[Reduction]
    truk_baru: list[str]
    cek: MilkCheck
