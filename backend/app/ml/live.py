"""Tebakan hari H (dipakai riset DAN produk): simulasi dari kondisi nyata + fitur status antrean."""

import numpy as np
import pandas as pd

from app.ml.dataset import intervals, minutes
from app.ml.features import lag_mean, schedule_features, state_counts
from app.ml.simulate import Truck, simulate

EVENTS = {
    "berangkat": "actual_departure_time",
    "tiba": "actual_arrival_time",
    "lab_lolos": "lab_release_time",
}
DONE = [
    "weigh_in_time",
    "sampling_start_time",
    "sampling_end_time",
    "lab_release_time",
    "bay_entry_time",
    "degassing_start_time",
    "degassing_end_time",
]
DUR = ["telat_sj", "tempuh", "ambil_sampel", "uji_lab", "degassing"]


def farm_medians(df: pd.DataFrame) -> dict[str, np.ndarray]:
    """Median farm dari bulan-bulan sebelumnya (Mei memakai Mei sendiri, hanya untuk latih)."""
    out = {}
    for t in DUR:
        col = np.empty(len(df))
        for m in df["month"].unique():
            rows = df["month"] == m
            prior = df["month"] < m if m > df["month"].min() else rows
            med = df.loc[prior, t].groupby(df.loc[prior, "farm_id"]).median()
            col[rows.to_numpy()] = df.loc[rows, "farm_id"].map(med).to_numpy(float)
        out[t] = col
    return out


def sim_remaining(
    df: pd.DataFrame,
    rows: np.ndarray,
    event_col: str,
    dur: dict[str, np.ndarray],
    end_col: str = "degassing_end_time",
    seen: pd.DataFrame | None = None,
) -> np.ndarray:
    """Sisa menit sampai `end_col` (bawaan: susu siap) menurut simulasi dari kondisi nyata.

    `seen` = catatan tombol yang terlihat di aplikasi (riset: tombol telat/terlewat); truk lain
    dibaca dari situ, truk yang ditebak tetap memakai jam aslinya.
    """
    cols = ["actual_departure_time", "actual_arrival_time", *DONE]
    true = {c: minutes(df[c]) for c in cols}
    shown = true if seen is None else {c: minutes(seen[c]) for c in cols}
    eta = minutes(df["eta_delivery_note"])
    bay = pd.to_numeric(df["bay_id"].astype("string").str[-1], errors="coerce").to_numpy() - 1
    order = np.argsort(eta, kind="stable")
    eta_sorted = eta[order]
    out = np.empty(len(rows))
    for n, i in enumerate(rows):
        t = true[event_col][i]
        lo, hi = np.searchsorted(eta_sorted, [t - 12 * 60, t + 8 * 60])
        window = order[lo:hi]
        if i not in window:
            window = np.append(window, i)
        trucks = []
        for j in window:
            m = true if j == i else shown
            if m["actual_arrival_time"][j] <= t:
                arr = m["actual_arrival_time"][j]
            elif m["actual_departure_time"][j] <= t:
                arr = max(m["actual_departure_time"][j] + dur["tempuh"][j], t + 1)
            else:
                arr = max(eta[j] + dur["telat_sj"][j], t + 1)  # belum tiba: tidak menyalip
            actual = {c: m[c][j] for c in DONE if m[c][j] <= t}
            trucks.append(
                Truck(
                    arrival=arr,
                    sample_min=dur["ambil_sampel"][j],
                    lab_min=dur["uji_lab"][j],
                    degas_min=dur["degassing"][j],
                    actual=actual,
                    actual_bay=(
                        int(bay[j])
                        if m["bay_entry_time"][j] <= t and not np.isnan(bay[j])
                        else None
                    ),
                )
            )
        res = simulate(trucks, now=t)
        end = getattr(res[int(np.flatnonzero(window == i)[0])], end_col)
        out[n] = (end if end is not None else np.nan) - t
    return out


def live_features(
    df: pd.DataFrame, event: str, cutoff: np.ndarray | None = None
) -> tuple[pd.DataFrame, np.ndarray]:
    """Fitur hibrida. `cutoff` menimpa jam tombol dari `df` (riset: catatan tombol terganggu)."""
    if cutoff is None:
        cutoff = minutes(df[EVENTS[event]])
    X = schedule_features(df)
    known, value = minutes(df["degassing_end_time"]), df["susu_siap"].to_numpy(float)
    for tag, group in (("farm", df["farm_id"].to_numpy()), ("all", None)):
        for k, v in lag_mean(known, value, cutoff, [10, 30], group).items():
            X[f"{tag}_{k}"] = v
    for k, v in state_counts(cutoff, intervals(df)).items():
        X[k] = v
    X["jam_batas"] = (cutoff % 1440) / 60
    if event == "berangkat":
        X["dep_own"] = df["telat_berangkat"].to_numpy()
    X["noise"] = np.random.default_rng(1).normal(size=len(df))
    return X, cutoff
