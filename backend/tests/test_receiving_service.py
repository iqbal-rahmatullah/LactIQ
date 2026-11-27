from pathlib import Path

import numpy as np
import pandas as pd

from app.ml.predictor import Predictor
from app.services.receiving import predict_frame


def jadwal() -> pd.DataFrame:
    eta = pd.to_datetime(["2026-11-01 06:04", "2026-11-01 06:49"])
    return pd.DataFrame(
        {
            "delivery_id": ["FUT-RDLV-00001", "FUT-RDLV-00002"],
            "farm_id": ["FARM-01", "FARM-02"],
            "planned_departure_time": eta - pd.to_timedelta([90, 150], unit="min"),
            "eta_delivery_note": eta,
            "planned_volume_l": [27405, 27418],
        }
    )


def test_mode_rencana_tiba_eta_surat_jalan_plus_median_telat(tmp_path: Path) -> None:
    out = predict_frame(jadwal(), Predictor(tmp_path), now=None)
    assert out["actual_arrival_time"].iloc[0] == pd.Timestamp("2026-11-01 07:06")
    # 4 ke timbangan + 3 ke titik sampel + 11 sampel + 37 lab + 8 + 33 degassing (FARM-01)
    assert out["degassing_end_time"].iloc[0] == pd.Timestamp("2026-11-01 08:42")
    assert not out["asli_actual_arrival_time"].iloc[0]


def test_setelah_berangkat_tiba_jam_berangkat_plus_lama_perjalanan(tmp_path: Path) -> None:
    trips = jadwal()
    trips["actual_departure_time"] = [pd.Timestamp("2026-11-01 05:03"), pd.NaT]
    out = predict_frame(trips, Predictor(tmp_path), now=pd.Timestamp("2026-11-01 05:10"))
    assert out["actual_arrival_time"].iloc[0] == pd.Timestamp("2026-11-01 06:52")


def test_jam_asli_dipakai_apa_adanya(tmp_path: Path) -> None:
    trips = jadwal()
    trips["actual_arrival_time"] = [pd.Timestamp("2026-11-01 07:00"), pd.NaT]
    trips["weigh_in_time"] = [pd.Timestamp("2026-11-01 07:04"), pd.NaT]
    out = predict_frame(trips, Predictor(tmp_path), now=pd.Timestamp("2026-11-01 07:05"))
    assert out["weigh_in_time"].iloc[0] == pd.Timestamp("2026-11-01 07:04")
    assert out["asli_weigh_in_time"].iloc[0]


def test_truk_tidak_datang_tidak_diprediksi(tmp_path: Path) -> None:
    trips = jadwal()
    trips["no_show"] = [True, False]
    out = predict_frame(trips, Predictor(tmp_path), now=None)
    assert pd.isna(out["degassing_end_time"].iloc[0])
    assert not pd.isna(out["degassing_end_time"].iloc[1])


def test_rentang_tiba_mengapit_perkiraan(tmp_path: Path) -> None:
    out = predict_frame(jadwal(), Predictor(tmp_path), now=None)
    lo, mid, hi = out["tiba_lo"].iloc[0], out["actual_arrival_time"].iloc[0], out["tiba_hi"].iloc[0]
    assert lo < mid < hi
    assert np.all(out["siap_lo"] < out["siap_hi"])


def test_truk_lama_tanpa_catatan_dianggap_sesuai_rencana(tmp_path: Path) -> None:
    # Truk 02.00 belum punya catatan tombol saat jam demo 10.30: jangan dipaksa tiba 10.30
    # (itu membuat antrean palsu), anggap berjalan sesuai rencana.
    eta = pd.to_datetime(["2026-11-11 02:00", "2026-11-11 10:30"])
    trips = pd.DataFrame(
        {
            "delivery_id": ["A", "B"],
            "farm_id": ["FARM-01", "FARM-01"],
            "planned_departure_time": eta - pd.Timedelta(minutes=90),
            "eta_delivery_note": eta,
            "planned_volume_l": [27405, 27405],
        }
    )
    out = predict_frame(trips, Predictor(tmp_path), now=pd.Timestamp("2026-11-11 10:30"))
    assert out["actual_arrival_time"].iloc[0] == pd.Timestamp("2026-11-11 03:02")
    assert out["degassing_end_time"].iloc[0] == pd.Timestamp("2026-11-11 04:38")
    assert out["anggap_rencana"].iloc[0]
    assert out["weigh_in_time"].iloc[1] == pd.Timestamp("2026-11-11 11:36")


class Sisa:
    """Model hibrida palsu: selalu menebak sisa 50 menit sampai susu siap."""

    def predict(self, X: pd.DataFrame) -> np.ndarray:
        assert "sim_med" in X.columns
        return np.full(len(X), 50.0)


def test_setelah_tiba_susu_siap_memakai_koreksi_hibrida(tmp_path: Path) -> None:
    import joblib

    joblib.dump(
        {"model": Sisa(), "features": ["sim_med", "n_lab"]}, tmp_path / "hibrida_tiba.joblib"
    )
    trips = jadwal()
    trips["actual_departure_time"] = [pd.Timestamp("2026-11-01 05:00"), pd.NaT]
    trips["actual_arrival_time"] = [pd.Timestamp("2026-11-01 07:00"), pd.NaT]
    out = predict_frame(trips, Predictor(tmp_path), now=pd.Timestamp("2026-11-01 07:01"))
    assert out["degassing_end_time"].iloc[0] == pd.Timestamp("2026-11-01 07:50")
    # truk yang belum tiba tetap memakai simulasi
    assert out["degassing_end_time"].iloc[1] != pd.Timestamp("2026-11-01 07:50")


class SisaSimulasi:
    """Model hibrida palsu: sisa menit = hasil 'median + simulasi' (fitur sim_med) apa adanya."""

    def predict(self, X: pd.DataFrame) -> np.ndarray:
        return X["sim_med"].to_numpy(float)


def test_fitur_hibrida_tidak_membuat_antrean_palsu_dari_truk_tanpa_catatan(
    tmp_path: Path,
) -> None:
    import joblib

    joblib.dump(
        {"model": SisaSimulasi(), "features": ["sim_med"]}, tmp_path / "hibrida_tiba.joblib"
    )
    # Truk A dijadwalkan 2 jam lebih awal tapi tidak ada catatan tombol; truk B baru tiba 09.00.
    eta = pd.to_datetime(["2026-11-01 06:00", "2026-11-01 07:58"])
    trips = pd.DataFrame(
        {
            "delivery_id": ["A", "B"],
            "farm_id": ["FARM-01", "FARM-01"],
            "planned_departure_time": eta - pd.Timedelta(minutes=90),
            "eta_delivery_note": eta,
            "planned_volume_l": [27405, 27405],
            "actual_departure_time": [pd.NaT, pd.Timestamp("2026-11-01 07:11")],
            "actual_arrival_time": [pd.NaT, pd.Timestamp("2026-11-01 09:00")],
        }
    )
    out = predict_frame(trips, Predictor(tmp_path), now=pd.Timestamp("2026-11-01 09:01"))
    # A dianggap sesuai perkiraan (sudah lewat), jadi B tidak antre: 4+3+11+37+8+33 = 96 menit
    assert out["degassing_end_time"].iloc[1] == pd.Timestamp("2026-11-01 10:36")


class Const:
    def predict(self, X: pd.DataFrame) -> np.ndarray:
        return np.full(len(X), 999.0)


def test_setelah_masuk_bay_susu_siap_dari_jam_asli_bukan_hibrida(tmp_path: Path) -> None:
    p = Predictor(tmp_path)
    p.hybrid = {"lab_lolos": {"model": Const(), "features": ["jam_batas"]}}
    trips = jadwal()
    jam = {
        "actual_departure_time": "05:00",
        "actual_arrival_time": "07:00",
        "weigh_in_time": "07:04",
        "sampling_start_time": "07:07",
        "sampling_end_time": "07:18",
        "lab_release_time": "07:55",
    }
    for c, j in jam.items():
        trips[c] = [pd.Timestamp(f"2026-11-01 {j}"), pd.NaT]
    lolos = predict_frame(trips, p, now=pd.Timestamp("2026-11-01 07:56"))
    assert lolos["degassing_end_time"].iloc[0] == pd.Timestamp("2026-11-01 07:55") + pd.Timedelta(
        minutes=999
    )
    trips["bay_entry_time"] = [pd.Timestamp("2026-11-01 08:00"), pd.NaT]
    trips["bay_id"] = ["UB-01", None]
    masuk = predict_frame(trips, p, now=pd.Timestamp("2026-11-01 08:01"))
    # 8 mnt persiapan + median degassing FARM-01 33 mnt, tanpa hibrida
    assert masuk["degassing_end_time"].iloc[0] == pd.Timestamp("2026-11-01 08:41")
    trips["degassing_start_time"] = [pd.Timestamp("2026-11-01 08:10"), pd.NaT]
    mulai = predict_frame(trips, p, now=pd.Timestamp("2026-11-01 08:11"))
    assert mulai["degassing_end_time"].iloc[0] == pd.Timestamp("2026-11-01 08:43")


def test_truk_belum_tiba_tidak_menyalip_truk_yang_sudah_tiba(tmp_path: Path) -> None:
    # A lewat perkiraan tiba (07.06) tapi belum tiba; B tiba 07.30 = sekarang.
    eta = pd.to_datetime(["2026-11-01 06:04", "2026-11-01 06:30"])
    trips = pd.DataFrame(
        {
            "delivery_id": ["A", "B"],
            "farm_id": ["FARM-01", "FARM-01"],
            "planned_departure_time": eta - pd.Timedelta(minutes=90),
            "eta_delivery_note": eta,
            "planned_volume_l": [27405, 27405],
            "actual_arrival_time": [pd.NaT, pd.Timestamp("2026-11-01 07:30")],
        }
    )
    out = predict_frame(trips, Predictor(tmp_path), now=pd.Timestamp("2026-11-01 07:30"))
    assert out["weigh_in_time"].iloc[1] == pd.Timestamp("2026-11-01 07:34")


class GemaNoise:
    """Model hibrida palsu yang sangat peka pada kolom acak riset (noise)."""

    def predict(self, X: pd.DataFrame) -> np.ndarray:
        return 100 * X["noise"].to_numpy(float)  # ×100: acak kecil pun tidak hilang saat dibulatkan


def test_hibrida_tidak_memakai_kolom_acak_riset(tmp_path: Path) -> None:
    import joblib

    joblib.dump({"model": GemaNoise(), "features": ["noise"]}, tmp_path / "hibrida_tiba.joblib")
    trips = jadwal()
    trips["actual_departure_time"] = [pd.Timestamp("2026-11-01 05:00"), pd.NaT]
    trips["actual_arrival_time"] = [pd.Timestamp("2026-11-01 07:00"), pd.NaT]
    out = predict_frame(trips, Predictor(tmp_path), now=pd.Timestamp("2026-11-01 07:01"))
    assert out["degassing_end_time"].iloc[0] == pd.Timestamp("2026-11-01 07:00")  # tiba + 0
