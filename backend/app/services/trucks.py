"""Trip truk di DB ↔ perkiraan LactIQ, dan tombol hari H (berurutan)."""

from collections.abc import Sequence
from datetime import date, datetime, timedelta

import pandas as pd
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.errors import Conflict, Invalid, NotFound
from app.ml.predictor import Predictor
from app.models.master import Asset, AssetConnection
from app.models.truck import TruckTrip
from app.schemas.truck import StageTime, TripOut, TruckEventIn, TruckStatus
from app.services.receiving import TIMES, predict_frame
from app.services.timeutil import production_day, utc_to_wib, wib_to_utc
from app.services.truck_import import day_bounds

SCHEDULE = [
    "delivery_id",
    "delivery_note_no",
    "farm_id",
    "origin",
    "planned_departure_time",
    "planned_volume_l",
    "eta_delivery_note",
]
EXTRA = ["bay_id", "lab_result", "no_show", "gross_weight_kg"]
# Urutan 10 tombol → kolom jam asli (nama kolom file 03).
STEPS = [
    ("berangkat", "actual_departure_time"),
    ("tiba", "actual_arrival_time"),
    ("timbang_masuk", "weigh_in_time"),
    ("sampel_mulai", "sampling_start_time"),
    ("sampel_selesai", "sampling_end_time"),
    ("lab", "lab_release_time"),
    ("masuk_bay", "bay_entry_time"),
    ("degassing_mulai", "degassing_start_time"),
    ("degassing_selesai", "degassing_end_time"),
    ("timbang_keluar", "weigh_out_time"),
]
STEP_OF = {name: k for k, (name, _) in enumerate(STEPS)} | {"lab_lolos": 5, "lab_gagal": 5}
BAYS = ["UB-01", "UB-02", "UB-03", "UB-04"]
BAY_DIBERESKAN = timedelta(minutes=10)
# Median riwayat: selesai degassing → timbang keluar.
KE_TIMBANG_KELUAR = timedelta(minutes=12)
RAW_TANK = "Raw Milk Tank"


def degasser_of(bay: str | None) -> str | None:
    """Jalur tetap master (asset_connections, 100% riwayat): UB-01/02 → DG-01, UB-03/04 → DG-02."""
    if bay is None:
        return None
    return "DG-01" if bay in ("UB-01", "UB-02") else "DG-02"


def raw_tanks_by_degasser(session: Session) -> dict[str, list[str]]:
    """Degasser → tangki susu mentah yang dialirinya, menurut pipa master (asset_connections)."""
    rows = session.execute(
        select(AssetConnection.source_asset_id, AssetConnection.destination_asset_id)
        .join(Asset, Asset.asset_id == AssetConnection.destination_asset_id)
        .where(Asset.asset_type == RAW_TANK)
        .order_by(AssetConnection.destination_asset_id)
    )
    out: dict[str, list[str]] = {}
    for src, dst in rows:
        out.setdefault(src, []).append(dst)
    return out


def _pilihan(ids: list[str]) -> str:
    return ids[0] if len(ids) == 1 else f"{', '.join(ids[:-1])}, atau {ids[-1]}"


def checked_tank(session: Session, degasser: str | None, tank: str | None) -> str | None:
    """Tangki tujuan wajib & harus tersambung ke degasser; degasser tanpa tangki = langsung TH."""
    tanks = raw_tanks_by_degasser(session).get(degasser or "", [])
    if not tanks:
        if tank is not None:
            raise Invalid(
                f"Susu dari {degasser} langsung ke thermizer, tidak masuk tangki susu mentah. "
                "Kosongkan pilihan tangki."
            )
        return None
    if tank is None:
        raise Invalid(f"Pilih tangki susu mentah tujuan: {_pilihan(tanks)}.")
    if tank not in tanks:
        raise Invalid(f"{tank} tidak tersambung ke {degasser}. Pilih {_pilihan(tanks)}.")
    return tank


def frame_of(trips: Sequence[TruckTrip]) -> pd.DataFrame:
    """Trip DB → tabel jam WIB tanpa zona (format data mitra)."""
    times = ["planned_departure_time", "eta_delivery_note", *TIMES]
    rows = []
    for t in trips:
        r = {c: getattr(t, c, None) for c in [*SCHEDULE, *TIMES, *EXTRA]}
        # Bay pesanan dipakai simulasi seperti bay tetap, supaya truk lain memesan bay lain.
        r["bay_id"] = t.bay_id or t.reserved_bay_id
        rows.append(
            {c: (utc_to_wib(v) if c in times and v is not None else v) for c, v in r.items()}
        )
    df = pd.DataFrame(rows)
    for c in times:
        df[c] = pd.to_datetime(df[c])
    return df


def _status(t: TruckTrip, p: pd.Series, now: datetime | None) -> TruckStatus:
    if t.no_show:
        return "tidak_datang"
    if t.lab_result == "gagal":
        return "ditolak"
    for col, status in (
        ("degassing_end_time", "selesai"),
        ("bay_entry_time", "bongkar"),
        ("sampling_end_time", "lab"),
        ("actual_arrival_time", "datang"),
    ):
        if getattr(t, col) is not None:
            return status  # type: ignore[return-value]
    if bool(p["anggap_rencana"]) and now is not None:
        # Truk lama tanpa catatan tombol: status mengikuti jam rencana yang sudah lewat.
        for col, status in (
            ("degassing_end_time", "selesai"),
            ("bay_entry_time", "bongkar"),
            ("sampling_end_time", "lab"),
            ("actual_arrival_time", "datang"),
        ):
            if not pd.isna(p[col]) and p[col] <= now:
                return status  # type: ignore[return-value]
        return "perjalanan"
    if t.actual_departure_time is not None:
        # case1: setelah berangkat, lewat 30 menit dari perkiraan tiba = Terlambat
        late = now is not None and now > p["tiba_awal"] + timedelta(minutes=30)
        return "telat" if late else "perjalanan"
    # belum berangkat 60 menit setelah jadwal berangkat = Terlambat
    planned = utc_to_wib(t.planned_departure_time)
    return "telat" if now is not None and now > planned + timedelta(minutes=60) else "terjadwal"


def _to_out(t: TruckTrip, p: pd.Series, now: datetime | None) -> TripOut:
    def at(col: str) -> datetime | None:
        v = p[col]
        return None if pd.isna(v) else wib_to_utc(v.to_pydatetime())

    def stage(col: str) -> StageTime:
        return StageTime(jam=at(col), asli=bool(p["asli_" + col]))

    def keluar() -> StageTime:
        if t.weigh_out_time is not None:
            return StageTime(jam=t.weigh_out_time, asli=True)
        siap = at("degassing_end_time")
        return StageTime(jam=None if siap is None else siap + KE_TIMBANG_KELUAR, asli=False)

    def band(lo: str, hi: str) -> tuple[datetime, datetime] | None:
        a, b = at(lo), at(hi)
        return None if a is None or b is None else (a, b)

    rejected = t.no_show or t.lab_result == "gagal"
    bay = None if rejected or not isinstance(p["bay_id"], str) else p["bay_id"]
    return TripOut(
        delivery_id=t.delivery_id,
        delivery_note_no=t.delivery_note_no,
        farm_id=t.farm_id,
        origin=t.origin,
        planned_departure_time=t.planned_departure_time,
        berangkat_awal=t.original_departure_time,
        planned_volume_l=t.planned_volume_l,
        eta_delivery_note=t.eta_delivery_note,
        status=_status(t, p, now),
        berangkat=stage("actual_departure_time"),
        tiba=stage("actual_arrival_time"),
        timbang_masuk=stage("weigh_in_time"),
        sampel_mulai=stage("sampling_start_time"),
        sampel_selesai=stage("sampling_end_time"),
        lab_lolos=stage("lab_release_time"),
        masuk_bay=stage("bay_entry_time"),
        degassing_mulai=stage("degassing_start_time"),
        susu_siap=stage("degassing_end_time"),
        timbang_keluar=keluar(),
        bay_id=bay,
        bay_pesanan=t.reserved_bay_id,
        degassing_id=t.degassing_id or degasser_of(bay),
        tank_id=t.tank_id,
        tiba_rentang=band("tiba_lo", "tiba_hi"),
        susu_siap_rentang=band("siap_lo", "siap_hi"),
        lab_result=t.lab_result,
        gross_weight_kg=t.gross_weight_kg,
        tare_weight_kg=t.tare_weight_kg,
        received_volume_l=t.received_volume_l,
        lebih_awal_mnt=early_minutes(t),
        dimajukan=t.advanced_at is not None,
    )


def trips_around(session: Session, first: date, last: date) -> list[TruckTrip]:
    """Trip hari produksi `first`..`last` ±1 hari (antrean dipengaruhi truk di sekitarnya)."""
    lo, hi = day_bounds(first - timedelta(days=1), last + timedelta(days=1))
    return list(
        session.scalars(
            select(TruckTrip)
            .where(TruckTrip.eta_delivery_note >= lo, TruckTrip.eta_delivery_note < hi)
            .order_by(TruckTrip.eta_delivery_note, TruckTrip.delivery_id)
        )
    )


def list_trips(
    session: Session,
    predictor: Predictor,
    history: pd.DataFrame | None,
    first: date,
    last: date,
    now: datetime | None,
) -> list[TripOut]:
    """Trip hari produksi `first`..`last` + perkiraan. Antrean dihitung dengan trip ±1 hari."""
    trips = trips_around(session, first, last)
    if not trips:
        return []
    now_wib = utc_to_wib(now) if now is not None else None
    pred = predict_frame(
        frame_of(trips), predictor, now=pd.Timestamp(now_wib) if now_wib else None, history=history
    )
    return [
        _to_out(t, pred.iloc[i], now_wib)
        for i, t in enumerate(trips)
        if first <= production_day(utc_to_wib(t.eta_delivery_note)) <= last
    ]


def planned_ready(
    session: Session,
    predictor: Predictor,
    history: pd.DataFrame | None,
    first: date,
    last: date,
) -> dict[str, datetime | None]:
    """Jam susu siap menurut jadwal yang diunggah saja (tanpa tombol, tanpa truk tambahan)."""
    lo, hi = day_bounds(first - timedelta(days=1), last + timedelta(days=1))
    trips = session.scalars(
        select(TruckTrip)
        .where(
            TruckTrip.eta_delivery_note >= lo,
            TruckTrip.eta_delivery_note < hi,
            TruckTrip.origin == "impor",
        )
        .order_by(TruckTrip.eta_delivery_note, TruckTrip.delivery_id)
    ).all()
    if not trips:
        return {}
    df = frame_of(trips)
    for c in TIMES:
        df[c] = pd.NaT
    df = df.assign(bay_id=None, lab_result=None, no_show=False, gross_weight_kg=None)
    ready = predict_frame(df, predictor, now=None, history=history)["degassing_end_time"]
    return {
        t.delivery_id: None if pd.isna(v) else wib_to_utc(v.to_pydatetime())
        for t, v in zip(trips, ready, strict=True)
    }


def early_minutes(t: TruckTrip) -> int | None:
    """Menit tiba lebih awal dari perkiraan LactIQ (None kalau tepat/telat/belum tiba)."""
    if t.expected_arrival_time is None or t.actual_arrival_time is None:
        return None
    early = round((t.expected_arrival_time - t.actual_arrival_time).total_seconds() / 60)
    return early if early >= 1 else None


def bay_holder(session: Session, bay: str, jam: datetime, skip: str) -> TruckTrip | None:
    """Truk yang masih memakai `bay` pada `jam`: bay baru bebas 10 mnt setelah degassing selesai."""
    for other in session.scalars(
        select(TruckTrip).where(
            TruckTrip.bay_id == bay,
            TruckTrip.bay_entry_time <= jam,
            TruckTrip.delivery_id != skip,
        )
    ):
        end = other.degassing_end_time
        if end is None or jam < end + BAY_DIBERESKAN:
            return other
    return None


def apply_event(session: Session, delivery_id: str, ev: TruckEventIn, jam: datetime) -> TruckTrip:
    """Catat satu tombol. `jam` = jam klik (UTC), dari server atau jam demo."""
    t = session.get(TruckTrip, delivery_id)
    if t is None:
        raise NotFound(f"Truk {delivery_id} tidak ada")
    if t.no_show or t.lab_result == "gagal":
        raise Conflict("Truk ini sudah tidak diproses (tidak datang / lab gagal)")
    if ev.jenis == "majukan":
        if early_minutes(t) is None or t.bay_entry_time is not None:
            raise Conflict("Majukan hanya untuk truk yang tiba lebih awal dan belum masuk bay")
        if ev.bay_id is not None:
            holder = bay_holder(session, ev.bay_id, jam, t.delivery_id)
            if holder is not None:
                raise Conflict(f"{ev.bay_id} masih dipakai {holder.delivery_id}")
            t.reserved_bay_id = ev.bay_id
        t.advanced_at = jam
        session.flush()
        return t
    if ev.jenis == "tidak_datang":
        if t.actual_arrival_time is not None:
            raise Conflict("Truk sudah tiba")
        t.no_show = True
        session.flush()
        return t
    k = STEP_OF[ev.jenis]
    col = STEPS[k][1]
    if getattr(t, col) is not None:
        raise Conflict(f"Langkah {ev.jenis} sudah tercatat")
    if k > 0:
        prev = getattr(t, STEPS[k - 1][1])
        if prev is None:
            raise Conflict(f"Tekan '{STEPS[k - 1][0]}' dulu")
        if jam < prev:
            raise Conflict("Jam tidak boleh lebih awal dari langkah sebelumnya")
    if ev.jenis == "timbang_masuk":
        if ev.gross_weight_kg is None:
            raise Invalid("Isi berat timbang masuk (truk + susu)")
        t.gross_weight_kg = ev.gross_weight_kg
    if ev.jenis in ("lab_lolos", "lab_gagal"):
        t.lab_result = "lolos" if ev.jenis == "lab_lolos" else "gagal"
    if ev.jenis == "masuk_bay":
        bay = ev.bay_id or t.reserved_bay_id
        if bay is None:
            raise Conflict("Pilih bay")
        holder = bay_holder(session, bay, jam, t.delivery_id)
        if holder is not None:
            free = [b for b in BAYS if bay_holder(session, b, jam, t.delivery_id) is None]
            hint = f" Bay kosong: {', '.join(free)}." if free else " Semua bay terisi."
            raise Conflict(f"{bay} masih dipakai {holder.delivery_id}.{hint}")
        t.bay_id = bay
    if ev.jenis == "degassing_mulai":
        t.degassing_id = degasser_of(t.bay_id)
    if ev.jenis == "degassing_selesai":
        t.tank_id = checked_tank(session, t.degassing_id, ev.tank_id)
    if ev.jenis == "timbang_keluar":
        if ev.tare_weight_kg is None:
            raise Invalid("Isi berat timbang keluar (truk kosong)")
        gross = t.gross_weight_kg
        if gross is None or ev.tare_weight_kg >= gross:
            raise Invalid("Berat timbang keluar harus lebih kecil dari timbang masuk")
        t.tare_weight_kg = ev.tare_weight_kg
        # 1 kg = 1 L (R2 0:09:09); cocok 100% dengan received_volume_l di riwayat.
        t.received_volume_l = gross - ev.tare_weight_kg
    setattr(t, col, jam)
    session.flush()
    return t
