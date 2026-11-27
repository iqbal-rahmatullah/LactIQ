"""Neraca harian per tahap dari log pabrik (#54).

Selisih truk → tangki simpan tidak disebut loss sebelum dikonfirmasi mitra (#68).
"""

from pathlib import Path

import pandas as pd
from sqlalchemy import delete, select
from sqlalchemy.orm import Session

from app.models.neraca import NeracaDay
from app.schemas.neraca import NeracaOut

COLUMNS = [c.name for c in NeracaDay.__table__.columns if c.name != "day"]


def _day(ts: pd.Series) -> pd.Series:
    """Hari produksi mulai 06.00: kejadian 05.59 masuk hari sebelumnya."""
    return (ts - pd.Timedelta(hours=6)).dt.date


def daily_balance(recv: pd.DataFrame, proc: pd.DataFrame, fill: pd.DataFrame) -> pd.DataFrame:
    """Satu baris per hari produksi. Hari terakhir yang lognya terpotong ditandai tidak lengkap."""
    r = recv.dropna(subset=["degassing_end_time"]).assign(day=lambda d: _day(d.degassing_end_time))
    sfp = proc[(proc.activity == "Storage Filled") & (proc.machine_type == "SFP Storage Tank")]
    st = proc[proc.activity == "Sterilizing"]
    # satu run filler tercatat dua baris (Filling & Packing): pakai baris Filling saja
    run = fill[(fill.stage == "Filling") & (fill.activity == "Running")]
    parts = [
        r.groupby("day").agg(
            trucks=("delivery_id", "count"), received_l=("received_volume_l", "sum")
        ),
        sfp.assign(day=_day(sfp.start_time)).groupby("day").agg(sfp_in_l=("volume_l", "sum")),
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


def list_days(session: Session) -> list[NeracaOut]:
    rows = session.scalars(select(NeracaDay).order_by(NeracaDay.day)).all()
    return [NeracaOut.model_validate(r) for r in rows]
