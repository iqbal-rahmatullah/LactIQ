from datetime import datetime

from fastapi import APIRouter

from app.api.routers.trucks import HistoryDep, PredictorDep
from app.db.session import SessionDep
from app.schemas.trace import CampaignTrace, TruckTrace
from app.services import trace
from app.services.timeutil import wib_to_utc

router = APIRouter(tags=["laporan"])


@router.get("/trace/campaign")
def get_campaign_trace(
    minggu: int,
    kode: str,
    session: SessionDep,
    predictor: PredictorDep,
    history: HistoryDep,
    sekarang: datetime | None = None,
) -> CampaignTrace:
    """Truk yang susunya diperkirakan masuk ke kampanye ini (paling lama siap dipakai dulu)."""
    now = wib_to_utc(sekarang) if sekarang else None
    return trace.campaign_trace(session, predictor, history, minggu, kode, now)


@router.get("/trace/truck")
def get_truck_trace(
    minggu: int,
    delivery_id: str,
    session: SessionDep,
    predictor: PredictorDep,
    history: HistoryDep,
    sekarang: datetime | None = None,
) -> TruckTrace:
    """Kampanye yang mungkin memakai susu truk ini (untuk tahan produk / recall)."""
    now = wib_to_utc(sekarang) if sekarang else None
    return trace.truck_trace(session, predictor, history, minggu, delivery_id, now)
