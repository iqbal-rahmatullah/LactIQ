"""Skenario padat: jadwal truk November berpola riwayat Mei–Okt (±50 truk/hari, ada antrean).

Hari produksi riwayat yang lengkap (hari pertama & terakhir terpotong jendela data, tidak dipakai)
diambil acak utuh (bootstrap per hari), lalu dipindah ke 1–30 Nov dengan jam dalam hari yang sama.
Lama tempuh baku dan volume ikut baris asalnya. Kolom = 6 kolom Future Supply; nomor truk dan
surat jalan memakai format Future Supply. File ini PENGGANTI file utama (diimpor salah satu).

Jalankan: cd backend && uv run python scripts/make_truck_schedule_padat.py [DATA_DIR]
Hasil: dataset/import/jadwal_truk_november_padat.xlsx (di luar git karena berisi data mitra).
"""

import os
import sys
from pathlib import Path

import numpy as np
import pandas as pd

COLS = [
    "delivery_id",
    "delivery_note_no",
    "farm_id",
    "planned_departure_time",
    "planned_volume_l",
    "eta_delivery_note",
]
DAY_START = pd.Timedelta(hours=6)
DAYS = pd.date_range("2026-11-01", "2026-11-30")
SHEET = "Future Supply"
OUT = Path(__file__).resolve().parents[2] / "dataset" / "import" / "jadwal_truk_november_padat.xlsx"


def production_day(ts: pd.Series) -> pd.Series:
    """Hari produksi 06.00–06.00, ditentukan dari ETA (sama dengan tanggal surat jalan)."""
    return (ts - DAY_START).dt.normalize()


def complete_days(hist: pd.DataFrame) -> list[pd.Timestamp]:
    return sorted(production_day(hist.eta_delivery_note).unique())[1:-1]


def bootstrap_days(
    hist: pd.DataFrame, target_days: pd.DatetimeIndex, rng: np.random.Generator
) -> pd.DataFrame:
    """Tiap hari target = salinan utuh satu hari riwayat lengkap yang diambil acak."""
    day = production_day(hist.eta_delivery_note)
    pool = complete_days(hist)
    parts = []
    for target, i in zip(target_days, rng.choice(len(pool), size=len(target_days)), strict=True):
        g = hist[day == pool[i]]
        shift = target - pool[i]  # kelipatan hari: jam dalam hari & lama tempuh tetap
        parts.append(
            g.assign(
                planned_departure_time=g.planned_departure_time + shift,
                eta_delivery_note=g.eta_delivery_note + shift,
            )
        )
    out = pd.concat(parts).sort_values(["eta_delivery_note", "farm_id"]).reset_index(drop=True)
    seq = range(1, len(out) + 1)
    out["delivery_id"] = [f"FUT-RDLV-{s:05d}" for s in seq]
    pday = production_day(out.eta_delivery_note)
    out["delivery_note_no"] = [
        f"SJ-{f[-2:]}-{d:%Y%m%d}-F{s:05d}" for f, d, s in zip(out.farm_id, pday, seq, strict=True)
    ]
    return out[COLS]


def check(out: pd.DataFrame, hist: pd.DataFrame) -> None:
    assert list(out.columns) == COLS
    travel = hist.eta_delivery_note - hist.planned_departure_time
    per_farm = travel.groupby(hist.farm_id).unique()
    assert all(len(v) == 1 for v in per_farm), "lama tempuh riwayat per farm tidak tetap"
    rule = out.farm_id.map({f: pd.Timedelta(v[0]) for f, v in per_farm.items()})
    assert (out.eta_delivery_note - out.planned_departure_time == rule).all(), "aturan tempuh"
    day = production_day(out.eta_delivery_note)
    assert list(day.unique()) == list(DAYS)
    hist_days = hist[production_day(hist.eta_delivery_note).isin(complete_days(hist))]
    counts = hist_days.groupby(production_day(hist_days.eta_delivery_note)).size()
    per_day = out.groupby(day).size()
    assert per_day.between(counts.min(), counts.max()).all()
    assert list(out.delivery_id) == [f"FUT-RDLV-{s:05d}" for s in range(1, len(out) + 1)]
    assert out.delivery_note_no.str.fullmatch(r"SJ-0[1-3]-202611\d\d-F\d{5}").all()


def compare(out: pd.DataFrame, hist: pd.DataFrame) -> None:
    hist = hist[production_day(hist.eta_delivery_note).isin(complete_days(hist))]

    def stats(x: pd.DataFrame) -> dict[str, object]:
        per_day = x.groupby(production_day(x.eta_delivery_note)).size()
        hour = x.planned_departure_time.dt.hour // 3 * 3
        return {
            "truk/hari P10·P50·P90": per_day.quantile([0.1, 0.5, 0.9]).round(1).tolist(),
            "farm %": (x.farm_id.value_counts(normalize=True).sort_index() * 100).round(1).tolist(),
            "berangkat per 3 jam %": (hour.value_counts(normalize=True).sort_index() * 100)
            .round(1)
            .tolist(),
            "volume min·P10·P50·P90·max": x.planned_volume_l.quantile([0, 0.1, 0.5, 0.9, 1])
            .round(0)
            .astype(int)
            .tolist(),
        }

    a, b = stats(hist), stats(out)
    for k in a:
        print(f"  {k:28s} riwayat {a[k]}\n  {'':28s} padat   {b[k]}")


def main() -> None:
    data_dir = Path(sys.argv[1] if len(sys.argv) > 1 else os.environ["DATA_DIR"])
    hist = pd.read_excel(data_dir / "04_Milk_Receiving_Plan.xlsx", sheet_name="Receiving Plan")
    out = bootstrap_days(hist, DAYS, np.random.default_rng(2026))
    check(out, hist)
    OUT.parent.mkdir(parents=True, exist_ok=True)
    out.to_excel(OUT, sheet_name=SHEET, index=False)
    print(f"{OUT.name}: {len(out)} truk, {out.planned_volume_l.sum():,} L, 30 hari produksi")
    compare(out, hist)


if __name__ == "__main__":
    main()
