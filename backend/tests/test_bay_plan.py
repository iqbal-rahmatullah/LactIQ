from pathlib import Path

import numpy as np
import pandas as pd

from app.ml.predictor import Predictor
from app.services.bay_plan import bay_wait, shift_both_ways, shift_until_free, shifted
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


def both(
    tmp_path: Path,
    advance: float = 60,
    movable: np.ndarray | None = None,
    df: pd.DataFrame | None = None,
) -> tuple[np.ndarray, pd.DataFrame, pd.DataFrame]:
    frame = gelombang() if df is None else df
    mask = np.ones(len(frame), dtype=bool) if movable is None else movable
    return shift_both_ways(
        frame,
        lambda f: predict_frame(f, Predictor(tmp_path), now=None),
        mask,
        np.where(mask, advance, 0.0),
    )


def test_dua_arah_sebagian_dimajukan_ke_bay_kosong_tanpa_antre(tmp_path: Path) -> None:
    shift, before, after = both(tmp_path)
    assert (bay_wait(after) < 1).all()
    assert (shift < 0).any()  # bay kosong sebelum gelombang dipakai
    assert (shift >= -60).all()  # batas maju dipatuhi
    delay, _, after_delay = shift_until_free(
        gelombang(), lambda f: predict_frame(f, Predictor(tmp_path), now=None), np.ones(8, bool)
    )
    assert np.abs(shift).sum() < delay.sum()  # jadwal berubah lebih sedikit
    ready = (after["degassing_end_time"] - before["degassing_end_time"]).dt.total_seconds().mean()
    ready_delay = (
        (after_delay["degassing_end_time"] - before["degassing_end_time"]).dt.total_seconds().mean()
    )
    assert ready < ready_delay  # susu siap rata-rata lebih awal dari versi mundur saja


def test_dua_arah_tanpa_izin_maju_sama_dengan_mundur_saja(tmp_path: Path) -> None:
    shift, _, after = both(tmp_path, advance=0)
    assert (shift >= 0).all()
    assert (bay_wait(after) < 1).all()


def test_dua_arah_truk_yang_sudah_berangkat_tidak_digeser(tmp_path: Path) -> None:
    movable = np.ones(8, dtype=bool)
    movable[4] = False
    shift, _, after = both(tmp_path, movable=movable)
    assert shift[4] == 0
    assert (bay_wait(after) < 1).all()  # truk lain memberi jalan: truk 5 tidak antre di pabrik


def test_dua_arah_jadwal_yang_tidak_bentrok_tidak_diubah(tmp_path: Path) -> None:
    shift, _, _ = both(tmp_path, df=gelombang(n=4, jarak=60))
    assert (shift == 0).all()
