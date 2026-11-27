from fastapi import APIRouter

from app.db.session import SessionDep
from app.schemas.neraca import NeracaOut
from app.services import neraca

router = APIRouter(tags=["laporan"])


@router.get("/neraca")
def get_neraca(session: SessionDep) -> list[NeracaOut]:
    """Volume per tahap per hari produksi dari log pabrik (kosong kalau log belum diimpor)."""
    return neraca.list_days(session)
