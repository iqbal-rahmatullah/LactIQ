from datetime import UTC, date, datetime
from typing import Annotated

import pandas as pd
from fastapi import APIRouter, Depends, UploadFile

from app.db.session import SessionDep
from app.ml.predictor import Predictor
from app.models.truck import TruckTrip
from app.schemas.truck import (
    BayApplyIn,
    BayApplyResult,
    BayPlanOut,
    ImportErrors,
    ImportResult,
    TripOut,
    TruckEventIn,
)
from app.services.bay_plan import apply_shifts, bay_plan
from app.services.receiving import get_history, get_predictor
from app.services.timeutil import production_day, utc_to_wib, wib_to_utc
from app.services.truck_import import read_rows, save_schedule
from app.services.trucks import apply_event, list_trips

router = APIRouter(tags=["penerimaan"])
PredictorDep = Annotated[Predictor, Depends(get_predictor)]
HistoryDep = Annotated[pd.DataFrame | None, Depends(get_history)]


@router.post(
    "/truck-schedule/import",
    responses={422: {"model": ImportErrors}},
)
def import_truck_schedule(file: UploadFile, session: SessionDep) -> ImportResult:
    """Upload Excel jadwal truk sebulan (format file mitra). Satu baris salah → tidak disimpan."""
    return save_schedule(session, read_rows(file.file.read()))


@router.get("/truck-schedule/bay-plan")
def get_bay_plan(
    session: SessionDep,
    predictor: PredictorDep,
    history: HistoryDep,
    mulai: date,
    sampai: date,
    sekarang: datetime | None = None,
) -> BayPlanOut:
    """Usulan jam berangkat baru supaya tidak ada truk yang antre bay.

    Truk yang belum berangkat (dan jadwal berangkatnya belum lewat `sekarang`) dimajukan ke bay
    yang kosong (paling banyak "Batas truk dimajukan" di pengaturan, tidak sebelum `sekarang`)
    atau dimundurkan dari jam ramai. Jadwal belum berubah sampai PPIC menerapkan usulan.
    """
    now = None if sekarang is None else wib_to_utc(sekarang)
    return bay_plan(session, predictor, history, mulai, sampai, now)


@router.post("/truck-schedule/bay-plan/apply")
def apply_bay_plan(
    body: BayApplyIn, session: SessionDep, sekarang: datetime | None = None
) -> BayApplyResult:
    """Simpan jam berangkat baru (usulan LactIQ atau hasil ubah PPIC) dalam batas maju.

    `sekarang` = jam (demo) saat ini: truk yang jadwal berangkatnya sudah lewat ditolak.
    """
    now = None if sekarang is None else wib_to_utc(sekarang)
    return BayApplyResult(jumlah=apply_shifts(session, body.perubahan, now))


@router.get("/truck-trips")
def get_truck_trips(
    session: SessionDep,
    predictor: PredictorDep,
    history: HistoryDep,
    mulai: date,
    sampai: date,
    sekarang: datetime | None = None,
) -> list[TripOut]:
    """Trip per hari produksi + perkiraan tiap tahap. `sekarang` = jam (demo) saat ini."""
    return list_trips(session, predictor, history, mulai, sampai, sekarang)


@router.post("/truck-trips/{delivery_id}/events")
def post_truck_event(
    delivery_id: str,
    body: TruckEventIn,
    session: SessionDep,
    predictor: PredictorDep,
    history: HistoryDep,
    sekarang: datetime | None = None,
) -> TripOut:
    """Tombol hari H (berurutan). Jam kejadian = `sekarang` (jam demo) atau jam server.

    Saat Tiba, bay dipesan otomatis = bay perkiraan simulasi (nomor terkecil yang kosong saat
    lab lolos). Mengembalikan truk itu dengan perkiraan yang dihitung ulang.
    """
    jam = sekarang or datetime.now(UTC)
    jam = wib_to_utc(jam) if jam.tzinfo is None else jam.astimezone(UTC)

    def find(day: date) -> TripOut:
        trips = list_trips(session, predictor, history, day, day, jam)
        return next(t for t in trips if t.delivery_id == delivery_id)

    expected = None
    if body.jenis == "tiba":
        before = session.get(TruckTrip, delivery_id)
        if before is not None:
            expected = find(production_day(utc_to_wib(before.eta_delivery_note))).tiba.jam
    trip = apply_event(session, delivery_id, body, jam)
    day = production_day(utc_to_wib(trip.eta_delivery_note))
    if body.jenis != "tiba":
        return find(day)
    trip.expected_arrival_time = expected
    out = find(day)
    if out.bay_id is not None:
        trip.reserved_bay_id = out.bay_id
    session.flush()
    return find(day)
