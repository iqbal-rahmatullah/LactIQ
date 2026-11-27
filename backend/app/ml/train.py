"""Latih model produksi per tahap dari riwayat mitra.

Jalankan (butuh grup research untuk tuning):
    uv run --group research python -m app.ml.train [folder_dataset]

Jenis model mengikuti juara riset (`app/ml/champions.json`). Tuning Optuna diulang dengan ruang,
lipatan (Jul+Agu), dan seed yang sama dengan riset, lalu model dilatih dengan seluruh riwayat.
Hasil: `<MODEL_DIR>/<tahap>.joblib` + `median.json` (median farm, cadangan bila model tidak ada).
"""

import json
import sys
from pathlib import Path
from typing import Any

import joblib
import numpy as np
import pandas as pd

from app.core.config import get_settings
from app.ml.dataset import build, minutes
from app.ml.live import EVENTS, farm_medians, live_features, sim_remaining
from app.ml.predictor import PRODUCT, MeanEnsemble
from app.ml.stages import load_history

CHAMPIONS = Path(__file__).with_name("champions.json")


def fit(kind: str, X: pd.DataFrame, y: pd.Series, month: pd.Series) -> Any:
    from research.bench import TRIALS, fixed_models, make, tune

    if kind in TRIALS:
        return make(kind, tune(kind, X, y, month, TRIALS[kind])).fit(X, y)
    if kind == "Gabungan boosting":
        return MeanEnsemble([make(k, tune(k, X, y, month, n)).fit(X, y) for k, n in TRIALS.items()])
    return fixed_models()[kind].fit(X, y)


def train_hybrids(df: pd.DataFrame, picks: dict[str, Any], out: Path) -> None:
    """Koreksi hibrida hari H: fitur status antrean + hasil "median + simulasi" (riset T7)."""
    med = farm_medians(df)
    for event, col in EVENTS.items():
        path = out / f"hibrida_{event}.joblib"
        pick = picks.get(event, {})
        if pick.get("metode") != "Hibrida":
            path.unlink(missing_ok=True)
            continue
        X, cutoff = live_features(df, event)
        X = X.assign(sim_med=sim_remaining(df, np.arange(len(df)), col, med))
        y = pd.Series(minutes(df["degassing_end_time"]) - cutoff, index=df.index)
        kind = pick["model_hibrida"].split(": ", 1)[1]
        model = fit(kind, X, y, df["month"])
        joblib.dump({"model": model, "features": list(X.columns), "kind": kind}, path)
        print(f"hibrida {event:9s} {kind} → {path}")


def main() -> None:
    settings = get_settings()
    data_dir = Path(sys.argv[1]) if len(sys.argv) > 1 else settings.data_dir
    if data_dir is None:
        raise SystemExit("Isi DATA_DIR di .env atau beri folder dataset sebagai argumen.")
    df = load_history(data_dir)
    champions = json.loads(CHAMPIONS.read_text())["tahap"]
    out = settings.model_dir
    out.mkdir(parents=True, exist_ok=True)
    medians = {t: df.groupby("farm_id")[t].median().round(1).to_dict() for t in PRODUCT}
    (out / "median.json").write_text(json.dumps(medians, indent=1))
    for target, mode in PRODUCT.items():
        c = champions[target]
        path = out / f"{target}.joblib"
        if c["pakai"] == "median":
            path.unlink(missing_ok=True)
            print(f"{target:13s} median farm (median menang nyata di riset)")
            continue
        X, y = build(df, target, mode), df[target]
        model = fit(c["model"], X, y, df["month"])
        meta = {"model": model, "features": list(X.columns), "mode": mode, "kind": c["model"]}
        joblib.dump({**meta, "n_latih": len(df)}, path)
        print(f"{target:13s} {c['model']} → {path}")
    train_hybrids(df, json.loads(CHAMPIONS.read_text()).get("hari_h", {}), out)


if __name__ == "__main__":
    main()
