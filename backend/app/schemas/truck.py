from datetime import date, datetime
from typing import Literal

from pydantic import BaseModel, ConfigDict, Field, ValidationInfo, field_validator


class TruckScheduleRow(BaseModel):
    """Satu baris Excel jadwal truk, format file mitra (sheet Future Supply). Jam = WIB."""

    model_config = ConfigDict(extra="ignore")

    delivery_id: str = Field(min_length=1, max_length=40)
    delivery_note_no: str = Field(min_length=1, max_length=40)
    farm_id: str = Field(pattern=r"^FARM-\d{2}$")
    planned_departure_time: datetime
    planned_volume_l: int = Field(gt=0, le=60_000)
    eta_delivery_note: datetime

    @field_validator("eta_delivery_note")
    @classmethod
    def eta_setelah_berangkat(cls, v: datetime, info: ValidationInfo) -> datetime:
        dep = info.data.get("planned_departure_time")
        if dep is not None and v <= dep:
            raise ValueError("ETA surat jalan harus setelah jadwal berangkat")
        return v


class RowError(BaseModel):
    baris: int  # nomor baris di Excel (baris 1 = judul kolom)
    kolom: str
    alasan: str


class ImportErrors(BaseModel):
    detail: str
    baris: list[RowError]


class ImportResult(BaseModel):
    jumlah: int
    hari_mulai: date
    hari_selesai: date
    diganti: int  # trip lama (belum ada jam asli) di rentang yang sama yang diganti


class StageTime(BaseModel):
    jam: datetime | None
    asli: bool  # True = dari tombol hari H, False = perkiraan LactIQ


TruckStatus = Literal[
    "terjadwal",
    "perjalanan",
    "telat",
    "datang",
    "lab",
    "bongkar",
    "selesai",
    "ditolak",
    "tidak_datang",
]


class TripOut(BaseModel):
    delivery_id: str
    delivery_note_no: str
    farm_id: str
    origin: str
    planned_departure_time: datetime
    berangkat_awal: datetime | None  # jam berangkat sebelum dimundurkan (None = tidak digeser)
    planned_volume_l: int
    eta_delivery_note: datetime
    status: TruckStatus
    berangkat: StageTime
    tiba: StageTime
    timbang_masuk: StageTime
    sampel_mulai: StageTime
    sampel_selesai: StageTime
    lab_lolos: StageTime
    masuk_bay: StageTime
    degassing_mulai: StageTime
    susu_siap: StageTime  # = selesai degassing
    timbang_keluar: StageTime
    bay_id: str | None  # bay asli, atau perkiraan simulasi
    bay_pesanan: str | None
    degassing_id: str | None
    tank_id: str | None  # tangki susu mentah tujuan (Selesai degassing); None = DG-02 / belum
    tiba_rentang: tuple[datetime, datetime] | None
    susu_siap_rentang: tuple[datetime, datetime] | None
    lab_result: str | None
    gross_weight_kg: float | None
    tare_weight_kg: float | None
    received_volume_l: float | None  # volume resmi = timbang masuk − timbang keluar
    lebih_awal_mnt: int | None  # tiba lebih awal dari perkiraan LactIQ
    dimajukan: bool


EventKind = Literal[
    "berangkat",
    "tiba",
    "timbang_masuk",
    "sampel_mulai",
    "sampel_selesai",
    "lab_lolos",
    "lab_gagal",
    "masuk_bay",
    "degassing_mulai",
    "degassing_selesai",
    "timbang_keluar",
    "tidak_datang",
    "majukan",
]


class TruckEventIn(BaseModel):
    """Tombol hari H. Jam kejadian = jam klik (server), bukan isian."""

    jenis: EventKind
    bay_id: str | None = Field(default=None, pattern=r"^UB-0[1-4]$")
    gross_weight_kg: float | None = Field(default=None, gt=0)
    tare_weight_kg: float | None = Field(default=None, gt=0)
    # Selesai degassing: tangki susu mentah tujuan, dicek dengan pipa master di service.
    tank_id: str | None = None


class BayShiftOut(BaseModel):
    """Satu truk yang diusulkan berangkat lebih awal (ke bay yang kosong) atau lebih lambat (dari
    jam ramai) supaya tidak ada truk yang antre bay."""

    delivery_id: str
    farm_id: str
    planned_volume_l: int
    berangkat_lama: datetime
    berangkat_baru: datetime
    geser_mnt: int  # negatif = dimajukan
    eta_baru: datetime  # ETA surat jalan ikut bergeser
    antre_lama_mnt: int  # perkiraan antre bay kalau tidak digeser
    bay_id: str | None
    masuk_bay: datetime | None
    susu_siap_lama: datetime | None
    susu_siap_baru: datetime | None


class BayPlanOut(BaseModel):
    mulai: date
    sampai: date
    truk: int
    bentrok: int  # truk yang diperkirakan antre bay ≥ 1 menit
    antre_mnt: int  # total antre bay (menit) jadwal sekarang
    sisa_bentrok: int  # sesudah usulan diterapkan
    sisa_antre_mnt: int
    susu_siap_geser_mnt: float  # rata-rata perubahan jam susu siap (+ = lebih lambat)
    tidak_bisa_digeser: list[str]  # truk yang tetap antre karena sudah berangkat
    batas_maju_mnt: int  # dari pengaturan; 0 = hanya boleh mundur
    geser: list[BayShiftOut]


class BayShiftIn(BaseModel):
    delivery_id: str
    planned_departure_time: datetime  # jam berangkat baru (tanpa zona = WIB)


class BayApplyIn(BaseModel):
    perubahan: list[BayShiftIn] = Field(min_length=1)


class BayApplyResult(BaseModel):
    jumlah: int
