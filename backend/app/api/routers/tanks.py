from datetime import UTC, datetime

from fastapi import APIRouter

from app.db.session import SessionDep
from app.schemas.raw_tank import RawTanksOut
from app.services.raw_tanks import raw_tanks
from app.services.timeutil import wib_to_utc

router = APIRouter(prefix="/tanks", tags=["tangki"])


@router.get("/raw")
def get_raw_tanks(session: SessionDep, sekarang: datetime | None = None) -> RawTanksOut:
    """Isi tiap tangki susu mentah pada `sekarang` (jam demo; tanpa zona = WIB).

    Masuk = tercatat (tombol Selesai degassing + tangki). Keluar = perkiraan dari tarikan
    thermizer di jadwal berlaku minggu itu, susu paling lama siap dipakai dulu; susu DG-02
    langsung ke thermizer, jadi tidak masuk tangki.
    """
    now = datetime.now(UTC) if sekarang is None else wib_to_utc(sekarang)
    return raw_tanks(session, now)
