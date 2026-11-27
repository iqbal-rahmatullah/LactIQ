"""Import Excel jadwal truk bulanan (format file mitra).

Satu baris salah → tidak ada yang disimpan (aturan backend no. 9).
"""

from datetime import date, datetime, timedelta
from io import BytesIO
from typing import Any

import pandas as pd
from pydantic import ValidationError
from sqlalchemy import delete, select
from sqlalchemy.orm import Session

from app.core.errors import ImportFailed
from app.models.truck import TruckTrip
from app.schemas.truck import ImportResult, RowError, TruckScheduleRow
from app.services.timeutil import production_day, wib_to_utc

COLUMNS = list(TruckScheduleRow.model_fields)
ACTUALS = [
    "actual_departure_time",
    "actual_arrival_time",
    "weigh_in_time",
    "sampling_end_time",
    "lab_release_time",
    "bay_entry_time",
    "degassing_end_time",
]


def read_rows(content: bytes) -> list[TruckScheduleRow]:
    try:
        df = pd.read_excel(BytesIO(content), sheet_name=0)
    except Exception as exc:
        raise ImportFailed("File bukan Excel (.xlsx) yang bisa dibaca") from exc
    df = df.dropna(how="all")  # baris kosong berformat di template Excel diabaikan
    missing = [c for c in COLUMNS if c not in df.columns]
    if missing:
        raise ImportFailed("Kolom tidak ada: " + ", ".join(missing))
    errors: list[RowError] = []
    rows: list[TruckScheduleRow] = []
    for i, rec in zip(df.index, df[COLUMNS].to_dict("records"), strict=True):
        clean: dict[str, Any] = {k: None if pd.isna(v) else v for k, v in rec.items()}
        try:
            rows.append(TruckScheduleRow.model_validate(clean))
        except ValidationError as e:
            for err in e.errors():
                col = str(err["loc"][0]) if err["loc"] else "-"
                errors.append(RowError(baris=int(i) + 2, kolom=col, alasan=err["msg"]))
    for i in df.index[df["delivery_id"].duplicated()]:
        errors.append(RowError(baris=int(i) + 2, kolom="delivery_id", alasan="delivery_id ganda"))
    if errors:
        raise ImportFailed("File tidak sesuai template", errors)
    if not rows:
        raise ImportFailed("File kosong")
    return rows


def day_bounds(first: date, last: date) -> tuple[datetime, datetime]:
    """Rentang UTC dari hari produksi `first` 06.00 WIB sampai hari sesudah `last` 06.00 WIB."""
    start = datetime.combine(first, datetime.min.time()) + timedelta(hours=6)
    end = datetime.combine(last, datetime.min.time()) + timedelta(days=1, hours=6)
    return wib_to_utc(start), wib_to_utc(end)


def save_schedule(session: Session, rows: list[TruckScheduleRow]) -> ImportResult:
    days = [production_day(r.eta_delivery_note) for r in rows]
    lo, hi = day_bounds(min(days), max(days))
    ids = {r.delivery_id for r in rows}
    existing = session.scalars(select(TruckTrip).where(TruckTrip.delivery_id.in_(ids))).all()
    taken = [t for t in existing if t.no_show or any(getattr(t, c) is not None for c in ACTUALS)]
    if taken:
        raise ImportFailed(
            "Trip yang sudah punya jam asli tidak boleh ditimpa",
            [
                RowError(baris=0, kolom="delivery_id", alasan=f"{t.delivery_id} sudah berjalan")
                for t in taken
            ],
        )
    # Ganti trip lama di rentang hari file (dan id yang sama), kecuali yang sudah berjalan.
    no_actual = [getattr(TruckTrip, c).is_(None) for c in ACTUALS] + [TruckTrip.no_show.is_(False)]
    in_range = (TruckTrip.eta_delivery_note >= lo) & (TruckTrip.eta_delivery_note < hi)
    cond = [in_range | TruckTrip.delivery_id.in_(ids), *no_actual]
    replaced = len(session.scalars(select(TruckTrip.delivery_id).where(*cond)).all())
    session.execute(delete(TruckTrip).where(*cond))
    session.add_all(
        TruckTrip(
            delivery_id=r.delivery_id,
            delivery_note_no=r.delivery_note_no,
            farm_id=r.farm_id,
            planned_departure_time=wib_to_utc(r.planned_departure_time),
            planned_volume_l=r.planned_volume_l,
            eta_delivery_note=wib_to_utc(r.eta_delivery_note),
        )
        for r in rows
    )
    session.flush()
    return ImportResult(
        jumlah=len(rows), hari_mulai=min(days), hari_selesai=max(days), diganti=replaced
    )
