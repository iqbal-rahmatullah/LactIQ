"""Audit sebelum riset dipercaya.

1. Simulasi antrean memutar ulang riwayat: jam asli tiba + lama asli tiap tahap → jam
   timbang, sampel, lab, bay, dan degassing harus sama persis dengan riwayat.
2. Fitur tidak bocor: 300 truk acak per skenario, fitur lag dan status dihitung ulang dengan
   filter pandas biasa, lalu dibandingkan. Target harus belum diketahui saat batas waktu.

Jalankan: uv run python -m research.audit /path/ke/dataset
"""

import sys
from pathlib import Path

import numpy as np
import pandas as pd

from app.ml.simulate import Truck, simulate
from app.ml.stages import load_history
from research.datasets import SCENARIOS, build, cutoff_of, minutes

TIMES = [
    "weigh_in_time",
    "sampling_start_time",
    "sampling_end_time",
    "lab_release_time",
    "bay_entry_time",
    "degassing_end_time",
]


def replay(df: pd.DataFrame) -> dict[str, float]:
    trucks = [
        Truck(arrival=a, sample_min=s, lab_min=lab, degas_min=d)
        for a, s, lab, d in zip(
            minutes(df["actual_arrival_time"]),
            df["ambil_sampel"],
            df["uji_lab"],
            df["degassing"],
            strict=True,
        )
    ]
    res = simulate(trucks)
    out = {}
    for col in TIMES:
        sim = np.array([getattr(r, col) for r in res], dtype=float)
        out[col] = float((np.abs(sim - minutes(df[col])) < 1e-6).mean())
    bay = [None if r.bay is None else f"UB-{r.bay + 1:02d}" for r in res]
    out["bay_id"] = float((np.array(bay, dtype=object) == df["bay_id"].to_numpy()).mean())
    return out


def leak_errors(df: pd.DataFrame, target: str, mode: str, n: int = 300) -> int:
    X = build(df, target, mode)
    known_col = SCENARIOS[(target, mode)][1]
    cutoff, known = cutoff_of(df, target, mode), minutes(df[known_col])
    bad = int((cutoff > known).sum())  # target sudah diketahui sebelum batas waktu = bocor
    rng = np.random.default_rng(7)
    starts, ends = minutes(df["sampling_end_time"]), minutes(df["lab_release_time"])
    for i in rng.choice(len(df), n, replace=False):
        other = (known < cutoff[i]) & (df.index != i)
        for col, mask, k in (
            ("farm_lag10", other & (df["farm_id"] == df["farm_id"][i]), 10),
            ("all_lag30", other, 30),
        ):
            rows = df[mask].assign(_k=known[mask]).sort_values("_k", kind="stable")
            exp = rows[target].tail(k).mean() if len(rows) else np.nan
            got = X.loc[i, col]
            bad += not ((np.isnan(exp) and np.isnan(got)) or abs(exp - got) < 1e-6)
        if mode == "hari_h":
            t = cutoff[i]
            exp_lab = int(((starts <= t) & (t < ends) & (df.index != i)).sum())
            bad += int(X.loc[i, "n_lab"] != exp_lab)
    return bad


def main(data_dir: Path) -> None:
    df = load_history(data_dir)
    print("Putar ulang riwayat (porsi jam yang sama persis):")
    for col, share in replay(df).items():
        print(f"  {col:22s} {share:.4f}")
    print("Audit bocor (salah dari ±900 cek per skenario):")
    total = 0
    for target, mode in SCENARIOS:
        bad = leak_errors(df, target, mode)
        total += bad
        print(f"  {target:16s} {mode:8s} {bad}")
    assert total == 0, f"{total} kesalahan bocor"
    print("OK: 0 kesalahan")


if __name__ == "__main__":
    main(Path(sys.argv[1]))
