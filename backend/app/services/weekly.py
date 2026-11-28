"""Target SKU mingguan: import, cek susu cukup, dan keputusan saat susu kurang (case1 ②)."""

import math
from datetime import UTC, date, datetime, time, timedelta
from io import BytesIO
from statistics import median
from typing import Any

import pandas as pd
from pydantic import ValidationError
from sqlalchemy import delete, select, update
from sqlalchemy.orm import Session

from app.core.errors import Conflict, ImportFailed, NotFound
from app.ml.predictor import Predictor
from app.models.plan import MilkDecision, WeeklyTarget
from app.models.truck import TruckTrip
from app.schemas.plan import (
    CauseKind,
    DecisionResult,
    ExtraTruck,
    MilkCause,
    MilkCheck,
    MundurInfo,
    Reduction,
    ShortageDecision,
    TargetOut,
    WeeklyImportResult,
    WeeklyTargetRow,
)
from app.schemas.truck import RowError, TripOut
from app.services.timeutil import production_day, utc_to_wib, wib_to_utc
from app.services.trucks import list_trips, planned_ready

COLUMNS = list(WeeklyTargetRow.model_fields)
FULL_MILK = {"FC", "WC", "SK"}  # Full Cream, WC, Skim = 100% susu; rasa (CH, ST) = 90%
# Stok susu di tangki 1 Nov 06.00, setara susu segar (file 02, sheet Opening Inventory).
SNAPSHOT_DAY, SNAPSHOT_STOCK_L = date(2026, 11, 1), 204_900.0
SJ_TRAVEL = {"FARM-01": 90, "FARM-02": 150, "FARM-03": 190}  # tempuh baku surat jalan


def milk_fraction(sku_id: str) -> float:
    return 1.0 if sku_id.split("-")[1] in FULL_MILK else 0.9


def read_targets(content: bytes) -> list[WeeklyTargetRow]:
    try:
        df = pd.read_excel(BytesIO(content), sheet_name=0)
    except Exception as exc:
        raise ImportFailed("File bukan Excel (.xlsx) yang bisa dibaca") from exc
    df = df.dropna(how="all")  # baris kosong berformat di template Excel diabaikan
    missing = [c for c in COLUMNS if c not in df.columns]
    if missing:
        raise ImportFailed("Kolom tidak ada: " + ", ".join(missing))
    rows, errors = [], []
    for i, rec in zip(df.index, df[COLUMNS].to_dict("records"), strict=True):
        clean: dict[str, Any] = {k: None if pd.isna(v) else v for k, v in rec.items()}
        try:
            rows.append(WeeklyTargetRow.model_validate(clean))
        except ValidationError as e:
            for err in e.errors():
                col = str(err["loc"][0]) if err["loc"] else "-"
                errors.append(RowError(baris=int(i) + 2, kolom=col, alasan=err["msg"]))
    if errors:
        raise ImportFailed("File tidak sesuai template", errors)
    if not rows:
        raise ImportFailed("File kosong")
    if len({(r.week, r.week_start_sunday) for r in rows}) > 1:
        raise ImportFailed("Satu file hanya boleh berisi satu minggu")
    if len({r.sku_id for r in rows}) < len(rows):
        raise ImportFailed("Ada SKU ganda dalam minggu yang sama")
    return rows


def save_targets(session: Session, rows: list[WeeklyTargetRow]) -> WeeklyImportResult:
    """Ganti target satu minggu. Keputusan lama minggu ini batal (hasil mundurnya di minggu depan
    dibuang); hasil mundur dari minggu lalu yang masuk minggu ini tetap ikut target baru."""
    week = rows[0].week
    carried = {
        t.sku_id: (t.carried_packs, t.carried_from_week, t.decision_id)
        for t in session.scalars(select(WeeklyTarget).where(WeeklyTarget.week == week))
        if t.carried_packs
    }
    session.execute(delete(WeeklyTarget).where(WeeklyTarget.week == week))
    session.execute(
        update(WeeklyTarget)
        .where(WeeklyTarget.week == week + 1, WeeklyTarget.carried_from_week == week)
        .values(carried_packs=0, carried_from_week=None, decision_id=None)
    )
    # ponytail: SKU yang hilang dari file baru ikut membuang hasil mundurnya (sama seperti decide).
    for r in rows:
        t = WeeklyTarget(**r.model_dump())
        if r.sku_id in carried:
            t.carried_packs, t.carried_from_week, t.decision_id = carried[r.sku_id]
        session.add(t)
    session.flush()
    return WeeklyImportResult(
        minggu=week,
        week_start_sunday=rows[0].week_start_sunday,
        jumlah_sku=len(rows),
        total_pack=sum(r.target_packs for r in rows),
        total_volume_l=sum(r.target_volume_l for r in rows),
    )


def week_rows(session: Session, week: int) -> list[WeeklyTarget]:
    rows = list(
        session.scalars(
            select(WeeklyTarget).where(WeeklyTarget.week == week).order_by(WeeklyTarget.sku_id)
        )
    )
    if not rows:
        raise NotFound(f"Target minggu {week} belum di-upload")
    return rows


def base_packs(t: WeeklyTarget) -> int:
    """Target minggu ini setelah dikurangi/dimundurkan, tanpa hasil mundur dari minggu lalu."""
    return t.adjusted_packs if t.adjusted_packs is not None else t.target_packs


def final_packs(t: WeeklyTarget) -> int:
    return base_packs(t) + t.carried_packs


def milk_per_pack(t: WeeklyTarget) -> float:
    return t.pack_size_ml / 1000 * milk_fraction(t.sku_id)


def targets_out(session: Session, week: int) -> list[TargetOut]:
    return [
        TargetOut(
            proposal_id=t.proposal_id,
            sku_id=t.sku_id,
            product_name=t.product_name,
            pack_size_ml=t.pack_size_ml,
            market=t.market,
            target_packs=t.target_packs,
            final_packs=final_packs(t),
            susu_l=round(final_packs(t) * milk_per_pack(t), 1),
            mundur_packs=t.carried_packs,
            mundur_dari_minggu=t.carried_from_week,
        )
        for t in week_rows(session, week)
    ]


def _window(week_start: date) -> tuple[datetime, datetime]:
    lo = wib_to_utc(datetime.combine(week_start, time(6)))
    return lo, lo + timedelta(days=7)


LABEL: dict[CauseKind, str] = {
    "selisih_timbang": "Selisih timbang (volume resmi − rencana)",
    "lab_gagal": "Truk tidak lolos lab",
    "tidak_datang": "Truk tidak datang",
    "pindah_minggu": "Susu siap lewat batas minggu (Minggu 06.00)",
    "dari_minggu_lain": "Susu dari minggu lain masuk minggu ini",
    "truk_tambahan": "Truk tambahan",
    "target_dikurangi": "Target dikurangi / dimundurkan (keputusan PPIC)",
    "mundur_masuk": "Mundur dari minggu lalu",
}


def _causes(
    trips: list[TripOut],
    base_in: set[str],
    now_in: list[TripOut],
    inside: Any,
    rows: list[WeeklyTarget],
) -> list[MilkCause]:
    """Perubahan sejak rencana awal. Rencana awal + Σ liter = selisih sekarang."""
    gone = ("tidak_datang", "ditolak")
    items: dict[CauseKind, list[tuple[str, float]]] = {
        "selisih_timbang": [
            (t.delivery_id, t.received_volume_l - t.planned_volume_l)
            for t in now_in
            if t.received_volume_l is not None and t.received_volume_l != t.planned_volume_l
        ],
        "lab_gagal": [
            (t.delivery_id, -t.planned_volume_l)
            for t in trips
            if t.status == "ditolak" and t.delivery_id in base_in
        ],
        "tidak_datang": [
            (t.delivery_id, -t.planned_volume_l)
            for t in trips
            if t.status == "tidak_datang" and t.delivery_id in base_in
        ],
        "pindah_minggu": [
            (t.delivery_id, -t.planned_volume_l)
            for t in trips
            if t.delivery_id in base_in and t.status not in gone and not inside(t.susu_siap.jam)
        ],
        "dari_minggu_lain": [
            (t.delivery_id, t.planned_volume_l)
            for t in now_in
            if t.origin == "impor" and t.delivery_id not in base_in
        ],
        "truk_tambahan": [
            (t.delivery_id, t.planned_volume_l) for t in now_in if t.origin == "tambahan"
        ],
    }
    out = [
        MilkCause(
            jenis=k, label=LABEL[k], liter=round(sum(v for _, v in xs), 1), truk=[i for i, _ in xs]
        )
        for k, xs in items.items()
        if xs
    ]
    cut = sum((t.target_packs - base_packs(t)) * milk_per_pack(t) for t in rows)
    carried = sum(t.carried_packs * milk_per_pack(t) for t in rows)
    totals: list[tuple[CauseKind, float]] = [("target_dikurangi", cut), ("mundur_masuk", -carried)]
    for kind, liter in totals:
        if round(liter, 1) != 0:
            out.append(MilkCause(jenis=kind, label=LABEL[kind], liter=round(liter, 1), truk=[]))
    return sorted(out, key=lambda c: c.liter)


def _carry_in(
    session: Session,
    predictor: Predictor,
    history: pd.DataFrame | None,
    week: int,
    start: date,
    now: datetime | None,
) -> tuple[float, bool]:
    """Sisa minggu lalu. Minggu 1 = Opening Inventory. Sampai neraca volume per tangki ada
    (#54/#55), minggu berikutnya = tersedia − kebutuhan minggu lalu (perkiraan, minimal 0)."""
    if start == SNAPSHOT_DAY:
        return SNAPSHOT_STOCK_L, False
    try:
        prev = milk_check(session, predictor, history, week - 1, now)
    except NotFound:
        return SNAPSHOT_STOCK_L, True
    return max(0.0, prev.selisih_l), True


def _mundur_info(session: Session, rows: list[WeeklyTarget], liter: float) -> MundurInfo | None:
    carried = [t for t in rows if t.carried_packs]
    if not carried or carried[0].carried_from_week is None:
        return None
    dec_id = next((t.decision_id for t in carried if t.decision_id is not None), None)
    dec = session.get(MilkDecision, dec_id) if dec_id is not None else None
    return MundurInfo(
        minggu=carried[0].carried_from_week,
        packs=sum(t.carried_packs for t in carried),
        liter=round(liter, 1),
        keputusan_id=dec_id,
        diputuskan=dec.decided_at if dec else None,
        penyebab=dec.penyebab if dec else "",
    )


def milk_check(
    session: Session,
    predictor: Predictor,
    history: pd.DataFrame | None,
    week: int,
    now: datetime | None = None,
) -> MilkCheck:
    """Cek susu cukup seminggu. Jendela Minggu 06.00 → Minggu 06.00 menurut jam susu siap."""
    rows = week_rows(session, week)
    start = rows[0].week_start_sunday
    lo, hi = _window(start)
    first, last = start - timedelta(days=1), start + timedelta(days=7)
    trips = list_trips(session, predictor, history, first, last, now)
    plan = planned_ready(session, predictor, history, first, last)

    def inside(jam: datetime | None) -> bool:
        return jam is not None and lo <= jam < hi

    now_in = [
        t for t in trips if t.status not in ("tidak_datang", "ditolak") and inside(t.susu_siap.jam)
    ]
    base_in = {
        t.delivery_id for t in trips if t.origin == "impor" and inside(plan.get(t.delivery_id))
    }
    received = [t for t in now_in if t.received_volume_l is not None]
    coming = [t for t in now_in if t.received_volume_l is None]
    diterima = float(sum(t.received_volume_l or 0 for t in received))
    akan = float(sum(t.planned_volume_l for t in coming))
    need_plan = sum(base_packs(t) * milk_per_pack(t) for t in rows)
    need_mundur = sum(t.carried_packs * milk_per_pack(t) for t in rows)
    need = need_plan + need_mundur
    sisa, perkiraan = _carry_in(session, predictor, history, week, start, now)
    available = sisa + diterima + akan
    gap = available - need
    baseline = (
        sisa
        + sum(t.planned_volume_l for t in trips if t.delivery_id in base_in)
        - sum(t.target_packs * milk_per_pack(t) for t in rows)
    )
    per_truck = median([t.planned_volume_l for t in now_in]) if now_in else 27_500
    packs = sum(final_packs(t) for t in rows)
    per_pack = need / packs if packs else 1.0
    return MilkCheck(
        minggu=week,
        week_start_sunday=start,
        sisa_minggu_lalu_l=round(sisa, 1),
        sisa_perkiraan=perkiraan,
        diterima_l=diterima,
        diterima_truk=len(received),
        akan_datang_l=akan,
        akan_datang_truk=len(coming),
        kebutuhan_plan_l=round(need_plan, 1),
        kebutuhan_mundur_l=round(need_mundur, 1),
        mundur_dari=_mundur_info(session, rows, need_mundur),
        kebutuhan_susu_l=round(need, 1),
        tersedia_l=round(available, 1),
        selisih_l=round(gap, 1),
        cukup=gap >= 0,
        status="cukup" if gap >= 0 else "tidak_cukup",
        rencana_awal_selisih_l=round(baseline, 1),
        penyebab=_causes(trips, base_in, now_in, inside, rows),
        saran_truk=0 if gap >= 0 else math.ceil(-gap / per_truck),
        kurang_pack=0 if gap >= 0 else math.ceil(-gap / per_pack),
    )


def proportional_cut(
    packs: dict[str, int], milk_per_pack: dict[str, float], deficit: float
) -> dict[str, int]:
    """Potong rata: semua SKU turun dengan persen yang sama sampai kekurangan susu tertutup."""
    total = sum(packs[k] * milk_per_pack[k] for k in packs)
    if deficit <= 0 or total <= 0:
        return {k: 0 for k in packs}
    share = min(1.0, deficit / total)
    return {k: min(p, math.ceil(p * share)) for k, p in packs.items()}


def reductions(session: Session, week: int, deficit: float) -> list[Reduction]:
    rows = week_rows(session, week)
    cut = proportional_cut(
        {t.sku_id: final_packs(t) for t in rows},
        {t.sku_id: milk_per_pack(t) for t in rows},
        deficit,
    )
    return [
        Reduction(
            sku_id=t.sku_id,
            dari=final_packs(t),
            jadi=final_packs(t) - cut[t.sku_id],
            kurang=cut[t.sku_id],
        )
        for t in rows
        if cut[t.sku_id] > 0
    ]


def truck_proposal(
    session: Session,
    predictor: Predictor,
    history: pd.DataFrame | None,
    week: int,
    now: datetime | None = None,
) -> list[ExtraTruck]:
    """Truk tambahan: jumlah = kekurangan ÷ volume truk, di jam ETA paling sepi minggu itu."""
    check = milk_check(session, predictor, history, week, now)
    if check.saran_truk == 0:
        return []
    lo, hi = _window(check.week_start_sunday)
    etas = [
        t.eta_delivery_note
        for t in session.scalars(
            select(TruckTrip).where(
                TruckTrip.eta_delivery_note >= lo, TruckTrip.eta_delivery_note < hi
            )
        )
    ]
    grid = [
        lo + timedelta(minutes=15 * k) for k in range(int((hi - lo).total_seconds() // 900) - 16)
    ]
    load = {g: sum(abs((e - g).total_seconds()) <= 7200 for e in etas) for g in grid}
    picks: list[datetime] = []
    for g in sorted(grid, key=lambda g: (load[g], g)):
        if all(abs((g - p).total_seconds()) >= 6 * 3600 for p in picks):
            picks.append(g)
        if len(picks) == check.saran_truk:
            break
    farms = list(SJ_TRAVEL)
    return [
        ExtraTruck(
            farm_id=farms[i % len(farms)],
            planned_departure_time=eta - timedelta(minutes=SJ_TRAVEL[farms[i % len(farms)]]),
        )
        for i, eta in enumerate(sorted(picks))
    ]


def _next_number(session: Session) -> int:
    ids = session.scalars(
        select(TruckTrip.delivery_id).where(TruckTrip.delivery_id.like("FUT-RDLV-%"))
    )
    nums = [int(i.rsplit("-", 1)[1]) for i in ids if i.rsplit("-", 1)[1].isdigit()]
    return max(nums, default=0) + 1


def add_trucks(session: Session, trucks: list[ExtraTruck], volume: int) -> list[str]:
    created = []
    n = _next_number(session)
    for k, t in enumerate(trucks):
        dep = t.planned_departure_time
        eta = dep + timedelta(minutes=SJ_TRAVEL.get(t.farm_id, 150))
        day = production_day(utc_to_wib(eta))
        trip_id = f"FUT-RDLV-{n + k:05d}"
        session.add(
            TruckTrip(
                delivery_id=trip_id,
                delivery_note_no=f"SJ-{t.farm_id[-2:]}-{day:%Y%m%d}-F{n + k:05d}",
                farm_id=t.farm_id,
                planned_departure_time=dep,
                planned_volume_l=volume,
                eta_delivery_note=eta,
                origin="tambahan",
            )
        )
        created.append(trip_id)
    session.flush()
    return created


def biggest_cause(check: MilkCheck) -> str:
    worst = next((c for c in check.penyebab if c.liter < 0), None)
    if worst is None:
        return "Rencana awal sudah kurang"
    n = f"{len(worst.truk)} truk, " if worst.truk else ""
    return f"{worst.label}: {n}−{-worst.liter:,.0f} L".replace(",", ".")


def decide(
    session: Session,
    predictor: Predictor,
    history: pd.DataFrame | None,
    week: int,
    decision: ShortageDecision,
    now: datetime | None = None,
) -> DecisionResult:
    check = milk_check(session, predictor, history, week, now)
    deficit = max(0.0, -check.selisih_l)
    nxt: dict[str, WeeklyTarget] = {}
    if decision.pilihan == "mundur":
        nxt = {
            t.sku_id: t
            for t in session.scalars(select(WeeklyTarget).where(WeeklyTarget.week == week + 1))
        }
        if not nxt:
            raise Conflict(
                f"Upload target minggu {week + 1} dulu supaya order bisa dipindah ke sana"
            )
    record = MilkDecision(
        week=week,
        pilihan=decision.pilihan,
        decided_at=now or datetime.now(UTC),
        kekurangan_l=deficit,
        penyebab=biggest_cause(check),
        packs=0,
    )
    session.add(record)
    session.flush()
    cuts: list[Reduction] = []
    created: list[str] = []
    if decision.pilihan in ("kurangi", "mundur"):
        cuts = reductions(session, week, deficit)
        # ponytail: SKU yang tidak ada di target minggu depan ikut terpotong tanpa dipindah.
        for c in cuts:
            if c.sku_id in nxt:
                t = nxt[c.sku_id]
                t.carried_packs += c.kurang
                t.carried_from_week = week
                t.decision_id = record.id
        rows = {t.sku_id: t for t in week_rows(session, week)}
        for c in cuts:
            t = rows[c.sku_id]
            t.adjusted_packs = max(0, c.jadi - t.carried_packs)
        record.packs = sum(c.kurang for c in cuts)
        session.flush()
    elif decision.pilihan == "tambah_truk":
        trucks = decision.truk or truck_proposal(session, predictor, history, week, now)
        n = check.diterima_truk + check.akan_datang_truk
        volume = round((check.diterima_l + check.akan_datang_l) / n) if n else 27_500
        created = add_trucks(session, trucks, volume)
    return DecisionResult(
        pilihan=decision.pilihan,
        pengurangan=cuts,
        truk_baru=created,
        cek=milk_check(session, predictor, history, week, now),
    )
