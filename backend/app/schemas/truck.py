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
