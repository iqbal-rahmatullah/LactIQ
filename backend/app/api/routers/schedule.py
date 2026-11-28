from datetime import datetime

from fastapi import APIRouter

from app.api.routers.trucks import HistoryDep, PredictorDep
from app.db.session import SessionDep
from app.schemas.schedule import (
    CekOut,
    DowntimeDoneIn,
    DowntimeIn,
    DowntimeOut,
    DowntimeReasonsOut,
    DowntimeResult,
    DrafIn,
    JadwalBundle,
    JadwalVersiOut,
    JejakKampanyeOut,
    JejakTrukOut,
    LockIn,
    MilkImpactOut,
    ProposalIn,
    ProposalOut,
    ScheduleOut,
)
from app.services import schedule, schedule_view
from app.services.timeutil import wib_to_utc

router = APIRouter(prefix="/schedule", tags=["jadwal"])


def _utc(sekarang: datetime | None) -> datetime | None:
    return None if sekarang is None else wib_to_utc(sekarang)


@router.post("/weeks/{week}/generate")
def generate_schedule(
    week: int,
    session: SessionDep,
    predictor: PredictorDep,
    history: HistoryDep,
    sekarang: datetime | None = None,
    usulan: bool = False,
) -> ScheduleOut:
    """Case 1: susun jadwal 7 hari dari target mingguan + jam susu siap tiap truk (ML).

    Belum dikunci → blok 1 (Min–Rab) + blok 2 (Rab–Min). Blok 1 sudah dikunci (generate Selasa)
    → hanya blok 2 yang disusun ulang dengan keadaan nyata. Jadwal baru langsung berlaku.
    """
    return schedule.generate(session, predictor, history, week, _utc(sekarang), usulan)


@router.get("/weeks/{week}")
def get_schedule(week: int, session: SessionDep) -> ScheduleOut:
    """Jadwal yang berlaku: order per filler, kampanye per jalur, potongan + tangki simpan."""
    return schedule.get_schedule(session, week)


@router.post("/weeks/{week}/lock")
def lock_block(week: int, body: LockIn, session: SessionDep) -> ScheduleOut:
    """Kunci blok (1 = Min–Rab, H-1 Sabtu; 2 = seminggu, H-1 Selasa setelah generate ulang)."""
    return schedule.lock(session, week, body.blok)


@router.get("/weeks/{week}/milk-impact")
def get_milk_impact(
    week: int,
    session: SessionDep,
    predictor: PredictorDep,
    history: HistoryDep,
    sekarang: datetime | None = None,
) -> MilkImpactOut:
    """Case 3 (cek cepat tanpa solver, dipanggil setelah tombol truk): aman / mundur / maju."""
    return schedule.impact(session, predictor, history, week, _utc(sekarang))


@router.post("/weeks/{week}/proposals")
def create_proposal(
    week: int,
    body: ProposalIn,
    session: SessionDep,
    predictor: PredictorDep,
    history: HistoryDep,
    sekarang: datetime | None = None,
) -> ProposalOut:
    """Case 2 & 3: susun ulang sisa blok berjalan → usulan + ringkasan.

    Dipanggil setelah keputusan susu kurang (`/weekly-targets/{week}/shortage-decision`) atau
    saat cek dampak susu berstatus mundur/maju. Jadwal berlaku tidak berubah sampai disetujui.
    """
    return schedule.propose(session, predictor, history, week, body, _utc(sekarang))


@router.get("/weeks/{week}/proposals")
def list_proposals(week: int, session: SessionDep) -> list[ProposalOut]:
    return schedule.list_proposals(session, week)


@router.post("/proposals/{run_id}/approve")
def approve_proposal(run_id: int, session: SessionDep) -> ScheduleOut:
    """PPIC setuju: usulan menjadi jadwal berlaku; usulan lain minggu itu diganti."""
    return schedule.approve(session, run_id)


@router.post("/proposals/{run_id}/reject")
def reject_proposal(run_id: int, session: SessionDep) -> ProposalOut:
    """PPIC tolak: jadwal lama tetap berlaku."""
    return schedule.reject(session, run_id)


@router.get("/downtime/reasons")
def downtime_reasons(aset: str) -> DowntimeReasonsOut:
    """Alasan berhenti untuk aset ini + lama berhenti riwayat (acuan perkiraan selesai)."""
    return schedule.downtime_reasons(aset)


@router.get("/weeks/{week}/downtime")
def list_downtime(week: int, session: SessionDep) -> list[DowntimeOut]:
    return schedule.list_downtime(session, week)


@router.post("/weeks/{week}/downtime")
def report_downtime(
    week: int,
    body: DowntimeIn,
    session: SessionDep,
    predictor: PredictorDep,
    history: HistoryDep,
    sekarang: datetime | None = None,
) -> DowntimeResult:
    """Mesin/pipa berhenti → aset diblokir → usulan susun ulang (dijeda / pindah / mundur).

    `mulai` & `perkiraan_selesai` dalam WIB; perkiraan kosong = median riwayat alasan itu.
    """
    return schedule.report_downtime(
        session,
        predictor,
        history,
        week,
        body,
        _utc(body.mulai),
        _utc(body.perkiraan_selesai),
        _utc(sekarang),
    )


@router.post("/downtime/{downtime_id}/selesai")
def finish_downtime(
    downtime_id: int,
    body: DowntimeDoneIn,
    session: SessionDep,
    predictor: PredictorDep,
    history: HistoryDep,
    sekarang: datetime | None = None,
) -> DowntimeResult:
    """Mesin jalan lagi: jam asli dicatat; beda ≥ 15 mnt dari perkiraan → usulan baru."""
    return schedule.finish_downtime(
        session, predictor, history, downtime_id, body, _utc(body.selesai), _utc(sekarang)
    )


@router.get("/bundle")
def get_bundle(minggu: int, session: SessionDep) -> JadwalBundle:
    """Jadwal berlaku + usulan terbaru minggu itu dalam bentuk tampilan (kampanye per rasa, slot
    filler, kurva susu, cakupan SKU, metrik)."""
    return schedule_view.bundle(session, minggu)


@router.post("/check")
def post_check(body: DrafIn, session: SessionDep) -> CekOut:
    """Periksa kampanye hasil seret manual dengan semua aturan engine, tanpa menyimpan."""
    return schedule_view.check(session, body)


@router.post("/draft")
def post_draft(body: DrafIn, session: SessionDep) -> JadwalVersiOut:
    """Simpan hasil seret manual sebagai usulan (hanya kalau lolos semua aturan)."""
    return schedule_view.draft(session, body)


@router.get("/trace/campaign")
def get_campaign_trace(minggu: int, kode: str, session: SessionDep) -> JejakKampanyeOut:
    """Truk yang susunya diperkirakan masuk ke ruas kampanye ini (paling lama siap dipakai dulu)."""
    return schedule_view.campaign_trace(session, minggu, kode)


@router.get("/trace/truck")
def get_truck_trace(
    minggu: int, delivery_id: str, session: SessionDep, sekarang: datetime | None = None
) -> JejakTrukOut:
    """Ke kampanye mana saja susu satu truk diperkirakan dipakai, dan sisanya sampai sekarang."""
    return schedule_view.truck_trace(session, minggu, delivery_id, _utc(sekarang))
