"""Memuat model per tahap dan menebak lama tahap.

Tanpa model → median farm, jadi aplikasi tetap jalan.
"""

import json
from dataclasses import dataclass
from pathlib import Path
from typing import Any

import joblib
import numpy as np
import pandas as pd

from app.ml.dataset import build
from app.ml.live import EVENTS
from app.ml.stages import complete

# Lama tahap yang ditebak produk dan mode fiturnya (sama dengan riset).
PRODUCT = {
    "telat_sj": "rencana",
    "tempuh": "hari_h",
    "ambil_sampel": "rencana",
    "uji_lab": "rencana",
    "degassing": "rencana",
}
# Median riwayat 9.200 truk (case1). Dipakai kalau model/median.json belum ada.
DEFAULT_MEDIANS: dict[str, dict[str, float]] = {
    "telat_sj": {"FARM-01": 62.0, "FARM-02": 63.0, "FARM-03": 61.0},
    "tempuh": {"FARM-01": 109.0, "FARM-02": 169.0, "FARM-03": 208.0},
    "ambil_sampel": {"FARM-01": 11.0, "FARM-02": 11.0, "FARM-03": 11.0},
    "uji_lab": {"FARM-01": 37.0, "FARM-02": 37.0, "FARM-03": 37.0},
    "degassing": {"FARM-01": 33.0, "FARM-02": 34.0, "FARM-03": 34.0},
}
# Kolom acak riset (pendeteksi model menghafal) ikut tersimpan di daftar fitur model. Saat
# menebak diisi rata-ratanya (0): tanpa ini tebakan berubah setiap urutan/jumlah truk berubah.
NOISE = 0.0


@dataclass
class MeanEnsemble:
    """Gabungan boosting: rata-rata tebakan anggota."""

    models: list[Any]

    def predict(self, X: pd.DataFrame) -> np.ndarray:
        return np.asarray(np.mean([m.predict(X) for m in self.models], axis=0), dtype=float)


class Predictor:
    def __init__(self, model_dir: Path) -> None:
        self.models: dict[str, dict[str, Any]] = {
            t: joblib.load(model_dir / f"{t}.joblib")
            for t in PRODUCT
            if (model_dir / f"{t}.joblib").exists()
        }
        # Koreksi hibrida hari H (sisa menit sampai susu siap), dipasang bila menang di riset.
        self.hybrid: dict[str, dict[str, Any]] = {
            e: joblib.load(model_dir / f"hibrida_{e}.joblib")
            for e in EVENTS
            if (model_dir / f"hibrida_{e}.joblib").exists()
        }
        path = model_dir / "median.json"
        self.medians = json.loads(path.read_text()) if path.exists() else DEFAULT_MEDIANS

    def median(self, target: str, farms: pd.Series) -> np.ndarray:
        med = self.medians[target]
        fallback = float(np.median(list(med.values())))
        return np.array([med.get(f, fallback) for f in farms], dtype=float)

    def predict(
        self, target: str, frame: pd.DataFrame, rows: np.ndarray, cutoff: np.ndarray
    ) -> np.ndarray:
        """Lama tahap (menit) baris `rows` dari `frame` (riwayat + trip), fitur pada `cutoff`."""
        art = self.models.get(target)
        if art is None:
            return self.median(target, frame["farm_id"].iloc[rows])
        X = build(complete(frame), target, art["mode"], cutoff=cutoff)
        X["noise"] = NOISE
        return np.asarray(art["model"].predict(X.iloc[rows][art["features"]]), dtype=float)
