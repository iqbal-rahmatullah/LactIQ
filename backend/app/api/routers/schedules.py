from datetime import datetime

from fastapi import APIRouter

from app.api.routers.trucks import HistoryDep, PredictorDep
from app.db.session import SessionDep
from app.schemas.schedule_version import CheckOut, DraftIn, ScheduleBundle, ScheduleVersionOut
from app.services import production
from app.services.timeutil import wib_to_utc

router = APIRouter(tags=["produksi"])


@router.get("/schedules")
def get_schedules(minggu: int, session: SessionDep) -> ScheduleBundle:
    """Jadwal berlaku dan usulan terbaru untuk minggu itu (keduanya bisa kosong)."""
    return production.bundle(session, minggu)


@router.post("/schedules/solve")
def post_solve(
    minggu: int,
    session: SessionDep,
    predictor: PredictorDep,
    history: HistoryDep,
    sekarang: datetime | None = None,
) -> ScheduleVersionOut:
    """Susun jadwal kampanye seminggu dari plan mingguan, jadwal truk, dan master.

    Hasilnya usulan; jadwal berlaku tidak berubah sampai usulan disetujui.
    """
    now = wib_to_utc(sekarang) if sekarang else None
    return production.solve_week(session, predictor, history, minggu, now)


@router.post("/schedules/{version_id}/approve")
def post_approve(version_id: int, session: SessionDep) -> ScheduleVersionOut:
    """Usulan menjadi jadwal berlaku; versi berlaku lama diarsipkan."""
    return production.approve(session, version_id)


@router.post("/schedules/check")
def post_check(body: DraftIn, session: SessionDep) -> CheckOut:
    """Periksa jadwal hasil seret manual dengan semua aturan, tanpa menyimpan."""
    return production.check_draft(session, body)


@router.post("/schedules/draft")
def post_draft(body: DraftIn, session: SessionDep) -> ScheduleVersionOut:
    """Simpan jadwal manual sebagai usulan (hanya kalau lolos semua aturan)."""
    return production.save_draft(session, body)
