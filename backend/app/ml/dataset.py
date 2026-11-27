"""Fitur per skenario (dipakai riset DAN produk): target = lama satu tahap, fitur = yang sah pada
batas waktu tebakan.

Mode "rencana": tebakan dibuat H-1 (24 jam sebelum jadwal berangkat), hanya dari jadwal + riwayat.
Mode "hari_h": tebakan dibuat saat tahap itu mulai, ditambah status truk lain yang terlihat di
aplikasi saat itu (jumlah truk di jalan, di lab, antre bay, dst.).
"""

import numpy as np
import pandas as pd

from app.ml.features import lag_mean, schedule_features, state_counts

# (target, mode) → (batas waktu tebakan, kolom saat nilai target diketahui)
SCENARIOS: dict[tuple[str, str], tuple[str, str]] = {
    ("telat_sj", "rencana"): ("H-1", "actual_arrival_time"),
    ("telat_berangkat", "rencana"): ("H-1", "actual_departure_time"),
    ("tempuh", "hari_h"): ("actual_departure_time", "actual_arrival_time"),
    ("ambil_sampel", "rencana"): ("H-1", "sampling_end_time"),
    ("ambil_sampel", "hari_h"): ("sampling_start_time", "sampling_end_time"),
    ("uji_lab", "rencana"): ("H-1", "lab_release_time"),
    ("uji_lab", "hari_h"): ("sampling_end_time", "lab_release_time"),
    ("degassing", "rencana"): ("H-1", "degassing_end_time"),
    ("degassing", "hari_h"): ("degassing_start_time", "degassing_end_time"),
    ("tunggu_timbang", "hari_h"): ("actual_arrival_time", "weigh_in_time"),
    ("jalan_sampel", "hari_h"): ("weigh_in_time", "sampling_start_time"),
    ("antre_bay", "hari_h"): ("lab_release_time", "bay_entry_time"),
}


def minutes(s: pd.Series) -> np.ndarray:
    """Menit sejak 1970 (jam lokal tanpa zona); jam kosong (NaT) → NaN."""
    return np.asarray((s - pd.Timestamp("1970-01-01")).dt.total_seconds() / 60, dtype=float)


def intervals(df: pd.DataFrame) -> dict[str, tuple[np.ndarray, np.ndarray]]:
    """Status truk yang terlihat di aplikasi: (mulai, selesai) dalam menit."""
    m = {c: minutes(df[c]) for c in df.columns if str(c).endswith("_time")}
    return {
        "n_jalan": (m["actual_departure_time"], m["actual_arrival_time"]),
        "n_tiba_60": (m["actual_arrival_time"], m["actual_arrival_time"] + 60),
        "n_antre_timbang": (m["actual_arrival_time"], m["weigh_in_time"]),
        "n_antre_sampel": (m["weigh_in_time"], m["sampling_start_time"]),
        "n_sampel": (m["sampling_start_time"], m["sampling_end_time"]),
        "n_lab": (m["sampling_end_time"], m["lab_release_time"]),
        "n_antre_bay": (m["lab_release_time"], m["bay_entry_time"]),
        "n_bay": (m["bay_entry_time"], m["degassing_end_time"] + 10),
    }


def cutoff_of(df: pd.DataFrame, target: str, mode: str) -> np.ndarray:
    col = SCENARIOS[(target, mode)][0]
    if col == "H-1":
        return minutes(df["planned_departure_time"]) - 24 * 60
    return minutes(df[col])


def build(
    df: pd.DataFrame, target: str, mode: str, seed: int = 1, cutoff: np.ndarray | None = None
) -> pd.DataFrame:
    """Fitur untuk satu skenario. `cutoff` (menit) menimpa batas waktu bawaan, mis. "sekarang"
    saat produk menebak truk yang belum terjadi."""
    known_col = SCENARIOS[(target, mode)][1]
    if cutoff is None:
        cutoff = cutoff_of(df, target, mode)
    X = schedule_features(df)
    known, value, farm = (
        minutes(df[known_col]),
        df[target].to_numpy(float),
        df["farm_id"].to_numpy(),
    )
    for tag, group in (("farm", farm), ("all", None)):
        for k, v in lag_mean(known, value, cutoff, [10, 30], group).items():
            X[f"{tag}_{k}"] = v
    if mode == "hari_h":
        for k, v in state_counts(cutoff, intervals(df)).items():
            X[k] = v
        X["jam_batas"] = (cutoff % 1440) / 60
    if target == "tempuh":
        X["dep_own"] = df["telat_berangkat"].to_numpy()
    # Kolom angka acak: kalau model menganggapnya penting, model sedang menghafal.
    X["noise"] = np.random.default_rng(seed).normal(size=len(df))
    return X
