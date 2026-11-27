"""Fitur bebas bocor: hanya informasi yang sudah ada pada batas waktu tebakan dibuat."""

import numpy as np
import pandas as pd

FARMS = ["FARM-01", "FARM-02", "FARM-03"]


def schedule_features(df: pd.DataFrame) -> pd.DataFrame:
    """Fitur dari kolom file import jadwal truk saja (tersedia sejak awal bulan)."""
    eta = df["eta_delivery_note"]
    f = pd.DataFrame(index=df.index)
    for farm in FARMS:
        f["farm_" + farm[-2:]] = (df["farm_id"] == farm).astype(int)
    f["hour"] = eta.dt.hour + eta.dt.minute / 60
    f["dow"] = eta.dt.day_of_week
    f["vol_plan"] = df["planned_volume_l"]
    t = eta.to_numpy().astype("datetime64[s]").astype(np.int64) / 60
    srt = np.sort(t)
    f["n_plan_2h"] = (
        np.searchsorted(srt, t + 120, side="right") - np.searchsorted(srt, t - 120, side="left") - 1
    )
    # Urutkan dulu seperti DB (ETA, delivery_id): baris bisa tidak urut, mis. truk yang jam
    # berangkatnya dimundurkan. Di riwayat hasilnya sama persis dengan urutan baris.
    keys = ["_t", "delivery_id"] if "delivery_id" in df else ["_t"]
    by_farm = df.assign(_t=t).sort_values(keys, kind="stable").groupby("farm_id")["_t"]
    f["gap_prev"] = by_farm.diff()
    f["gap_next"] = -by_farm.diff(-1)
    return f


def lag_mean(
    known_at: np.ndarray,
    value: np.ndarray,
    cutoff: np.ndarray,
    ks: list[int],
    group: np.ndarray | None = None,
) -> dict[str, np.ndarray]:
    """Rata-rata `value` dari k truk terakhir yang sudah diketahui sebelum `cutoff`.

    Truk itu sendiri tidak pernah ikut dihitung. `group` (mis. farm) membatasi ke truk sejenis.
    """
    n, kmax = len(value), max(ks)
    out = {f"lag{k}": np.full(n, np.nan) for k in ks}
    labels = np.zeros(n) if group is None else group
    for g in np.unique(labels):
        idx = np.flatnonzero(labels == g)
        order = idx[np.argsort(known_at[idx], kind="stable")]
        kt, vals = known_at[order], value[order]
        pos = np.searchsorted(kt, cutoff[idx], side="left")
        for i, j in zip(idx, pos, strict=True):
            lo = max(0, j - kmax - 1)
            w = vals[lo:j][order[lo:j] != i]
            for k in ks:
                if len(w):
                    out[f"lag{k}"][i] = w[-k:].mean()
    return out


def state_counts(
    t: np.ndarray, intervals: dict[str, tuple[np.ndarray, np.ndarray]]
) -> dict[str, np.ndarray]:
    """Jumlah truk LAIN yang sedang di tiap tahap pada waktu t (mulai ≤ t < selesai)."""
    out = {}
    for name, (s, e) in intervals.items():
        # Jam kosong = belum terjadi: belum mulai, atau mulai tapi belum selesai (masih berjalan).
        start, end = np.where(np.isnan(s), np.inf, s), np.where(np.isnan(e), np.inf, e)
        inside = np.searchsorted(np.sort(start), t, side="right") - np.searchsorted(
            np.sort(end), t, side="right"
        )
        self_inside = (start <= t) & (t < end)
        out[name] = inside - self_inside.astype(int)
    return out
