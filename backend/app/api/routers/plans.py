from datetime import datetime

from fastapi import APIRouter, UploadFile

from app.api.routers.trucks import HistoryDep, PredictorDep
from app.db.session import SessionDep
from app.schemas.plan import (
    DecisionResult,
    ExtraTruck,
    MilkCheck,
    Reduction,
    ShortageDecision,
    TargetOut,
    WeeklyImportResult,
)
from app.schemas.truck import ImportErrors
from app.services import weekly
from app.services.timeutil import wib_to_utc

router = APIRouter(tags=["rencana"])


def _utc(sekarang: datetime | None) -> datetime | None:
    return None if sekarang is None else wib_to_utc(sekarang)


@router.post("/weekly-targets/import", responses={422: {"model": ImportErrors}})
def import_weekly_targets(file: UploadFile, session: SessionDep) -> WeeklyImportResult:
    """Upload Excel target SKU 1 minggu (format file mitra). Mengganti target minggu itu."""
    return weekly.save_targets(session, weekly.read_targets(file.file.read()))


@router.get("/weekly-targets/{week}")
def get_weekly_targets(week: int, session: SessionDep) -> list[TargetOut]:
    return weekly.targets_out(session, week)


@router.get("/weekly-targets/{week}/milk-check")
def get_milk_check(
    week: int,
    session: SessionDep,
    predictor: PredictorDep,
    history: HistoryDep,
    sekarang: datetime | None = None,
) -> MilkCheck:
    """Sisa minggu lalu + diterima + akan datang − kebutuhan, dengan penyebab perubahan.

    `sekarang` = jam (demo) saat ini; tanpa itu dihitung dari jadwal + tombol yang tercatat.
    """
    return weekly.milk_check(session, predictor, history, week, _utc(sekarang))


@router.get("/weekly-targets/{week}/reduction")
def get_reduction(
    week: int,
    session: SessionDep,
    predictor: PredictorDep,
    history: HistoryDep,
    sekarang: datetime | None = None,
) -> list[Reduction]:
    """Pratinjau potong rata (semua SKU % sama) untuk menutup kekurangan."""
    check = weekly.milk_check(session, predictor, history, week, _utc(sekarang))
    return weekly.reductions(session, week, max(0.0, -check.selisih_l))


@router.get("/weekly-targets/{week}/truck-proposal")
def get_truck_proposal(
    week: int,
    session: SessionDep,
    predictor: PredictorDep,
    history: HistoryDep,
    sekarang: datetime | None = None,
) -> list[ExtraTruck]:
    """Usulan truk tambahan (jumlah + jam paling sepi). PPIC boleh mengubah sebelum disimpan."""
    return weekly.truck_proposal(session, predictor, history, week, _utc(sekarang))


@router.post("/weekly-targets/{week}/shortage-decision")
def post_shortage_decision(
    week: int,
    body: ShortageDecision,
    session: SessionDep,
    predictor: PredictorDep,
    history: HistoryDep,
    sekarang: datetime | None = None,
) -> DecisionResult:
    """Mundur / kurangi / tambah truk / aman. Keputusan dicatat; mengembalikan cek sesudahnya."""
    return weekly.decide(session, predictor, history, week, body, _utc(sekarang))
