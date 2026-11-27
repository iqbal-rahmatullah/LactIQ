"""T6: rantai ujung-ke-ujung mode rencana (tebakan dibuat H-1).

Cara tim di case1 = "median + simulasi": tiba = ETA surat jalan + median telat farm, lama
sampel/lab/degassing = median farm, antrean timbang/sampel/bay disimulasikan.
Pesaingnya = "ML + simulasi": sama persis, tapi semua lama tahap memakai juara ML dari T5.

Jalankan (setelah run_stages): uv run python -m research.run_chain /path/ke/dataset
"""

import json
import sys
from pathlib import Path
from typing import Any

import numpy as np
import pandas as pd

from app.ml.simulate import Truck, simulate
from app.ml.stages import load_history
from research.datasets import minutes
from research.metrics import compare, holm, summary

OUT = Path(__file__).parent / "out"
STEPS = {
    "actual_arrival_time": "Tiba",
    "weigh_in_time": "Timbang",
    "sampling_start_time": "Mulai sampel",
    "lab_release_time": "Lab lolos",
    "bay_entry_time": "Masuk bay",
    "degassing_end_time": "Susu siap",
}
INPUTS = ["telat_sj", "ambil_sampel", "uji_lab", "degassing"]


def chain(df: pd.DataFrame, idx: np.ndarray, dur: dict[str, np.ndarray]) -> dict[str, np.ndarray]:
    """Jam tiap tahap (menit) dari tebakan lama tahap + simulasi antrean, tanpa jam asli."""
    arrival = minutes(df["eta_delivery_note"].iloc[idx]) + dur["telat_sj"]
    res = simulate(
        [
            Truck(arrival=a, sample_min=s, lab_min=lab, degas_min=d)
            for a, s, lab, d in zip(
                arrival, dur["ambil_sampel"], dur["uji_lab"], dur["degassing"], strict=True
            )
        ]
    )
    out = {"actual_arrival_time": arrival}
    for col in list(STEPS)[1:]:
        out[col] = np.array([getattr(r, col) for r in res], dtype=float)
    return out


def interval_coverage(err_cal: np.ndarray, err_test: np.ndarray) -> dict[str, float]:
    """Rentang P10–P90 dari sisa September, diuji cakupannya di Oktober."""
    lo, hi = np.percentile(err_cal, [10, 90])
    return {
        "p10": float(lo),
        "p90": float(hi),
        "cakupan_okt": float(((err_test >= lo) & (err_test <= hi)).mean() * 100),
    }


def main(data_dir: Path) -> None:
    df = load_history(data_dir)
    stages = json.loads((OUT / "stages.json").read_text())
    preds = {t: np.load(OUT / f"preds_{t}__rencana.npz") for t in INPUTS}
    idx = preds["telat_sj"]["idx"]
    champs = {t: stages[f"{t}__rencana"]["champion"] for t in INPUTS}
    runs = {
        "Median + simulasi": chain(df, idx, {t: preds[t]["Median per farm"] for t in INPUTS}),
        "ML + simulasi": chain(df, idx, {t: preds[t][champs[t]] for t in INPUTS}),
    }
    days = df["pday"].astype(str).to_numpy()[idx]
    month = df["month"].to_numpy()[idx]
    last_week = (df["planned_departure_time"].iloc[idx] >= "2026-10-25 06:00").to_numpy()
    result: dict[str, Any] = {"juara_per_tahap": champs, "tahap": {}}
    pvals = []
    for col, name in STEPS.items():
        y = minutes(df[col].iloc[idx])
        med, ml = np.round(runs["Median + simulasi"][col]), np.round(runs["ML + simulasi"][col])
        cmp = compare(y, ml, med, days)
        pvals.append(cmp["mae"]["p"])
        result["tahap"][name] = {
            "median": summary(y - med),
            "ml": summary(y - ml),
            "ml_vs_median": cmp,
            "minggu_25_31_okt_median": summary((y - med)[last_week]),
            "rentang_median": interval_coverage((y - med)[month == 9], (y - med)[month == 10]),
            "rentang_ml": interval_coverage((y - ml)[month == 9], (y - ml)[month == 10]),
        }
    for (name, r), p in zip(result["tahap"].items(), holm(pvals), strict=True):
        r["p_holm"] = p
        d = r["ml_vs_median"]["mae"]
        print(
            f"{name:13s} median {r['median']['mae']:6.2f} | ML {r['ml']['mae']:6.2f} | "
            f"selisih {d['diff']:+.2f} [{d['ci'][0]:+.2f}, {d['ci'][1]:+.2f}] p Holm {p:.3f} | "
            f"25–31 Okt median {r['minggu_25_31_okt_median']['mae']:.1f} | "
            f"cakupan P10–P90 Okt {r['rentang_ml']['cakupan_okt']:.0f}%"
        )
    (OUT / "chain.json").write_text(json.dumps(result, indent=1, default=float))


if __name__ == "__main__":
    main(Path(sys.argv[1]))
