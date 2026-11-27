from pathlib import Path

import joblib
import numpy as np
import pandas as pd

from app.ml.predictor import DEFAULT_MEDIANS, MeanEnsemble, Predictor


def trips() -> pd.DataFrame:
    eta = pd.to_datetime(["2026-11-01 06:04", "2026-11-01 06:49"])
    return pd.DataFrame(
        {
            "farm_id": ["FARM-01", "FARM-02"],
            "planned_departure_time": eta - pd.to_timedelta([90, 150], unit="min"),
            "eta_delivery_note": eta,
            "planned_volume_l": [27405, 27418],
        }
    )


def test_tanpa_model_memakai_median_farm(tmp_path: Path) -> None:
    p = Predictor(tmp_path)
    out = p.predict("telat_sj", trips(), np.array([0, 1]), cutoff=np.full(2, np.inf))
    assert list(out) == [
        DEFAULT_MEDIANS["telat_sj"]["FARM-01"],
        DEFAULT_MEDIANS["telat_sj"]["FARM-02"],
    ]


class Konstan:
    def __init__(self, v: float) -> None:
        self.v = v

    def predict(self, X: pd.DataFrame) -> np.ndarray:
        return np.full(len(X), self.v)


def test_model_tersimpan_dipakai_dengan_kolom_fitur_yang_sama(tmp_path: Path) -> None:
    joblib.dump(
        {"model": Konstan(40.0), "features": ["vol_plan", "farm_01"], "mode": "rencana"},
        tmp_path / "degassing.joblib",
    )
    out = Predictor(tmp_path).predict(
        "degassing", trips(), np.array([1]), cutoff=np.full(2, np.inf)
    )
    assert list(out) == [40.0]


def test_gabungan_merata_ratakan_tebakan_anggota() -> None:
    e = MeanEnsemble([Konstan(10.0), Konstan(20.0)])
    assert list(e.predict(pd.DataFrame({"a": [1, 2]}))) == [15.0, 15.0]
