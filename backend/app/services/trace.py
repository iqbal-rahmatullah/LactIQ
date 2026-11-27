"""Telusur asal susu (#55, #56): perkiraan dari jam susu siap + aturan paling lama dipakai dulu.

LactIQ belum mencatat truk → tangki (tombol Selesai pompa belum ada), jadi susu dianggap tercampur
di stok bersama dan liter ke-x yang ditarik sterilizer berasal dari sumber yang paling lama siap.
"""

from bisect import bisect_right
from dataclasses import dataclass
from datetime import datetime, timedelta

import pandas as pd
from sqlalchemy.orm import Session

from app.core.errors import NotFound
from app.ml.predictor import Predictor
from app.models.schedule_version import ScheduleVersion
from app.schemas.trace import CampaignTrace, SourceShare, TruckTrace, TruckUse
from app.services import production, weekly
from app.services.trucks import list_trips
from app.solver.kampanye.model import Campaign, Problem

STEP = 5  # menit


@dataclass(frozen=True)
class Source:
    delivery_id: str | None  # None = sisa stok awal minggu
    farm_id: str | None
    ready_min: int
    volume_l: float


@dataclass
class Allocation:
    shares: list[dict[int, float]]  # per tarikan: indeks sumber → liter
    windows: dict[int, tuple[int, int]]  # per sumber: menit pertama & terakhir susunya ditarik


def allocate(sources: list[Source], draws: list[tuple[int, int, float]], until: int) -> Allocation:
    """Liter tiap sumber di tiap tarikan sampai menit `until` (paling lama siap dipakai dulu)."""
    bounds: list[float] = []
    total = 0.0
    for s in sources:
        total += s.volume_l
        bounds.append(total)
    out: list[dict[int, float]] = [{} for _ in draws]
    windows: dict[int, tuple[int, int]] = {}
    used = 0.0
    for t in range(0, until, STEP):
        parts = []
        for i, (a, b, liters) in enumerate(draws):
            lo, hi = max(a, t), min(b, t + STEP)
            if hi > lo:
                parts.append((i, liters * (hi - lo) / max(1, b - a)))
        step_total = sum(p for _, p in parts)
        if step_total <= 0:
            continue
        lo_x, hi_x = used, used + step_total
        k = bisect_right(bounds, lo_x)
        while k < len(sources) and (bounds[k - 1] if k else 0.0) < hi_x:
            overlap = min(hi_x, bounds[k]) - max(lo_x, bounds[k - 1] if k else 0.0)
            for i, p in parts:
                out[i][k] = out[i].get(k, 0.0) + overlap * p / step_total
            if overlap > 0:
                windows[k] = (windows.get(k, (t, t))[0], t + STEP)
            k += 1
        used = hi_x
    return Allocation(out, windows)


def _context(
    session: Session,
    predictor: Predictor,
    history: pd.DataFrame | None,
    week: int,
    now: datetime | None,
) -> tuple[ScheduleVersion, Problem, list[Campaign], list[Source]]:
    v = production.current(session, week)
    if v is None:
        raise NotFound(f"Belum ada jadwal berlaku minggu {week}")
    problem = production.problem_of(v)
    camps = sorted(production.campaigns_of(v), key=lambda c: (c.start_min, c.path_id))
    start = v.horizon_start
    check = weekly.milk_check(session, predictor, history, week, now)
    day0 = weekly.week_rows(session, week)[0].week_start_sunday
    trips = list_trips(
        session, predictor, history, day0 - timedelta(days=1), day0 + timedelta(days=7), now
    )
    sources = [Source(None, None, 0, check.sisa_minggu_lalu_l)]
    for trip in trips:
        jam = trip.susu_siap.jam
        if trip.status in ("tidak_datang", "ditolak") or jam is None:
            continue
        minute = int((jam - start).total_seconds() // 60) + production.READY_TO_SFP_MIN
        if 0 <= minute - production.READY_TO_SFP_MIN < problem.horizon_min:
            volume = float(trip.received_volume_l or trip.planned_volume_l)
            sources.append(Source(trip.delivery_id, trip.farm_id, minute, volume))
    sources.sort(key=lambda s: (s.ready_min, s.delivery_id or ""))
    return v, problem, camps, sources


def _draws(problem: Problem, camps: list[Campaign]) -> list[tuple[int, int, float]]:
    return [(c.start_min, c.end_min, production.milk_of(problem, c)) for c in camps]


def campaign_trace(
    session: Session,
    predictor: Predictor,
    history: pd.DataFrame | None,
    week: int,
    kode: str,
    now: datetime | None,
) -> CampaignTrace:
    v, problem, camps, sources = _context(session, predictor, history, week, now)
    out = production.to_out(session, v)
    target = next((c for c in out.kampanye if c.kode == kode), None)
    if target is None:
        raise NotFound(f"Kampanye {kode} tidak ada di jadwal berlaku minggu {week}")
    i = next(
        j
        for j, c in enumerate(camps)
        if c.path_id == target.path_id and c.start_min == target.mulai_menit
    )
    shares = allocate(sources, _draws(problem, camps), problem.horizon_min).shares[i]
    total = sum(shares.values()) or 1.0
    start = v.horizon_start
    rows = [
        SourceShare(
            delivery_id=sources[k].delivery_id,
            farm_id=sources[k].farm_id,
            siap=start + timedelta(minutes=sources[k].ready_min) if k else None,
            volume_l=round(sources[k].volume_l),
            liter=round(liters),
            porsi=liters / total,
        )
        for k, liters in sorted(shares.items(), key=lambda kv: sources[kv[0]].ready_min)
        if liters >= 1
    ]
    return CampaignTrace(
        kampanye=target, nama=out.nama_cairan.get(target.cairan, target.cairan), sumber=rows
    )


def truck_trace(
    session: Session,
    predictor: Predictor,
    history: pd.DataFrame | None,
    week: int,
    delivery_id: str,
    now: datetime | None,
) -> TruckTrace:
    v, problem, camps, sources = _context(session, predictor, history, week, now)
    k = next((i for i, s in enumerate(sources) if s.delivery_id == delivery_id), None)
    if k is None:
        raise NotFound(f"Truk {delivery_id} tidak punya susu siap di minggu {week}")
    src = sources[k]
    out = production.to_out(session, v)
    by_start = {(c.path_id, c.mulai_menit): c for c in out.kampanye}
    alloc = allocate(sources, _draws(problem, camps), problem.horizon_min)
    uses = []
    for i, c in enumerate(camps):
        liters = alloc.shares[i].get(k, 0.0)
        if liters >= 1:
            camp = by_start[(c.path_id, c.start_min)]
            uses.append(
                TruckUse(
                    kampanye=camp,
                    nama=out.nama_cairan.get(camp.cairan, camp.cairan),
                    liter=round(liters),
                )
            )
    start = v.horizon_start
    until = problem.horizon_min
    if now is not None:
        until = max(0, min(until, int((now - start).total_seconds() // 60)))
    used_now = sum(a.get(k, 0.0) for a in allocate(sources, _draws(problem, camps), until).shares)
    drawn = alloc.windows.get(k)
    week_target = sum(weekly.final_packs(t) for t in weekly.week_rows(session, week))
    return TruckTrace(
        delivery_id=delivery_id,
        farm_id=src.farm_id or "",
        volume_l=round(src.volume_l),
        siap=start + timedelta(minutes=src.ready_min),
        dipakai=uses,
        dipakai_mulai=start + timedelta(minutes=drawn[0]) if drawn else None,
        dipakai_selesai=start + timedelta(minutes=drawn[1]) if drawn else None,
        sisa_l=max(0, round(src.volume_l - used_now)) if src.ready_min <= until else 0,
        pack_ditahan=sum(u.kampanye.packs for u in uses),
        pack_satu_hari=round(week_target / 7),
    )
