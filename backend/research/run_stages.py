"""T5: riset per tahap: median per farm vs 8 algoritma ML (12 skenario).

Jalankan: uv run python -m research.run_stages /path/ke/dataset
Keluaran: research/out/stages.json + research/out/preds_<target>_<mode>.npz (untuk T6/T7).
"""

import json
import sys
import time
from pathlib import Path
from typing import Any

import numpy as np
from sklearn.inspection import permutation_importance

from app.ml.stages import load_history
from research.bench import TEST_MONTHS, make, run
from research.datasets import SCENARIOS, build
from research.metrics import TESTED, compare, holm, summary

OUT = Path(__file__).parent / "out"


def importance(X: Any, y: Any, month: Any, params: dict[str, Any]) -> dict[str, float]:
    """Kenaikan meleset (menit) bila satu fitur diacak, model LightGBM, uji Oktober."""
    tr, te = month < TEST_MONTHS[-1], month == TEST_MONTHS[-1]
    model = make("LightGBM", params).fit(X[tr], y[tr])
    pi = permutation_importance(
        model, X[te], y[te], scoring="neg_mean_absolute_error", n_repeats=5, random_state=0
    )
    imp = dict(zip(X.columns, pi.importances_mean, strict=True))
    top = dict(sorted(imp.items(), key=lambda kv: -kv[1])[:5])
    return {
        **{k: round(float(v), 3) for k, v in top.items()},
        "noise": round(float(imp["noise"]), 3),
    }


def main(data_dir: Path) -> None:
    OUT.mkdir(exist_ok=True)
    df = load_history(data_dir)
    results: dict[str, Any] = {}
    for target, mode in SCENARIOS:
        t0 = time.time()
        key = f"{target}__{mode}"
        X, y = build(df, target, mode), df[target]
        r = run(X, y, df["farm_id"], df["month"])
        idx = r["idx"]
        yt, days = y.to_numpy()[idx], df["pday"].astype(str).to_numpy()[idx]
        base = r["pred"]["Median per farm"]
        np.savez(OUT / f"preds_{key}.npz", idx=idx, y=yt, **r["pred"])
        res: dict[str, Any] = {
            "n_test": len(idx),
            "days": len(np.unique(days)),
            "val_mae": r["val"],
            "champion": r["champion"],
            "summary": {k: summary(yt - p) for k, p in r["pred"].items()},
            "vs_median": {
                k: compare(yt, p, base, days)
                for k, p in r["pred"].items()
                if k != "Median per farm"
            },
            "importance": importance(X, y, df["month"], r["params"]["LightGBM"]),
        }
        results[key] = res
        best = res["vs_median"][r["champion"]]["mae"]
        print(
            f"{target:16s} {mode:8s} median {res['summary']['Median per farm']['mae']:6.2f} | "
            f"juara {r['champion']:22s} {res['summary'][r['champion']]['mae']:6.2f} "
            f"selisih {best['diff']:+.2f} [{best['ci'][0]:+.2f}, {best['ci'][1]:+.2f}] "
            f"p={best['p']:.3f} ({time.time() - t0:.0f} dtk)",
            flush=True,
        )

    # Uji utama: juara (dipilih dari validasi) vs median, rata-rata meleset, Holm 12 skenario.
    keys = list(results)
    prim = holm([results[k]["vs_median"][results[k]["champion"]]["mae"]["p"] for k in keys])
    for k, p in zip(keys, prim, strict=True):
        results[k]["primary_p_holm"] = p
    # Semua uji: skenario × model × 8 ukuran, Holm sekaligus.
    flat = [(k, m, n) for k in keys for m in results[k]["vs_median"] for n in TESTED]
    adj = holm([results[k]["vs_median"][m][n]["p"] for k, m, n in flat])
    for (k, m, n), p in zip(flat, adj, strict=True):
        results[k]["vs_median"][m][n]["p_holm_all"] = p
    (OUT / "stages.json").write_text(json.dumps(results, indent=1, default=float))
    sig = sum(p < 0.05 for p in adj)
    print(f"\n{len(flat)} uji total; nyata setelah Holm: {sig}")
    for k, p in zip(keys, prim, strict=True):
        c = results[k]["champion"]
        d = results[k]["vs_median"][c]["mae"]["diff"]
        verdict = (
            "ML lebih baik" if p < 0.05 and d < 0 else "median lebih baik" if p < 0.05 else "seri"
        )
        print(f"  {k:28s} juara {c:22s} selisih {d:+.2f}  p Holm {p:.3f} → {verdict}")


if __name__ == "__main__":
    main(Path(sys.argv[1]))
