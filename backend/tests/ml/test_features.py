import numpy as np
import pandas as pd

from app.ml.features import lag_mean, schedule_features, state_counts
from app.ml.stages import add_durations


def test_add_durations_menghitung_menit_tiap_tahap() -> None:
    t0 = pd.Timestamp("2026-05-01 06:00")
    df = pd.DataFrame(
        {
            "planned_departure_time": [t0],
            "eta_delivery_note": [t0 + pd.Timedelta(minutes=90)],
            "actual_departure_time": [t0 + pd.Timedelta(minutes=40)],
            "actual_arrival_time": [t0 + pd.Timedelta(minutes=150)],
            "weigh_in_time": [t0 + pd.Timedelta(minutes=154)],
            "sampling_start_time": [t0 + pd.Timedelta(minutes=157)],
            "sampling_end_time": [t0 + pd.Timedelta(minutes=168)],
            "lab_release_time": [t0 + pd.Timedelta(minutes=205)],
            "bay_entry_time": [t0 + pd.Timedelta(minutes=205)],
            "degassing_start_time": [t0 + pd.Timedelta(minutes=213)],
            "degassing_end_time": [t0 + pd.Timedelta(minutes=247)],
        }
    )
    d = add_durations(df).iloc[0]
    assert d["telat_berangkat"] == 40
    assert d["tempuh"] == 110
    assert d["telat_sj"] == 60
    assert d["uji_lab"] == 37
    assert d["susu_siap"] == 97


def test_lag_mean_hanya_memakai_truk_lain_yang_sudah_diketahui() -> None:
    known = np.array([10.0, 20.0, 30.0, 40.0])
    value = np.array([1.0, 2.0, 3.0, 100.0])
    cutoff = np.array([35.0, 35.0, 35.0, 35.0])
    out = lag_mean(known, value, cutoff, ks=[2])
    # truk ke-3 (indeks 2) diketahui di 30 < 35 tapi itu dirinya sendiri → pakai 1 dan 2
    assert out["lag2"][2] == 1.5
    # truk ke-4 diketahui di 40 > 35 → tidak boleh ikut, jadi rata-rata 2 dan 3
    assert out["lag2"][0] == 2.5


def test_lag_mean_per_farm_tidak_mencampur_farm() -> None:
    known = np.array([1.0, 2.0, 3.0])
    value = np.array([10.0, 50.0, 20.0])
    group = np.array(["A", "B", "A"])
    out = lag_mean(known, value, np.array([9.0, 9.0, 9.0]), ks=[5], group=group)
    assert out["lag5"][0] == 20.0
    assert np.isnan(out["lag5"][1])


def test_state_counts_menghitung_truk_lain_di_tahap_itu() -> None:
    start = np.array([0.0, 5.0, 20.0])
    end = np.array([10.0, 30.0, 25.0])
    t = np.array([0.0, 8.0, 21.0])
    out = state_counts(t, {"di_lab": (start, end)})
    assert list(out["di_lab"]) == [0, 1, 1]


def test_state_counts_tahap_yang_belum_selesai_dianggap_masih_berjalan() -> None:
    # truk 0 sedang di lab (selesai belum tercatat), truk 1 belum mulai
    start = np.array([0.0, np.nan])
    end = np.array([np.nan, np.nan])
    out = state_counts(np.array([5.0, 5.0]), {"di_lab": (start, end)})
    assert list(out["di_lab"]) == [0, 1]


def test_minutes_mengubah_jam_kosong_jadi_nan() -> None:
    from app.ml.dataset import minutes

    s = pd.Series(pd.to_datetime(["1970-01-01 01:00", None]))
    m = minutes(s)
    assert m[0] == 60
    assert np.isnan(m[1])


def test_schedule_features_dari_kolom_import_saja() -> None:
    eta = pd.to_datetime(["2026-11-01 06:00", "2026-11-01 06:45", "2026-11-01 07:30"])
    df = pd.DataFrame(
        {
            "farm_id": ["FARM-01", "FARM-02", "FARM-01"],
            "eta_delivery_note": eta,
            "planned_volume_l": [27405, 27418, 27405],
        }
    )
    f = schedule_features(df)
    assert list(f["farm_01"]) == [1, 0, 1]
    assert list(f["n_plan_2h"]) == [2, 2, 2]
    assert f["gap_prev"].iloc[2] == 90
    assert np.isnan(f["gap_prev"].iloc[0])


def test_jarak_truk_tidak_bergantung_urutan_baris() -> None:
    # Truk yang digeser (Atur jam berangkat) membuat baris tidak lagi urut ETA.
    eta = pd.to_datetime(["2026-11-01 06:00", "2026-11-01 07:30", "2026-11-01 06:45"])
    df = pd.DataFrame(
        {
            "farm_id": ["FARM-01", "FARM-01", "FARM-01"],
            "eta_delivery_note": eta,
            "planned_volume_l": [27405, 27405, 27405],
        }
    )
    f = schedule_features(df)
    assert list(f["gap_prev"].iloc[1:]) == [45, 45]
    assert list(f["gap_next"].iloc[[0, 2]]) == [45, 45]


def test_eta_kembar_diurutkan_seperti_db() -> None:
    # Dua truk satu farm ber-ETA sama: yang pertama menurut delivery_id mendapat jarak dari
    # truk sebelumnya, apa pun urutan barisnya.
    eta = pd.to_datetime(["2026-11-01 06:00", "2026-11-01 06:45", "2026-11-01 06:45"])
    df = pd.DataFrame(
        {
            "delivery_id": ["A", "C", "B"],
            "farm_id": ["FARM-01"] * 3,
            "eta_delivery_note": eta,
            "planned_volume_l": [27405] * 3,
        }
    )
    f = schedule_features(df)
    assert list(f["gap_prev"].iloc[1:]) == [0, 45]
