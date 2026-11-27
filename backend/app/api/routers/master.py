from fastapi import APIRouter

from app.db.session import SessionDep
from app.schemas.master import PlantConfig, SettingsBody
from app.services import master

router = APIRouter(tags=["pengaturan"])


@router.get("/plant-config")
def get_plant_config(session: SessionDep) -> PlantConfig:
    """Aset, pipa, dan tata letak editor Mesin & pipa (master final + ubahan PPIC)."""
    return master.plant_config(session)


@router.put("/plant-config")
def put_plant_config(body: PlantConfig, session: SessionDep) -> PlantConfig:
    """Simpan editor. Rute putus atau parameter wajib kosong → 422, tidak ada yang tersimpan."""
    return master.save_plant_config(session, body)


@router.get("/settings")
def get_settings(session: SessionDep) -> SettingsBody:
    """Aturan & batas yang dipakai penjadwal (nilai bawaan kalau belum pernah disimpan)."""
    return master.get_settings(session)


@router.put("/settings")
def put_settings(body: SettingsBody, session: SessionDep) -> SettingsBody:
    """Berlaku di susun jadwal berikutnya; jadwal yang sedang berlaku tidak berubah."""
    return master.save_settings(session, body)
