"""Isi tangki susu mentah (RMT): masuk tercatat, keluar perkiraan.

Masuk = truk yang dicatat lewat tombol Selesai degassing (tangki + jam pompa). Keluar = tarikan
thermizer di jadwal berlaku, dibagi seperti telusur asal susu (`trace.allocate`): susu paling lama
siap dipakai dulu, lintas tangki (termasuk stok awal & truk yang tangkinya belum dicatat). Susu
lewat DG-02 langsung ke thermizer, jadi tidak pernah masuk RMT.
"""

from dataclasses import dataclass
from datetime import datetime, time, timedelta

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.models.master import Asset
from app.models.schedule import ScheduleItem, ScheduleRun
from app.schemas.raw_tank import RawTankOut, RawTanksOut, RawTankTruckOut
from app.services.schedule_view import _stock, _supply, milk_sources, thermizer_draws
from app.services.timeutil import production_day, utc_to_wib, wib_to_utc
from app.services.trace import Source, allocate
from app.services.trucks import RAW_TANK, raw_tanks_by_degasser

NO_SCHEDULE = (
    "Belum ada jadwal produksi berlaku minggu ini, jadi susu keluar belum diperkirakan: "
    "isi = semua susu yang tercatat masuk sejak Minggu 06.00."
)


@dataclass(frozen=True)
class TankSpec:
    tank_id: str
    name: str
    capacity_l: float | None
    hold_hours: float | None
    degassers: list[str]


def _l(x: float) -> str:
    return f"{round(x):,}".replace(",", ".")


def _jam(h: float) -> str:
    return f"{h:.1f}".replace(".", ",").removesuffix(",0")


def tank_view(
    tanks: list[TankSpec],
    sources: list[Source],
    draws: list[tuple[int, int, float]],
    origin: datetime,
    now: datetime,
) -> list[RawTankOut]:
    """Isi tiap tangki pada `now`: sisa susu truk tercatat setelah tarikan sampai `now`."""
    now_min = int((now - origin).total_seconds() // 60)
    used = [0.0] * len(sources)
    for share in allocate(sources, draws, max(0, now_min)).shares:
        for k, liters in share.items():
            used[k] += liters
    out = []
    for tank in tanks:
        rows = [
            (s, s.volume_l - used[k])
            for k, s in enumerate(sources)
            if s.tank_id == tank.tank_id and s.ready_min <= now_min and s.volume_l - used[k] >= 1
        ]
        masuk = sum(s.volume_l for s, _ in rows)
        isi = sum(left for _, left in rows)
        cap = tank.capacity_l
        age = (now_min - min(s.ready_min for s, _ in rows)) / 60 if rows else None
        warn = []
        if cap and isi > cap:
            warn.append(f"Isi ≈ {_l(isi)} L melebihi kapasitas {_l(cap)} L.")
        if age is not None and tank.hold_hours is not None and age > tank.hold_hours:
            warn.append(
                f"Susu tertua sudah {_jam(age)} jam di tangki, "
                f"lewat batas diam {_jam(tank.hold_hours)} jam."
            )
        out.append(
            RawTankOut(
                tank_id=tank.tank_id,
                nama=tank.name,
                degasser=tank.degassers,
                kapasitas_l=None if cap is None else round(cap),
                batas_diam_jam=tank.hold_hours,
                isi_l=round(isi),
                persen=round(isi / cap, 4) if cap else 0.0,
                masuk_l=round(masuk),
                keluar_l=round(masuk) - round(isi),
                umur_tertua_jam=None if age is None else round(age, 1),
                truk=[
                    RawTankTruckOut(
                        delivery_id=s.delivery_id or "",
                        farm_id=s.farm_id or "",
                        masuk=origin + timedelta(minutes=s.ready_min),
                        volume_l=round(s.volume_l),
                        sisa_l=round(left),
                    )
                    for s, left in rows
                ],
                peringatan=warn,
            )
        )
    return out


def _week_start(now: datetime) -> datetime:
    """Minggu 06.00 WIB terakhir (awal minggu produksi)."""
    day = production_day(utc_to_wib(now))
    sunday = day - timedelta(days=(day.weekday() + 1) % 7)
    return wib_to_utc(datetime.combine(sunday, time(6)))


def raw_tanks(session: Session, now: datetime) -> RawTanksOut:
    """Semua RMT di master; keluar dari jadwal berlaku minggu yang memuat `now` (UTC)."""
    feeds: dict[str, list[str]] = {}
    for dg, ids in raw_tanks_by_degasser(session).items():
        for tid in ids:
            feeds.setdefault(tid, []).append(dg)
    specs = [
        TankSpec(
            a.asset_id,
            a.asset_name,
            a.capacity_l,
            a.holding_time_limit_hours,
            feeds.get(a.asset_id, []),
        )
        for a in session.scalars(
            select(Asset).where(Asset.asset_type == RAW_TANK).order_by(Asset.asset_id)
        )
    ]
    run = session.scalars(
        select(ScheduleRun)
        .where(
            ScheduleRun.status == "aktif",
            ScheduleRun.week_start <= now,
            ScheduleRun.week_start > now - timedelta(days=7),
        )
        .order_by(ScheduleRun.id.desc())
    ).first()
    if run is None:
        origin = _week_start(now)
        sources = milk_sources(session, origin, [], 0.0)
        tangki = tank_view(specs, sources, [], origin, now)
        return RawTanksOut(sekarang=now, jadwal_id=None, tangki=tangki, catatan=[NO_SCHEDULE])
    items = sorted(
        session.scalars(select(ScheduleItem).where(ScheduleItem.run_id == run.id)),
        key=lambda i: i.thermizer_start,
    )
    sources = milk_sources(session, run.week_start, _supply(run), _stock(session, run))
    draws = thermizer_draws(items, run.week_start)
    tangki = tank_view(specs, sources, draws, run.week_start, now)
    return RawTanksOut(sekarang=now, jadwal_id=run.id, tangki=tangki, catatan=[])
