"""Jadwal kampanye produksi (#38–#41): master + plan + truk → solver → versi → persetujuan."""

import re
import threading
from dataclasses import asdict, dataclass
from datetime import UTC, datetime, time, timedelta
from typing import Any

import pandas as pd
from sqlalchemy import select, update
from sqlalchemy.orm import Session

from app.core.errors import Conflict, Invalid, NotFound
from app.ml.predictor import Predictor
from app.models.master import Asset, AssetConnection, FinishedSku
from app.models.schedule_version import ScheduleVersion
from app.schemas.schedule_version import (
    CheckOut,
    CurvePoint,
    DraftIn,
    Metrics,
    PathOut,
    RunOut,
    ScheduleBundle,
    ScheduleVersionOut,
    SkuCover,
    SlotOut,
    VersionCampaignOut,
    ViolationOut,
)
from app.services import master, weekly
from app.services.timeutil import utc_to_wib, wib_to_utc
from app.services.trucks import list_trips
from app.solver.kampanye import checker, cpsat
from app.solver.kampanye.model import (
    Campaign,
    PathSpec,
    Problem,
    Rules,
    Run,
    SkuDemand,
    Solution,
    Supply,
    supply_at,
    timeline,
)
from app.solver.kampanye.model import (
    Metrics as SolverMetrics,
)

# Susu selesai degassing → siap di tangki simpan: 120 mnt tangki mentah → filler (dokumen tim)
# dikurangi 26 mnt langkah awal. Asumsi sampai ada catatan transfer per tangki (#31).
READY_TO_SFP_MIN = 94
PREP_MIN = 26  # isi aseptic tank 15 + startup filler 11 (median log 01/02)
HORIZON_MIN = 7 * 24 * 60
FLAVOUR = {"Chocolate": "Cokelat", "Strawberry": "Stroberi"}
MARKET = {"LOCAL": "lokal", "EXP": "ekspor"}
_solving = threading.Lock()


def _size(ml: int) -> str:
    return f"{ml // 1000} L" if ml % 1000 == 0 else f"{ml} ml"


def liquid_name(s: FinishedSku) -> str:
    return f"{s.product_family.split()[0]} {FLAVOUR.get(s.flavour, s.flavour)}"


def sku_name(s: FinishedSku) -> str:
    return f"{liquid_name(s)} {_size(s.pack_ml)} · {MARKET.get(s.market_variant, s.market_variant)}"


def paths_from_master(session: Session, variant_min: int) -> list[PathSpec]:
    """Satu jalur per aseptic tank: sterilizer pengisinya (dari pipa) + filler yang disuplainya."""
    assets = {a.asset_id: a for a in session.scalars(select(Asset))}
    pipes = session.scalars(select(AssetConnection)).all()
    tanks = sorted(a.asset_id for a in assets.values() if a.asset_type == "Aseptic Tank")
    out: list[PathSpec] = []
    for i, at_id in enumerate(tanks, start=1):
        at = assets[at_id]
        fillers = sorted(
            a.asset_id
            for a in assets.values()
            if a.asset_type == "Filling Line" and a.source_aseptic_tank_id == at_id
        )
        sts = sorted(
            p.source_asset_id
            for p in pipes
            if p.destination_asset_id == at_id
            and assets[p.source_asset_id].asset_type == "Sterilizer"
        )
        if not fillers or not sts:
            continue
        st = assets[sts[0]]
        filler_cip = max(assets[f].cip_duration_minutes or 0 for f in fillers)
        out.append(
            PathSpec(
                path_id=f"P{i}",
                sterilizer=st.asset_id,
                aseptic_tank=at_id,
                fillers=tuple(fillers),
                gap_min=max(
                    st.cip_duration_minutes or 0,
                    at.cip_duration_minutes or 0,
                    filler_cip + variant_min,
                ),
                draw_lph=round(st.process_speed_lph or 0),
                hold_min=round((at.holding_time_limit_hours or 8) * 60),
            )
        )
    return out


@dataclass
class Built:
    problem: Problem
    start: datetime
    names: dict[str, str]
    liquids: dict[str, str]
    notes: list[str]


def build_problem(
    session: Session,
    predictor: Predictor,
    history: pd.DataFrame | None,
    week: int,
    now: datetime | None,
) -> Built:
    settings = master.get_settings(session)
    rows = weekly.week_rows(session, week)
    start = wib_to_utc(datetime.combine(rows[0].week_start_sunday, time(6)))
    paths = paths_from_master(session, settings.changeover_variant_min)
    if not paths:
        raise Invalid("Master mesin belum diimpor: jalur sterilizer → aseptic tank → filler kosong")
    on_paths = {f for p in paths for f in p.fillers}
    catalog = {s.finished_sku_id: s for s in session.scalars(select(FinishedSku))}
    speeds = {
        a.asset_id: a.speed_packph or 0
        for a in session.scalars(select(Asset).where(Asset.asset_id.in_(on_paths)))
    }
    skus: list[SkuDemand] = []
    names: dict[str, str] = {}
    liquids: dict[str, str] = {}
    notes: list[str] = []
    for t in rows:
        packs = weekly.final_packs(t)
        s = catalog.get(t.sku_id)
        if packs <= 0:
            continue
        if s is None:
            notes.append(f"{t.sku_id} tidak ada di master SKU, tidak dijadwalkan")
            continue
        names[s.finished_sku_id] = sku_name(s)
        liquids[s.liquid_sku_id] = liquid_name(s)
        skus.append(
            SkuDemand(
                sku_id=s.finished_sku_id,
                liquid=s.liquid_sku_id,
                size=s.pack_size_code,
                market=s.market_variant,
                ml=s.pack_ml,
                milk_fraction=s.fresh_milk_fraction,
                fillers=tuple(f for f in s.lines if f in on_paths),
                target_packs=packs,
            )
        )
    check = weekly.milk_check(session, predictor, history, week, now)
    end = start + timedelta(minutes=HORIZON_MIN)
    day0 = rows[0].week_start_sunday
    ready: list[tuple[int, float]] = []
    for trip in list_trips(
        session, predictor, history, day0 - timedelta(days=1), day0 + timedelta(days=7), now
    ):
        jam = trip.susu_siap.jam
        if trip.status in ("tidak_datang", "ditolak") or jam is None or not start <= jam < end:
            continue
        minute = int((jam - start).total_seconds() // 60) + READY_TO_SFP_MIN
        ready.append((minute, float(trip.received_volume_l or trip.planned_volume_l)))
    ready.sort()
    # cumulative_l tanpa stok awal: solver menambahkan base_l sendiri
    cum, total = [], 0.0
    for _, vol in ready:
        total += vol
        cum.append(total)
    capacity = sum(
        a.capacity_l or 0
        for a in session.scalars(
            select(Asset).where(Asset.asset_type.in_(("Raw Milk Tank", "SFP Storage Tank")))
        )
    )
    problem = Problem(
        horizon_min=HORIZON_MIN,
        paths=tuple(paths),
        skus=tuple(skus),
        speed_packph=speeds,
        supply=Supply(
            times_min=tuple(m for m, _ in ready),
            cumulative_l=tuple(cum),
            base_l=check.sisa_minggu_lalu_l,
            stock_cap_l=capacity or None,
        ),
        rules=Rules(
            prep_min=PREP_MIN,
            variant_min=settings.changeover_variant_min,
            size_min=settings.changeover_size_min,
            paper_min=settings.changeover_paper_min,
        ),
        max_seconds=float(settings.solver_max_seconds),
    )
    return Built(problem, start, names, liquids, notes)


def _problem_json(p: Problem) -> dict[str, Any]:
    return asdict(p)


def _campaign(d: dict[str, Any]) -> Campaign:
    return Campaign(
        path_id=d["path_id"],
        liquid=d["liquid"],
        start_min=d["start_min"],
        end_min=d["end_min"],
        runs=tuple(Run(**r) for r in d["runs"]),
    )


def _problem(d: dict[str, Any]) -> Problem:
    sup = d["supply"]
    return Problem(
        horizon_min=d["horizon_min"],
        paths=tuple(PathSpec(**{**p, "fillers": tuple(p["fillers"])}) for p in d["paths"]),
        skus=tuple(SkuDemand(**{**s, "fillers": tuple(s["fillers"])}) for s in d["skus"]),
        speed_packph=d["speed_packph"],
        supply=None
        if sup is None
        else Supply(
            times_min=tuple(sup["times_min"]),
            cumulative_l=tuple(sup["cumulative_l"]),
            base_l=sup["base_l"],
            stock_cap_l=sup["stock_cap_l"],
        ),
        rules=Rules(**d["rules"]),
        groups=tuple(tuple(g) for g in d["groups"]),
        fixed=tuple(_campaign(c) for c in d["fixed"]),
        blocked={k: tuple((a, b) for a, b in v) for k, v in d["blocked"].items()},
        max_seconds=d["max_seconds"],
        workers=d["workers"],
        seed=d["seed"],
    )


def _metrics(m: SolverMetrics, sol: Solution | None, seconds: float) -> dict[str, Any]:
    return {
        "cakupan_pack": m.cover_packs,
        "cakupan_liter": m.cover_liters,
        "sku_penuh": m.skus_full,
        "sku_total": m.skus_total,
        "kampanye": m.campaigns,
        "ganti_jam": m.changeover_h,
        "filler_jalan_jam": m.filler_run_h,
        "susu_sisa_min_l": m.milk_min_slack_l,
        "susu_buang_l": sol.waste_l if sol else 0.0,
        "cakupan_greedy": sol.cover_greedy if sol else None,
        "batas_atas": sol.bound_cover if sol else None,
        "status_solver": sol.status if sol else "MANUAL",
        "detik": seconds,
        "packs": dict(m.packs),
    }


def _store(
    session: Session,
    week: int,
    source: str,
    built_problem: Problem,
    start: datetime,
    campaigns: tuple[Campaign, ...],
    result: dict[str, Any],
) -> ScheduleVersion:
    live = current(session, week)
    session.execute(
        update(ScheduleVersion)
        .where(ScheduleVersion.week == week, ScheduleVersion.status == "usulan")
        .values(status="arsip")
    )
    version = ScheduleVersion(
        week=week,
        status="usulan",
        source=source,
        parent_id=live.id if live else None,
        created_at=datetime.now(UTC),
        approved_at=None,
        horizon_start=start,
        problem=_problem_json(built_problem),
        campaigns=[asdict(c) for c in campaigns],
        result=result,
    )
    session.add(version)
    session.flush()
    return version


def solve_week(
    session: Session,
    predictor: Predictor,
    history: pd.DataFrame | None,
    week: int,
    now: datetime | None,
) -> ScheduleVersionOut:
    """Susun jadwal seminggu → usulan baru (usulan lama minggu itu diarsipkan)."""
    built = build_problem(session, predictor, history, week, now)
    if not _solving.acquire(blocking=False):
        raise Conflict("Penjadwal sedang menghitung jadwal lain. Coba lagi sebentar lagi.")
    try:
        sol = cpsat.solve(built.problem)
    finally:
        _solving.release()
    result = {
        **_metrics(sol.metrics, sol, sol.seconds),
        "catatan": [humanize(n, built.start) for n in (*built.notes, *sol.notes)],
        "nama": built.names,
        "cairan": built.liquids,
    }
    version = _store(session, week, "penjadwal", built.problem, built.start, sol.campaigns, result)
    return to_out(session, version)


def current(session: Session, week: int) -> ScheduleVersion | None:
    return session.scalar(
        select(ScheduleVersion).where(
            ScheduleVersion.week == week, ScheduleVersion.status == "berlaku"
        )
    )


def bundle(session: Session, week: int) -> ScheduleBundle:
    berlaku = current(session, week)
    usulan = session.scalar(
        select(ScheduleVersion)
        .where(ScheduleVersion.week == week, ScheduleVersion.status == "usulan")
        .order_by(ScheduleVersion.id.desc())
    )
    return ScheduleBundle(
        berlaku=to_out(session, berlaku) if berlaku else None,
        usulan=to_out(session, usulan) if usulan else None,
    )


def approve(session: Session, version_id: int) -> ScheduleVersionOut:
    """Usulan → berlaku, versi berlaku lama → arsip (satu transaksi)."""
    v = session.get(ScheduleVersion, version_id)
    if v is None:
        raise NotFound(f"Jadwal {version_id} tidak ada")
    if v.status != "usulan":
        raise Conflict(f"Jadwal {version_id} bukan usulan (status {v.status})")
    live = current(session, v.week)
    if (live.id if live else None) != v.parent_id:
        raise Conflict("Usulan ini basi: jadwal berlaku sudah berganti. Susun ulang dulu.")
    if live:
        live.status = "arsip"
        session.flush()
    v.status, v.approved_at = "berlaku", datetime.now(UTC)
    session.flush()
    return to_out(session, v)


def _draft(body: DraftIn) -> tuple[Campaign, ...]:
    return tuple(
        Campaign(
            path_id=c.path_id,
            liquid=c.cairan,
            start_min=c.mulai_menit,
            end_min=c.selesai_menit,
            runs=tuple(Run(sku_id=r.sku_id, filler=r.filler, minutes=r.menit) for r in c.runs),
        )
        for c in sorted(body.kampanye, key=lambda c: (c.path_id, c.mulai_menit))
    )


DAYS = ["Sen", "Sel", "Rab", "Kam", "Jum", "Sab", "Min"]


def clock(start: datetime, minute: int) -> str:
    wib = utc_to_wib(start + timedelta(minutes=minute))
    return f"{DAYS[wib.weekday()]} {wib:%H.%M}"


def humanize(text: str, start: datetime) -> str:
    """Solver menulis posisi sebagai "menit N" (sejak awal minggu); layar memakai jam WIB."""

    def at(m: re.Match[str]) -> str:
        a = clock(start, int(m.group(1)))
        return a if m.group(2) is None else f"{a}–{clock(start, int(m.group(2)))}"

    return re.sub(r"menit (\d+)(?:–(\d+))?", at, text)


def _violations(
    problem: Problem, start: datetime, camps: tuple[Campaign, ...]
) -> list[ViolationOut]:
    return [
        ViolationOut(
            aturan=v.rule,
            pesan=humanize(v.message, start),
            aset=v.asset,
            jam=None if v.at_min is None else start + timedelta(minutes=v.at_min),
        )
        for v in checker.check(problem, camps)
    ]


def check_draft(session: Session, body: DraftIn) -> CheckOut:
    """Pemeriksa aturan (#39) untuk jadwal seret manual; soal = soal versi dasarnya."""
    base = _version(session, body.dasar_id)
    problem = _problem(base.problem)
    camps = _draft(body)
    m = _metrics(checker.metrics(problem, camps), None, 0.0)
    return CheckOut(
        pelanggaran=_violations(problem, base.horizon_start, camps),
        metrik=Metrics(**{k: v for k, v in m.items() if k != "packs"}),
    )


def save_draft(session: Session, body: DraftIn) -> ScheduleVersionOut:
    """Jadwal manual jadi usulan hanya kalau lolos semua aturan."""
    base = _version(session, body.dasar_id)
    problem = _problem(base.problem)
    camps = _draft(body)
    if bad := _violations(problem, base.horizon_start, camps):
        raise Invalid(
            f"Belum bisa diusulkan: {bad[0].pesan}"
            + (f" (+{len(bad) - 1} lagi)" if len(bad) > 1 else "")
        )
    result = {
        **_metrics(checker.metrics(problem, camps), None, 0.0),
        "catatan": ["Disusun manual dari kanvas jadwal"],
        "nama": base.result.get("nama", {}),
        "cairan": base.result.get("cairan", {}),
    }
    version = _store(session, base.week, "manual", problem, base.horizon_start, camps, result)
    return to_out(session, version)


def _version(session: Session, version_id: int) -> ScheduleVersion:
    v = session.get(ScheduleVersion, version_id)
    if v is None:
        raise NotFound(f"Jadwal {version_id} tidak ada")
    return v


def milk_of(problem: Problem, c: Campaign) -> float:
    sku = {s.sku_id: s for s in problem.skus}
    return sum(
        r.minutes
        * problem.speed_packph[r.filler]
        / 60
        * sku[r.sku_id].ml
        / 1000
        * sku[r.sku_id].milk_fraction
        for r in c.runs
    )


def _curve(problem: Problem, camps: tuple[Campaign, ...], start: datetime) -> list[CurvePoint]:
    sup = problem.supply
    out = []
    for h in range(0, problem.horizon_min // 60 + 1):
        t = h * 60
        siap = 0.0
        if sup is not None:
            siap = supply_at(sup, t)
        pakai = sum(
            milk_of(problem, c)
            * min(1.0, max(0.0, (t - c.start_min) / max(1, c.end_min - c.start_min)))
            for c in camps
        )
        out.append(
            CurvePoint(jam=start + timedelta(minutes=t), siap_l=round(siap), pakai_l=round(pakai))
        )
    return out


def to_out(session: Session, v: ScheduleVersion) -> ScheduleVersionOut:
    problem = _problem(v.problem)
    camps = tuple(_campaign(c) for c in v.campaigns)
    start = v.horizon_start

    def at(minute: int) -> datetime:
        return start + timedelta(minutes=minute)

    gap = {p.path_id: p.gap_min for p in problem.paths}
    sku = {s.sku_id: s for s in problem.skus}
    speed = problem.speed_packph
    seq: dict[str, int] = {}
    kampanye = []
    for c in sorted(camps, key=lambda c: (c.start_min, c.path_id)):
        seq[c.path_id] = seq.get(c.path_id, 0) + 1
        slots = [
            SlotOut(
                filler=s.filler,
                jenis=s.kind,
                mulai=at(s.start_min),
                selesai=at(s.end_min),
                sku_id=s.sku_id,
                packs=round((s.end_min - s.start_min) * speed[s.filler] / 60)
                if s.kind == "isi"
                else 0,
            )
            for s in timeline(problem, c)
        ]
        runs = [
            RunOut(
                sku_id=r.sku_id,
                filler=r.filler,
                menit=r.minutes,
                packs=round(r.minutes * speed[r.filler] / 60),
            )
            for r in c.runs
        ]
        kampanye.append(
            VersionCampaignOut(
                kode=f"{c.path_id}-K{seq[c.path_id]:02d}",
                path_id=c.path_id,
                cairan=c.liquid,
                mulai=at(c.start_min),
                selesai=at(c.end_min),
                cip_selesai=at(c.end_min + gap[c.path_id]),
                mulai_menit=c.start_min,
                selesai_menit=c.end_min,
                susu_l=round(milk_of(problem, c), 1),
                packs=sum(r.packs for r in runs),
                runs=runs,
                slots=slots,
            )
        )
    r = v.result
    packs: dict[str, int] = r.get("packs", {})
    names: dict[str, str] = r.get("nama", {})
    live = current(session, v.week)
    return ScheduleVersionOut(
        id=v.id,
        minggu=v.week,
        status=v.status,  # type: ignore[arg-type]
        sumber=v.source,  # type: ignore[arg-type]
        induk_id=v.parent_id,
        basi=v.status == "usulan" and (live.id if live else None) != v.parent_id,
        dibuat=v.created_at,
        disetujui=v.approved_at,
        mulai=start,
        selesai=at(problem.horizon_min),
        jalur=[
            PathOut(
                path_id=p.path_id,
                sterilizer=p.sterilizer,
                aseptic_tank=p.aseptic_tank,
                fillers=list(p.fillers),
                gap_min=p.gap_min,
                hold_min=p.hold_min,
            )
            for p in problem.paths
        ],
        kampanye=kampanye,
        nama_cairan=r.get("cairan", {}),
        sku=sorted(
            (
                SkuCover(
                    sku_id=s.sku_id,
                    nama=names.get(s.sku_id, s.sku_id),
                    target=s.target_packs,
                    terjadwal=min(s.target_packs, int(packs.get(s.sku_id, 0))),
                )
                for s in sku.values()
            ),
            key=lambda c: (c.terjadwal - c.target, c.sku_id),
        ),
        kurva=_curve(problem, camps, start),
        metrik=Metrics(**{k: val for k, val in r.items() if k in Metrics.model_fields}),
        catatan=r.get("catatan", []),
    )


def problem_of(v: ScheduleVersion) -> Problem:
    return _problem(v.problem)


def campaigns_of(v: ScheduleVersion) -> list[Campaign]:
    return [_campaign(c) for c in v.campaigns]
