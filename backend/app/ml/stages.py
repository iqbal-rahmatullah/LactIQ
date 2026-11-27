"""Tahap penerimaan per truk dari file mitra: 04 (rencana truk) + 03 (riwayat penerimaan)."""

from pathlib import Path

import pandas as pd

# Nama tahap → (kolom mulai, kolom selesai). Nama kolom sama dengan file 03/04.
DURATIONS: dict[str, tuple[str, str]] = {
    "telat_berangkat": ("planned_departure_time", "actual_departure_time"),
    "tempuh": ("actual_departure_time", "actual_arrival_time"),
    "tunggu_timbang": ("actual_arrival_time", "weigh_in_time"),
    "jalan_sampel": ("weigh_in_time", "sampling_start_time"),
    "ambil_sampel": ("sampling_start_time", "sampling_end_time"),
    "uji_lab": ("sampling_end_time", "lab_release_time"),
    "antre_bay": ("lab_release_time", "bay_entry_time"),
    "bay_degas": ("bay_entry_time", "degassing_start_time"),
    "degassing": ("degassing_start_time", "degassing_end_time"),
    # Gabungan yang dipakai PPIC
    "telat_sj": ("eta_delivery_note", "actual_arrival_time"),  # tiba vs ETA surat jalan
    "susu_siap": ("actual_arrival_time", "degassing_end_time"),  # tiba → selesai dipompa
}


TIME_COLUMNS = sorted({c for pair in DURATIONS.values() for c in pair})


def complete(df: pd.DataFrame) -> pd.DataFrame:
    """Lengkapi kolom jam yang belum ada (NaT = belum terjadi) lalu hitung lama tahap."""
    missing = {c: pd.Series(pd.NaT, index=df.index, dtype="datetime64[ns]") for c in TIME_COLUMNS}
    out = df.assign(**{c: v for c, v in missing.items() if c not in df})
    return add_durations(out)


def add_durations(df: pd.DataFrame) -> pd.DataFrame:
    """Tambah kolom lama tiap tahap (menit), bulan, dan hari produksi (mulai 06.00)."""
    out = df.copy()
    for name, (start, end) in DURATIONS.items():
        if start in out and end in out:
            out[name] = (out[end] - out[start]).dt.total_seconds() / 60
    out["month"] = out["planned_departure_time"].dt.month
    out["pday"] = (out["planned_departure_time"] - pd.Timedelta(hours=6)).dt.date
    return out


def load_history(data_dir: Path) -> pd.DataFrame:
    """Gabungan riwayat 9.200 truk Mei–Okt, urut jadwal berangkat."""
    plan = pd.read_excel(data_dir / "04_Milk_Receiving_Plan.xlsx", sheet_name="Receiving Plan")
    hist = pd.read_excel(data_dir / "03_Milk_Receiving_History.xlsx")
    df = plan.merge(hist.drop(columns=["delivery_note_no", "farm_id"]), on="delivery_id")
    df = df.sort_values("planned_departure_time", kind="stable").reset_index(drop=True)
    return add_durations(df)
