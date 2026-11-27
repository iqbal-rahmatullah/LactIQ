"""Jadwal berangkat bebas antre bay (saran mentor: truk yang belum berangkat boleh dimundurkan).

Riwayat Mei–Okt: antre bay rata-rata 22 mnt karena jadwal bergelombang (±20 truk ber-ETA
06.00–08.00, padahal 4 bay hanya menerima ±1 truk tiap 13 mnt). Truk yang diperkirakan antre
dimundurkan supaya tiba tepat saat bay kosong: antrean pindah dari pabrik ke farm, jam masuk bay
dan susu siap tetap. Perkiraan memakai mesin yang sama dengan halaman Jadwal truk (mode rencana).
"""

from collections.abc import Callable
from datetime import date, datetime, timedelta

import numpy as np
import pandas as pd
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.errors import Conflict, Invalid, NotFound
from app.ml.predictor import Predictor
from app.ml.simulate import KE_TIMBANGAN, KE_TITIK_SAMPEL
from app.models.truck import TruckTrip
from app.schemas.truck import BayPlanOut, BayShiftIn, BayShiftOut
from app.services.receiving import predict_frame
from app.services.timeutil import production_day, utc_to_wib, wib_to_utc
from app.services.trucks import frame_of, trips_around

MAX_ROUNDS = 30


def _minutes(a: pd.Series, b: pd.Series) -> np.ndarray:
    """Menit a − b per baris; jam kosong (truk tidak ke bay / tidak datang) → 0."""
    return np.nan_to_num(np.asarray((a - b).dt.total_seconds() / 60, dtype=float))


def bay_wait(out: pd.DataFrame) -> np.ndarray:
    """Menit antre bay per truk (lolos lab → masuk bay)."""
    return _minutes(out["bay_entry_time"], out["lab_release_time"])


def shifted(df: pd.DataFrame, minutes: np.ndarray) -> pd.DataFrame:
    """Jadwal dengan jam berangkat (dan ETA surat jalan) dimundurkan `minutes` menit."""
    out = df.copy()
    d = pd.to_timedelta(minutes, unit="min")
    out["planned_departure_time"] = out["planned_departure_time"] + d
    out["eta_delivery_note"] = out["eta_delivery_note"] + d
    return out


def shift_until_free(
    df: pd.DataFrame,
    predict: Callable[[pd.DataFrame], pd.DataFrame],
    movable: np.ndarray,
    rounds: int = MAX_ROUNDS,
) -> tuple[np.ndarray, pd.DataFrame, pd.DataFrame]:
    """Menit geser tiap truk + perkiraan sebelum dan sesudah digeser.

    Truk yang antre bay dimundurkan sebesar antre bay + antre sebelum lab (timbangan, titik
    sampel), jadi lolos lab tepat saat bay kosong. Urutan masuk bay tetap (lolos lab duluan masuk
    duluan), jadi ini geser terkecil dan jam masuk bay tidak berubah. Diulang karena truk yang
    digeser mengubah antrean timbangan/titik sampel truk lain.
    """
    shift = np.zeros(len(df))
    before = out = predict(df)
    for _ in range(rounds):
        wait = bay_wait(out)
        need = movable & (wait >= 1)
        if not need.any():
            break
        pre = _minutes(out["weigh_in_time"], out["actual_arrival_time"]) - KE_TIMBANGAN
        pre += _minutes(out["sampling_start_time"], out["weigh_in_time"]) - KE_TITIK_SAMPEL
        shift[need] += wait[need] + np.maximum(pre[need], 0)
        out = predict(shifted(df, shift))
    return shift, before, out


def can_shift(t: TruckTrip, now: datetime | None) -> bool:
    """Hanya truk yang belum berangkat (dan jadwalnya belum lewat) yang boleh dimundurkan."""
    if t.actual_departure_time is not None or t.no_show:
        return False
    return now is None or t.planned_departure_time >= now


def bay_plan(
    session: Session,
    predictor: Predictor,
    history: pd.DataFrame | None,
    first: date,
    last: date,
    now: datetime | None = None,
) -> BayPlanOut:
    """Usulan jam berangkat baru untuk hari produksi `first`..`last` (konteks ±1 hari)."""
    if last < first:
        raise Invalid("Tanggal sampai tidak boleh sebelum tanggal mulai")
    trips = trips_around(session, first, last)
    inside = np.array(
        [first <= production_day(utc_to_wib(t.eta_delivery_note)) <= last for t in trips],
        dtype=bool,
    )
    empty = BayPlanOut(
        mulai=first,
        sampai=last,
        truk=0,
        bentrok=0,
        antre_mnt=0,
        sisa_bentrok=0,
        sisa_antre_mnt=0,
        susu_siap_geser_mnt=0.0,
        tidak_bisa_digeser=[],
        geser=[],
    )
    if not inside.any():  # truk hari tetangga hanya konteks
        return empty
    movable = inside & np.array([can_shift(t, now) for t in trips])
    shift, before, after = shift_until_free(
        frame_of(trips),
        lambda f: predict_frame(f, predictor, now=None, history=history),
        movable,
    )
    w0, w1 = bay_wait(before), bay_wait(after)
    ready = _minutes(after["degassing_end_time"], before["degassing_end_time"])

    def at(out: pd.DataFrame, col: str, i: int) -> datetime | None:
        v = out[col].iloc[i]
        return None if pd.isna(v) else wib_to_utc(v.to_pydatetime())

    rows = []
    for i in map(int, np.flatnonzero(shift > 0)):
        t, d = trips[i], timedelta(minutes=float(shift[i]))
        bay = after["bay_id"].iloc[i]
        rows.append(
            BayShiftOut(
                delivery_id=t.delivery_id,
                farm_id=t.farm_id,
                planned_volume_l=t.planned_volume_l,
                berangkat_lama=t.planned_departure_time,
                berangkat_baru=t.planned_departure_time + d,
                geser_mnt=round(float(shift[i])),
                eta_baru=t.eta_delivery_note + d,
                antre_lama_mnt=round(float(w0[i])),
                bay_id=bay if isinstance(bay, str) else None,
                masuk_bay=at(after, "bay_entry_time", i),
                susu_siap_lama=at(before, "degassing_end_time", i),
                susu_siap_baru=at(after, "degassing_end_time", i),
            )
        )
    return empty.model_copy(
        update={
            "truk": int(inside.sum()),
            "bentrok": int((inside & (w0 >= 1)).sum()),
            "antre_mnt": round(float(w0[inside].sum())),
            "sisa_bentrok": int((inside & (w1 >= 1)).sum()),
            "sisa_antre_mnt": round(float(w1[inside].sum())),
            "susu_siap_geser_mnt": round(float(ready[inside].mean()), 1),
            "tidak_bisa_digeser": [
                trips[i].delivery_id for i in np.flatnonzero(inside & ~movable & (w1 >= 1))
            ],
            "geser": rows,
        }
    )


def _minute(dt: datetime) -> datetime:
    return dt.replace(second=0, microsecond=0)


def apply_shifts(session: Session, changes: list[BayShiftIn], now: datetime | None = None) -> int:
    """Simpan jam berangkat baru (ETA surat jalan ikut bergeser). Semua atau tidak sama sekali.

    Hanya boleh mundur dari jadwal awal (sebelum digeser LactIQ); kembali ke jadwal awal =
    batal geser. Truk yang sudah berangkat (atau jadwal berangkatnya lewat `now`) tidak bisa
    diubah.
    """
    ids = [c.delivery_id for c in changes]
    if len(set(ids)) != len(ids):
        raise Invalid("delivery_id ganda di daftar perubahan")
    trips = {
        t.delivery_id: t
        for t in session.scalars(select(TruckTrip).where(TruckTrip.delivery_id.in_(ids)))
    }
    plan: list[tuple[TruckTrip, datetime]] = []
    for c in changes:
        t = trips.get(c.delivery_id)
        if t is None:
            raise NotFound(f"Truk {c.delivery_id} tidak ada")
        if not can_shift(t, now):
            raise Conflict(
                f"{t.delivery_id} sudah berangkat, tidak datang, atau jam berangkatnya sudah"
                " lewat. Jamnya tetap."
            )
        start = t.original_departure_time or t.planned_departure_time
        new = wib_to_utc(c.planned_departure_time)
        if _minute(new) < _minute(start):
            jam = f"{utc_to_wib(start):%d/%m %H.%M}"
            raise Invalid(f"{t.delivery_id}: jam berangkat hanya boleh mundur dari {jam} WIB")
        plan.append((t, start if _minute(new) == _minute(start) else new))
    for t, new in plan:
        start = t.original_departure_time or t.planned_departure_time
        t.eta_delivery_note += new - t.planned_departure_time
        t.planned_departure_time = new
        t.original_departure_time = None if new == start else start
    session.flush()
    return len(plan)
