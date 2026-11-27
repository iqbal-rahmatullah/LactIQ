from pathlib import Path

import numpy as np
import pandas as pd

from app.ml.predictor import Predictor
from app.services.bay_plan import bay_wait, shift_until_free, shifted
from app.services.receiving import predict_frame


def gelombang(n: int = 8, jarak: int = 2) -> pd.DataFrame:
    """n truk FARM-01 dengan ETA surat jalan tiap `jarak` menit: 4 bay penuh, sisanya antre."""
    eta = pd.Timestamp("2026-11-01 06:00") + pd.to_timedelta(np.arange(n) * jarak, unit="min")
    return pd.DataFrame(
        {
            "delivery_id": [f"FUT-RDLV-{i + 1:05d}" for i in range(n)],
            "farm_id": "FARM-01",
            "planned_departure_time": eta - pd.Timedelta(minutes=90),
            "eta_delivery_note": eta,
            "planned_volume_l": 27405,
        }
    )


def run(tmp_path: Path, movable: np.ndarray | None = None) -> tuple[np.ndarray, ...]:
    df = gelombang()
    mask = np.ones(len(df), dtype=bool) if movable is None else movable
    shift, before, after = shift_until_free(
        df, lambda f: predict_frame(f, Predictor(tmp_path), now=None), mask
    )
    return shift, bay_wait(before), bay_wait(after), before, after


def test_truk_yang_antre_bay_digeser_sampai_tidak_ada_yang_antre(tmp_path: Path) -> None:
    shift, w0, w1, _, _ = run(tmp_path)
    assert (w0 >= 1).sum() == 4  # 4 bay terisi truk 1–4, truk 5–8 antre
    assert (w1 < 1).all()
    assert (shift[w0 < 1] == 0).all()  # yang tidak antre tidak disentuh
    assert (shift[w0 >= 1] > 0).all()


def test_susu_siap_tidak_mundur_karena_truk_hanya_menunggu_di_farm(tmp_path: Path) -> None:
    _, _, _, before, after = run(tmp_path)
    assert (after["bay_entry_time"] == before["bay_entry_time"]).all()
    assert (after["degassing_end_time"] == before["degassing_end_time"]).all()


def test_geser_terkecil_tiba_tepat_saat_bay_kosong(tmp_path: Path) -> None:
    shift, _, _, before, after = run(tmp_path)
    # Truk 5 lolos lab tepat saat bay truk 1 bebas (jam masuk bay lamanya).
    assert after["lab_release_time"].iloc[4] == before["bay_entry_time"].iloc[4]
    # Geser 1 menit lebih sedikit = antre lagi.
    less = shift.copy()
    less[4] -= 1
    out = predict_frame(shifted(gelombang(), less), Predictor(tmp_path), now=None)
    assert bay_wait(out)[4] >= 1


def test_truk_yang_sudah_berangkat_tidak_digeser(tmp_path: Path) -> None:
    movable = np.ones(8, dtype=bool)
    movable[4] = False
    shift, _, w1, _, _ = run(tmp_path, movable)
    assert shift[4] == 0
    assert w1[4] >= 1  # tetap antre: jamnya sudah tidak bisa diubah
    assert (np.delete(w1, 4) < 1).all()
