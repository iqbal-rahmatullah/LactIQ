"""Perkiraan jam tiap tahap per truk: lama tahap (model ML/median) + simulasi antrean.

Mode rencana: belum ada jam asli, semua dari jadwal. Mode hari H: jam asli dari tombol mengunci
tahap yang sudah lewat, tahap sesudahnya ditebak ulang dari kondisi saat itu. Semua jam di modul
ini = WIB tanpa zona (sama dengan data mitra); konversi UTC ada di router.
"""

import json
from functools import lru_cache
from pathlib import Path

import numpy as np
import pandas as pd

from app.core.config import get_settings
from app.ml.dataset import minutes
from app.ml.live import DUR, live_features, sim_remaining
from app.ml.predictor import NOISE, Predictor
from app.ml.simulate import Truck, simulate
from app.ml.stages import complete, load_history

DONE = [
    "weigh_in_time",
    "sampling_start_time",
    "sampling_end_time",
    "lab_release_time",
    "bay_entry_time",
    "degassing_start_time",
    "degassing_end_time",
]
TIMES = ["actual_departure_time", "actual_arrival_time", *DONE]
STALE_MIN = 4 * 60  # menit
CHAMPIONS = Path(__file__).parents[1] / "ml" / "champions.json"
# Rentang P10–P90 (menit) bila riset belum menulis champions.json.
DEFAULT_RANGES = {
    "tiba_rencana": [-40.0, 40.0],
    "tiba_setelah_berangkat": [-20.0, 20.0],
    "susu_siap_rencana": [-45.0, 50.0],
    "susu_siap_setelah_tiba": [-15.0, 20.0],
}


@lru_cache
def get_predictor() -> Predictor:
    """Model per tahap dari MODEL_DIR (dimuat sekali per proses)."""
    return Predictor(get_settings().model_dir)


@lru_cache
def get_history() -> pd.DataFrame | None:
    """Riwayat mitra untuk fitur 'riwayat terbaru' (None kalau DATA_DIR tidak diisi)."""
    data_dir = get_settings().data_dir
    return load_history(data_dir) if data_dir is not None else None


def ranges() -> dict[str, list[float]]:
    if CHAMPIONS.exists():
        found: dict[str, list[float]] = json.loads(CHAMPIONS.read_text()).get("rentang", {})
        return {**DEFAULT_RANGES, **found}
    return DEFAULT_RANGES


def _ts(m: np.ndarray) -> pd.Series:
    return pd.Series(pd.to_datetime(m, unit="m")).dt.round("1min")


def predict_frame(
    trips: pd.DataFrame,
    predictor: Predictor,
    now: pd.Timestamp | None,
    history: pd.DataFrame | None = None,
) -> pd.DataFrame:
    """Jam perkiraan/asli tiap tahap untuk `trips` (kolom jadwal + jam asli, NaT = belum)."""
    trips = complete(trips.reset_index(drop=True))
    hist = complete(history.tail(400)) if history is not None else trips.iloc[:0]
    frame = pd.concat([hist, trips], ignore_index=True)
    rows = np.arange(len(hist), len(frame))
    t_now = None if now is None else float(minutes(pd.Series([now]))[0])
    cutoff = np.full(len(frame), np.inf if t_now is None else t_now)
    dur = {
        t: predictor.predict(t, frame, rows, cutoff)
        for t in ["telat_sj", "ambil_sampel", "uji_lab", "degassing"]
    }
    m = {c: minutes(trips[c]) for c in ["eta_delivery_note", *TIMES]}
    dep, arr = m["actual_departure_time"], m["actual_arrival_time"]
    departed, arrived = ~np.isnan(dep), ~np.isnan(arr)
    tempuh = predictor.median("tempuh", trips["farm_id"])
    if departed.any():
        at_dep = minutes(frame["actual_departure_time"])
        tempuh[departed] = predictor.predict("tempuh", frame, rows[departed], at_dep)
    arrival = np.where(
        arrived, arr, np.where(departed, dep + tempuh, m["eta_delivery_note"] + dur["telat_sj"])
    )
    estimate = arrival.copy()  # sebelum dijepit ke "sekarang": dasar tanda Terlambat
    # Truk tanpa catatan tombol yang seharusnya sudah tiba > 4 jam lalu dianggap berjalan sesuai
    # rencana; kalau ikut dijepit ke "sekarang", semua truk lama menumpuk jadi antrean palsu.
    stale = np.zeros(len(trips), dtype=bool)
    queue_arrival = arrival
    if t_now is not None:
        stale = ~arrived & ~departed & (estimate < t_now - STALE_MIN)
        arrival = np.where(arrived | stale, arrival, np.maximum(arrival, t_now))
        # Di antrean, truk yang belum tiba paling cepat tiba menit berikutnya: tidak menyalip
        # truk yang baru menekan Tiba.
        queue_arrival = np.where(arrived | stale, arrival, np.maximum(arrival, t_now + 1))

    no_show = trips.get("no_show", pd.Series(False, index=trips.index)).fillna(False).to_numpy(bool)
    bay_id = trips.get("bay_id", pd.Series(None, index=trips.index))
    rejected = (trips.get("lab_result", pd.Series(None, index=trips.index)) == "gagal").to_numpy()
    active = np.flatnonzero(~no_show)

    def make_trucks(arrive: np.ndarray) -> list[Truck]:
        return [
            Truck(
                arrival=float(arrive[i]),
                sample_min=float(dur["ambil_sampel"][i]),
                lab_min=float(dur["uji_lab"][i]),
                degas_min=float(dur["degassing"][i]),
                actual={c: float(m[c][i]) for c in DONE if not np.isnan(m[c][i])},
                actual_bay=int(str(bay_id[i])[-1]) - 1 if isinstance(bay_id[i], str) else None,
                rejected=bool(rejected[i]),
            )
            for i in active
        ]

    trucks = make_trucks(queue_arrival)
    # Jam rencana (jam tiba rencana, tanpa "sekarang"): untuk truk lama tanpa catatan dan
    # fitur hibrida.
    need_plan = (t_now is not None and stale.any()) or bool(predictor.hybrid)
    plan = simulate(make_trucks(estimate)) if need_plan else []
    if t_now is not None and stale.any():
        # Jam rencana truk lama yang sudah lewat dipakai seolah jam asli.
        for t, r, i in zip(trucks, plan, active, strict=True):
            if stale[i]:
                t.actual |= {c: v for c in DONE if (v := getattr(r, c)) is not None and v <= t_now}
                if r.bay_entry_time is not None and r.bay_entry_time <= t_now:
                    t.actual_bay = r.bay
    res = simulate(trucks, now=t_now)

    sim = {c: np.full(len(trips), np.nan) for c in DONE}
    bays: list[str | None] = [None] * len(trips)
    for i, r in zip(active, res, strict=True):
        for c in DONE:
            v = getattr(r, c)
            sim[c][i] = np.nan if v is None else v
        bays[i] = None if r.bay is None else f"UB-{r.bay + 1:02d}"

    if predictor.hybrid:
        planned = {c: np.full(len(trips), np.nan) for c in DONE}
        for i, r in zip(active, plan, strict=True):
            for c in DONE:
                planned[c][i] = np.nan if (v := getattr(r, c)) is None else v
        planned["actual_arrival_time"] = estimate
        planned["actual_departure_time"] = np.where(
            departed, dep, minutes(trips["planned_departure_time"])
        )
        known = with_planned(frame, rows, planned)
        hybrid_ready(known, rows, m, sim, predictor, no_show | rejected)

    out = trips[[c for c in trips.columns if c not in TIMES]].copy()
    out["actual_departure_time"] = np.where(departed, dep, minutes(trips["planned_departure_time"]))
    out["actual_arrival_time"] = np.where(no_show, np.nan, arrival)
    out["tiba_awal"] = _ts(estimate)
    out["anggap_rencana"] = stale
    for c in DONE:
        out[c] = sim[c]
    for c in TIMES:
        out["asli_" + c] = ~np.isnan(m[c])
        out[c] = _ts(out[c].to_numpy(float))
    out["bay_id"] = [b if isinstance(b, str) else p for b, p in zip(bay_id, bays, strict=True)]

    rg = ranges()
    tiba = minutes(out["actual_arrival_time"])
    band = (
        np.where(departed[:, None], rg["tiba_setelah_berangkat"], rg["tiba_rencana"])
        * ~arrived[:, None]
    )
    out["tiba_lo"], out["tiba_hi"] = _ts(tiba + band[:, 0]), _ts(tiba + band[:, 1])
    siap = minutes(out["degassing_end_time"])
    done = ~np.isnan(m["degassing_end_time"])
    band = (
        np.where(arrived[:, None], rg["susu_siap_setelah_tiba"], rg["susu_siap_rencana"])
        * ~done[:, None]
    )
    out["siap_lo"], out["siap_hi"] = _ts(siap + band[:, 0]), _ts(siap + band[:, 1])
    return out


# Kejadian terakhir yang tercatat menentukan model hibrida yang dipakai (paling akhir dulu).
HYBRID_ORDER = [
    ("lab_lolos", "lab_release_time"),
    ("tiba", "actual_arrival_time"),
    ("berangkat", "actual_departure_time"),
]


def with_planned(
    frame: pd.DataFrame, rows: np.ndarray, planned: dict[str, np.ndarray]
) -> pd.DataFrame:
    """Jam kosong truk di `rows` diisi jam rencana: status antrean untuk fitur hibrida memakai
    jam tercatat, dan truk tanpa catatan dianggap berjalan sesuai rencana (bukan menumpuk)."""
    out = frame.copy()
    for c, v in planned.items():
        col = out[c].to_numpy(dtype="datetime64[ns]").copy()
        empty = np.isnat(col[rows]) & ~np.isnan(v)
        col[rows[empty]] = pd.to_datetime(v[empty], unit="m").to_numpy()
        out[c] = col
    return complete(out)


def hybrid_ready(
    frame: pd.DataFrame,
    rows: np.ndarray,
    m: dict[str, np.ndarray],
    sim: dict[str, np.ndarray],
    predictor: Predictor,
    skip: np.ndarray,
) -> None:
    """Susu siap truk yang sudah menekan tombol = jam kejadian + tebakan hibrida (riset T7).

    Setelah Masuk bay / Mulai degassing tidak ada antrean tersisa: simulasi (jam asli + lama
    degassing ML) lebih tepat daripada hibrida "Lab lolos"."""
    frame = frame if "bay_id" in frame else frame.assign(bay_id=None)
    med = {t: predictor.median(t, frame["farm_id"]) for t in DUR}
    taken = skip | ~np.isnan(m["bay_entry_time"]) | ~np.isnan(m["degassing_end_time"])
    for event, col in HYBRID_ORDER:
        idx = np.flatnonzero(~np.isnan(m[col]) & ~taken)
        taken = taken | ~np.isnan(m[col])
        art = predictor.hybrid.get(event)
        if art is None or len(idx) == 0:
            continue
        X, _ = live_features(frame, event)
        X = X.iloc[rows[idx]].assign(sim_med=sim_remaining(frame, rows[idx], col, med), noise=NOISE)
        sim["degassing_end_time"][idx] = m[col][idx] + art["model"].predict(X[art["features"]])
