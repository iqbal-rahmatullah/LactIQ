"""T7: mode hari H: tebakan jam susu siap saat tombol Berangkat, Tiba, dan Lab lolos ditekan.

Pembanding = "median + simulasi": antrean disimulasikan dari kondisi nyata saat itu (jam asli
semua truk yang sudah terjadi), lama tahap yang belum terjadi = median farm.
Pesaing:
- "ML + simulasi": sama, tapi lama tahap = juara ML dari T5.
- "Langsung": 8 algoritma menebak sisa menit dari fitur status antrean (seperti TD 9).
- "Hibrida": seperti "Langsung" + hasil "median + simulasi" sebagai fitur.

Jalankan (setelah run_stages): uv run python -m research.run_live /path/ke/dataset
"""

import json
import sys
import time
from pathlib import Path
from typing import Any

import numpy as np
import pandas as pd

from app.ml.live import DUR, EVENTS, farm_medians, live_features, sim_remaining
from app.ml.stages import load_history
from research.bench import run
from research.datasets import minutes
from research.metrics import compare, holm, summary

OUT = Path(__file__).parent / "out"
CHAMP_MODE = {
    "telat_sj": "rencana",
    "tempuh": "hari_h",
    "ambil_sampel": "rencana",
    "uji_lab": "rencana",
    "degassing": "rencana",
}


def main(data_dir: Path) -> None:
    df = load_history(data_dir)
    stages = json.loads((OUT / "stages.json").read_text())
    med = farm_medians(df)
    ml = {k: v.copy() for k, v in med.items()}
    for t in DUR:
        key = f"{t}__{CHAMP_MODE[t]}"
        p = np.load(OUT / f"preds_{key}.npz")
        ml[t][p["idx"]] = p[stages[key]["champion"]]
    all_rows = np.arange(len(df))
    result: dict[str, Any] = {}
    primary: list[tuple[str, str, float]] = []
    for event, col in EVENTS.items():
        t0 = time.time()
        X, cutoff = live_features(df, event)
        y = pd.Series(minutes(df["degassing_end_time"]) - cutoff, index=df.index)
        sim_med = sim_remaining(df, all_rows, col, med)
        direct = run(X, y, df["farm_id"], df["month"])
        hybrid = run(X.assign(sim_med=sim_med), y, df["farm_id"], df["month"])
        idx = direct["idx"]
        yt, days = y.to_numpy()[idx], df["pday"].astype(str).to_numpy()[idx]
        preds = {
            "Median + simulasi": np.round(sim_med[idx]),
            "ML + simulasi": np.round(sim_remaining(df, idx, col, ml)),
        }
        preds.update({f"Langsung: {k}": v for k, v in direct["pred"].items()})
        preds.update({f"Hibrida: {k}": v for k, v in hybrid["pred"].items()})
        if event == "tiba":
            preds["Rencana 97 mnt"] = np.full(len(idx), 97.0)
        base = preds["Median + simulasi"]
        champs = {
            "Langsung": f"Langsung: {direct['champion']}",
            "Hibrida": f"Hibrida: {hybrid['champion']}",
        }
        res = {
            "n_test": len(idx),
            "juara": champs,
            "val_mae": {"langsung": direct["val"], "hibrida": hybrid["val"]},
            "summary": {k: summary(yt - p) for k, p in preds.items()},
            # Rentang P10–P90 dari sisa uji: dipakai produk untuk "susu siap ± menit".
            "rentang": {
                k: [float(x) for x in np.percentile(yt - p, [10, 90])] for k, p in preds.items()
            },
            "vs_median_sim": {
                k: compare(yt, p, base, days) for k, p in preds.items() if k != "Median + simulasi"
            },
        }
        result[event] = res
        for name in ["ML + simulasi", champs["Langsung"], champs["Hibrida"]]:
            primary.append((event, name, res["vs_median_sim"][name]["mae"]["p"]))
        line = " | ".join(
            f"{k} {res['summary'][k]['mae']:.2f}"
            for k in ["Median + simulasi", "ML + simulasi", champs["Langsung"], champs["Hibrida"]]
        )
        print(f"{event:10s} {line} ({time.time() - t0:.0f} dtk)", flush=True)
    for (event, name, _), p in zip(primary, holm([x[2] for x in primary]), strict=True):
        r = result[event]["vs_median_sim"][name]
        r["p_holm_utama"] = p
        d = r["mae"]
        print(
            f"  {event:10s} {name:32s} selisih {d['diff']:+.2f} "
            f"[{d['ci'][0]:+.2f}, {d['ci'][1]:+.2f}] p Holm {p:.3f}"
        )
    (OUT / "live.json").write_text(json.dumps(result, indent=1, default=float))


if __name__ == "__main__":
    main(Path(sys.argv[1]))
