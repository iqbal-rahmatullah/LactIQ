from fastapi import APIRouter

from app.db.session import SessionDep
from app.schemas.neraca import NeracaOut, NeracaPlanOut
from app.services import neraca

router = APIRouter(tags=["laporan"])


@router.get("/neraca")
def get_neraca(session: SessionDep) -> list[NeracaOut]:
    """Volume per tahap per hari produksi dari log pabrik (kosong kalau log belum diimpor)."""
    return neraca.list_days(session)


@router.get("/neraca/rencana")
def get_neraca_plan(minggu: int, session: SessionDep) -> NeracaPlanOut:
    """Neraca per hari produksi menurut jadwal produksi yang berlaku minggu itu.

    404 kalau jadwal produksi minggu itu belum disusun (`POST /api/schedule/weeks/{week}/generate`).
    """
    return neraca.plan(session, minggu)
