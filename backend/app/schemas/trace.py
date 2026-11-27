from datetime import datetime

from pydantic import BaseModel

from app.schemas.schedule_version import VersionCampaignOut


class SourceShare(BaseModel):
    delivery_id: str | None  # None = sisa stok awal minggu (truk minggu lalu)
    farm_id: str | None
    siap: datetime | None
    volume_l: int
    liter: int  # perkiraan liter sumber ini di kampanye
    porsi: float


class CampaignTrace(BaseModel):
    kampanye: VersionCampaignOut
    nama: str
    sumber: list[SourceShare]


class TruckUse(BaseModel):
    kampanye: VersionCampaignOut
    nama: str
    liter: int


class TruckTrace(BaseModel):
    delivery_id: str
    farm_id: str
    volume_l: int
    siap: datetime
    dipakai: list[TruckUse]
    dipakai_mulai: datetime | None
    dipakai_selesai: datetime | None
    sisa_l: int  # belum terpakai sampai jam sekarang
    pack_ditahan: int
    pack_satu_hari: int  # cara sekarang: tarik satu hari produksi ≈ target minggu / 7
