"""Neraca volume per hari produksi (06.00–06.00).

- Realisasi dari log pabrik 01/02/03 (#54). Selisih truk → tangki simpan tidak disebut loss
  sebelum dikonfirmasi mitra (#68).
- Rencana dari jadwal produksi CP-SAT yang berlaku (`plan`).
"""

from collections import defaultdict
from collections.abc import Mapping
from datetime import date, timedelta
from pathlib import Path

import pandas as pd
from sqlalchemy import delete, select
from sqlalchemy.orm import Session

from app.core.errors import NotFound
from app.models.master import FinishedSku
from app.models.neraca import NeracaDay
from app.models.schedule import ScheduleRun
from app.schemas.neraca import NeracaOut, NeracaPlanDay, NeracaPlanOut
from app.services.schedule import _active, _placed
from app.services.timeutil import utc_to_wib
from app.solver.data import Placed, Supply
from app.solver.validate import RAW_TANK_L

COLUMNS = [c.name for c in NeracaDay.__table__.columns if c.name != "day"]
DAY_MIN = 24 * 60


def _day(ts: pd.Series) -> pd.Series:
    """Hari produksi mulai 06.00: kejadian 05.59 masuk hari sebelumnya."""
    return (ts - pd.Timedelta(hours=6)).dt.date


def _milk_fraction(rows: pd.DataFrame, fractions: Mapping[str, float]) -> pd.Series:
    """Fraksi susu segar per baris tangki simpan.

    Asumsi: `product_name` di log 02 sama dengan nama produk di master (`FinishedSku`), jadi
    fraksinya diambil dari master. Produk yang tidak ada di master memakai aturan jenis proses:
    `... Blending` (cokelat/stroberi, ditambah premix) 0,9, lainnya 1,0.
    """
    rule = rows.processing_type.str.contains("Blending", na=False).map({True: 0.9, False: 1.0})
    return rows.product_name.map(dict(fractions)).fillna(rule).astype(float)


def daily_balance(
    recv: pd.DataFrame,
    proc: pd.DataFrame,
    fill: pd.DataFrame,
    fractions: Mapping[str, float] | None = None,
) -> pd.DataFrame:
    """Satu baris per hari produksi. Hari terakhir yang lognya terpotong ditandai tidak lengkap.

    `sfp_milk_l` = isi tangki simpan dalam setara susu segar (`fractions` = nama produk → fraksi
    dari master), supaya bisa dibandingkan langsung dengan susu yang diterima.
    """
    r = recv.dropna(subset=["degassing_end_time"]).assign(day=lambda d: _day(d.degassing_end_time))
    sfp = proc[(proc.activity == "Storage Filled") & (proc.machine_type == "SFP Storage Tank")]
    sfp = sfp.assign(milk_l=sfp.volume_l * _milk_fraction(sfp, fractions or {}))
    st = proc[proc.activity == "Sterilizing"]
    # satu run filler tercatat dua baris (Filling & Packing): pakai baris Filling saja
    run = fill[(fill.stage == "Filling") & (fill.activity == "Running")]
    parts = [
        r.groupby("day").agg(
            trucks=("delivery_id", "count"), received_l=("received_volume_l", "sum")
        ),
        sfp.assign(day=_day(sfp.start_time))
        .groupby("day")
        .agg(sfp_in_l=("volume_l", "sum"), sfp_milk_l=("milk_l", "sum")),
        st.assign(day=_day(st.start_time)).groupby("day").agg(sterilized_l=("volume_l", "sum")),
        run.assign(day=_day(run.start_time))
        .groupby("day")
        .agg(
            filled_l=("total_output_volume_l", "sum"),
            good_l=("output_volume_l", "sum"),
            reject_l=("output_reject_volume_l", "sum"),
            sample_l=("output_sampling_volume_l", "sum"),
            good_packs=("output_good_packs", "sum"),
        ),
    ]
    out = pd.concat(parts, axis=1).fillna(0.0)
    # log mulai/berhenti di tengah hari: hari pertama dan terakhir yang terpotong tidak lengkap
    first = max(recv.degassing_end_time.min(), fill.start_time.min())
    last = min(recv.degassing_end_time.max(), fill.end_time.max())
    start = pd.to_datetime(pd.Series(out.index, index=out.index)) + pd.Timedelta(hours=6)
    out["complete"] = (start >= first) & (start + pd.Timedelta(days=1) <= last)
    out = out[out.received_l > 0]
    out["trucks"] = out.trucks.astype(int)
    out["good_packs"] = out.good_packs.astype(int)
    return out.sort_index()


def read_logs(data_dir: Path) -> tuple[pd.DataFrame, pd.DataFrame, pd.DataFrame]:
    recv = pd.read_excel(data_dir / "03_Milk_Receiving_History.xlsx")
    proc = pd.read_excel(
        data_dir / "02_Processing_Transactions.xlsx", sheet_name="Processing Transactions"
    )
    fill = pd.read_excel(
        data_dir / "01_Filling_Machine_Transactions.xlsx", sheet_name="Filling Transactions"
    )
    return recv, proc, fill


def save(session: Session, table: pd.DataFrame) -> int:
    """Ganti seluruh isi neraca (idempoten)."""
    session.execute(delete(NeracaDay))
    session.add_all(
        NeracaDay(day=day, **{c: row[c] for c in COLUMNS}) for day, row in table.iterrows()
    )
    return len(table)


def milk_fractions(session: Session) -> dict[str, float]:
    """Nama produk → fraksi susu segar dari master (kosong kalau master belum diimpor)."""
    rows = session.execute(select(FinishedSku.product_name, FinishedSku.fresh_milk_fraction))
    return dict(rows.tuples().all())


def list_days(session: Session) -> list[NeracaOut]:
    rows = session.scalars(select(NeracaDay).order_by(NeracaDay.day)).all()
    return [NeracaOut.model_validate(r) for r in rows]


def plan_days(
    first_day: date, items: list[Placed], supply: list[Supply], stock: float, days: int = 7
) -> list[NeracaPlanDay]:
    """Neraca rencana per hari produksi; menit 0 = 06.00 hari pertama, isi tangki mentah = `stock`.

    Susu masuk tangki mentah pada jam susu siap dan ditarik thermizer pada `th_start` (kejadian di
    menit yang sama dijumlah dulu, sama seperti solver). Liter & pack filler dibagi menurut jam
    kalau potongan melewati 06.00. Kejadian di luar `days` hari tidak dihitung. Jam di atas
    kapasitas dihitung sampai 06.00 berikutnya (isi tetap sampai kejadian berikutnya), jadi bisa
    lebih besar dari `physical_checks` yang berhenti di kejadian terakhir.
    """
    end = days * DAY_MIN
    rows: list[dict[str, float]] = [defaultdict(float) for _ in range(days)]
    delta: dict[int, float] = defaultdict(float)
    for s in supply:
        if 0 <= s.at_min < end:
            r = rows[s.at_min // DAY_MIN]
            r["trucks"] += 1
            r["received_l"] += s.liters
            delta[s.at_min] += s.liters
    for i in items:
        if 0 <= i.th_start < end:
            r = rows[i.th_start // DAY_MIN]
            r["thermizer_l"] += i.chunk.milk_l
            r["sfp_in_l"] += i.chunk.liters
            delta[i.th_start] -= i.chunk.milk_l
        span = max(1, i.end - i.start)
        for d in range(max(0, i.start // DAY_MIN), min(days, -(-i.end // DAY_MIN))):
            share = (min(i.end, (d + 1) * DAY_MIN) - max(i.start, d * DAY_MIN)) / span
            rows[d]["filled_l"] += i.chunk.liters * share
            rows[d]["packs"] += i.chunk.packs * share
    out, level = [], stock
    for d, r in enumerate(rows):
        lo, hi = d * DAY_MIN, (d + 1) * DAY_MIN
        start = low = high = level
        over, last = 0, lo
        for t in sorted(t for t in delta if lo <= t < hi):
            if level > RAW_TANK_L:
                over += t - last
            level += delta[t]
            last, low, high = t, min(low, level), max(high, level)
        if level > RAW_TANK_L:
            over += hi - last
        out.append(
            NeracaPlanDay(
                day=first_day + timedelta(days=d),
                trucks=int(r["trucks"]),
                received_l=round(r["received_l"], 1),
                thermizer_l=round(r["thermizer_l"], 1),
                sfp_in_l=round(r["sfp_in_l"], 1),
                filled_l=round(r["filled_l"], 1),
                packs=round(r["packs"]),
                surplus_l=round(r["received_l"] - r["thermizer_l"], 1),
                raw_start_l=round(start, 1),
                raw_end_l=round(level, 1),
                raw_min_l=round(low, 1),
                raw_max_l=round(high, 1),
                raw_over_h=round(over / 60, 1),
            )
        )
    return out


def _stock(session: Session, run: ScheduleRun) -> float:
    """Isi tangki mentah awal minggu. Disimpan saat generate; usulan yang disetujui tidak
    menyimpannya, jadi diambil dari jadwal induknya."""
    r: ScheduleRun | None = run
    while r is not None:
        if "stok_awal_l" in r.summary:
            return float(r.summary["stok_awal_l"])
        r = session.get(ScheduleRun, r.parent_id) if r.parent_id else None
    return 0.0


def plan(session: Session, week: int) -> NeracaPlanOut:
    """Neraca rencana minggu itu dari jadwal produksi yang berlaku (susu = jam susu siap truk
    yang dipakai saat jadwal disusun)."""
    run = _active(session, week)
    if run is None:
        raise NotFound(f"Jadwal produksi minggu {week} belum disusun")
    items, _, _ = _placed(session, run)
    supply = [Supply(s["at_min"], s["liters"], s["ref"]) for s in run.supply]
    stock = _stock(session, run)
    return NeracaPlanOut(
        week=week,
        run_id=run.id,
        created_at=run.created_at,
        stock_l=round(stock, 1),
        raw_capacity_l=RAW_TANK_L,
        days=plan_days(utc_to_wib(run.week_start).date(), items, supply, stock),
    )
