"""Jadwal truk November penuh untuk impor (sheet "Future Supply", 6 kolom mitra).

1–14 Nov = baris asli `04_Milk_Receiving_Plan.xlsx` sheet Future Supply, tidak diubah.
15–30 Nov melanjutkan pola yang DIBACA dari baris asli (tidak ada angka pola yang ditulis tangan):
- tiap hari produksi (06.00–06.00) punya jumlah slot sama; ETA = 06.00 + slot × jarak
  + offset tetap per farm;
- farm bergiliran per slot; semua hari dalam satu minggu mulai dari farm yang sama, dan titik
  mulainya bergeser tetap tiap minggu;
- volume: total seminggu dibagi rata ke 7 hari (sisa di hari ke-7), lalu ke slot (sisa di slot
  terakhir). Total minggu baru diambil acak dari total minggu yang ada di data;
- berangkat = ETA − lama tempuh baku farm; nomor truk & surat jalan melanjutkan urutan.

Jalankan: cd backend && uv run python scripts/make_truck_schedule_nov.py [DATA_DIR]
Hasil: dataset/import/jadwal_truk_november.xlsx (di luar git karena berisi data mitra).
"""

import os
import sys
from pathlib import Path
from typing import Any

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
LAST_DAY = pd.Timestamp("2026-11-30")
SHEET = "Future Supply"
OUT = Path(__file__).resolve().parents[2] / "dataset" / "import" / "jadwal_truk_november.xlsx"


def production_day(ts: pd.Series) -> pd.Series:
    """Hari produksi 06.00–06.00, ditentukan dari ETA (sama dengan tanggal surat jalan)."""
    return (ts - DAY_START).dt.normalize()


def day_volumes(week_total: int, dow: int, slots: int) -> list[int]:
    """Total minggu → hari (sisa di hari ke-7) → slot (sisa di slot terakhir)."""
    per_day = week_total // 7
    day_total = per_day if dow < 6 else week_total - 6 * per_day
    per_slot = day_total // slots
    return [per_slot] * (slots - 1) + [day_total - (slots - 1) * per_slot]


def sj_number(farm: str, day: pd.Timestamp, seq: int) -> str:
    return f"SJ-{farm[-2:]}-{day:%Y%m%d}-F{seq:05d}"


def infer(real: pd.DataFrame) -> dict[str, Any]:
    """Baca aturan pembuatan jadwal dari baris asli; gagal (assert) kalau ada yang tidak cocok."""
    r = real.sort_values("eta_delivery_note").reset_index(drop=True)
    day = production_day(r.eta_delivery_note)
    slot = r.groupby(day).cumcount()
    per_day = r.groupby(day).size()
    slots = int(per_day.iloc[0])
    assert (per_day == slots).all(), "jumlah truk per hari tidak sama"
    farms = sorted(r.farm_id.unique())
    n = len(farms)

    offset = r.eta_delivery_note - (day + DAY_START)
    first = offset[day == day.iloc[0]].reset_index(drop=True)
    spacing = (first[n] - first[0]) / n  # slot 0 dan slot n = farm yang sama
    farm_offset = (offset - slot * spacing).groupby(r.farm_id).unique()
    travel = (r.eta_delivery_note - r.planned_departure_time).groupby(r.farm_id).unique()
    assert all(len(v) == 1 for v in farm_offset), "offset ETA per farm tidak tetap"
    assert all(len(v) == 1 for v in travel), "lama tempuh per farm tidak tetap"

    idx = r.farm_id.map(farms.index)
    day_start = ((idx - slot) % n).groupby(day).unique()
    assert all(len(v) == 1 for v in day_start), "giliran farm dalam sehari tidak urut"
    week = (day - day.iloc[0]).dt.days // 7
    week_start = ((idx - slot) % n).groupby(week).unique()
    assert all(len(v) == 1 for v in week_start), "hari dalam seminggu mulai dari farm berbeda"
    starts = [int(v[0]) for v in week_start]
    shift = (starts[1] - starts[0]) % n
    assert all(s == (starts[0] + w * shift) % n for w, s in enumerate(starts))

    weekly_totals = [int(t) for t in r.planned_volume_l.groupby(week).sum()]
    for w, total in enumerate(weekly_totals):
        for d, g in r[week == w].groupby(day[week == w]):
            dow = (d - day.iloc[0]).days % 7
            assert list(g.planned_volume_l) == day_volumes(total, dow, slots), "aturan volume"

    return {
        "first_day": day.iloc[0],
        "slots": slots,
        "farms": farms,
        "spacing": spacing,
        "farm_offset": {f: pd.Timedelta(v[0]) for f, v in farm_offset.items()},
        "travel": {f: pd.Timedelta(v[0]) for f, v in travel.items()},
        "start": starts[0],
        "shift": shift,
        "weekly_totals": weekly_totals,
    }


def extend(real: pd.DataFrame, last_day: pd.Timestamp, rng: np.random.Generator) -> pd.DataFrame:
    """Baris asli + hari produksi berikutnya sampai `last_day`, mengikuti pola hasil `infer`."""
    p = infer(real)
    r = real.sort_values("eta_delivery_note").reset_index(drop=True)[COLS]
    seq = int(r.delivery_id.str[-5:].astype(int).max())
    totals = dict(enumerate(p["weekly_totals"]))
    rows = []
    day = production_day(r.eta_delivery_note).iloc[-1] + pd.Timedelta(days=1)
    while day <= last_day:
        week, dow = divmod((day - p["first_day"]).days, 7)
        if week not in totals:
            totals[week] = int(rng.choice(p["weekly_totals"]))
        start = (p["start"] + week * p["shift"]) % len(p["farms"])
        for k, vol in enumerate(day_volumes(totals[week], dow, p["slots"])):
            seq += 1
            farm = p["farms"][(start + k) % len(p["farms"])]
            eta = day + DAY_START + k * p["spacing"] + p["farm_offset"][farm]
            rows.append(
                {
                    "delivery_id": f"FUT-RDLV-{seq:05d}",
                    "delivery_note_no": sj_number(farm, day, seq),
                    "farm_id": farm,
                    "planned_departure_time": eta - p["travel"][farm],
                    "planned_volume_l": vol,
                    "eta_delivery_note": eta,
                }
            )
        day += pd.Timedelta(days=1)
    return pd.concat([r, pd.DataFrame(rows, columns=COLS)], ignore_index=True)


def check(full: pd.DataFrame, real: pd.DataFrame) -> None:
    """Semua aturan berlaku di seluruh baris, dan statistik bagian baru = bagian asli."""
    p = infer(real)
    assert list(full.columns) == COLS
    n_real = len(real)
    head = full.iloc[:n_real].reset_index(drop=True)
    pd.testing.assert_frame_equal(
        head, real.sort_values("eta_delivery_note").reset_index(drop=True)[COLS], check_dtype=False
    )
    day = production_day(full.eta_delivery_note)
    per_day = full.groupby(day).size()
    assert list(per_day.index) == list(pd.date_range(p["first_day"], LAST_DAY))
    assert (per_day == p["slots"]).all()
    slot = full.groupby(day).cumcount()
    rule = day + DAY_START + slot * p["spacing"] + full.farm_id.map(p["farm_offset"])
    assert (full.eta_delivery_note == rule).all(), "aturan ETA"
    travel = full.eta_delivery_note - full.planned_departure_time
    assert (travel == full.farm_id.map(p["travel"])).all(), "aturan tempuh"
    seq = range(1, len(full) + 1)
    assert list(full.delivery_id) == [f"FUT-RDLV-{s:05d}" for s in seq]
    sj = [sj_number(f, d, s) for f, d, s in zip(full.farm_id, day, seq, strict=True)]
    assert list(full.delivery_note_no) == sj

    def farm_mix(x: pd.DataFrame) -> set[tuple[int, ...]]:
        counts = x.groupby(production_day(x.eta_delivery_note)).farm_id.value_counts()
        return {tuple(sorted(g)) for _, g in counts.groupby(level=0)}

    new = full.iloc[n_real:]
    assert farm_mix(new) == farm_mix(real), "campuran farm per hari berbeda"
    lo, hi = real.planned_volume_l.min(), real.planned_volume_l.max()
    assert new.planned_volume_l.between(lo, hi).all(), "volume di luar rentang data asli"


def main() -> None:
    data_dir = Path(sys.argv[1] if len(sys.argv) > 1 else os.environ["DATA_DIR"])
    real = pd.read_excel(data_dir / "04_Milk_Receiving_Plan.xlsx", sheet_name=SHEET)
    full = extend(real, LAST_DAY, np.random.default_rng(2026))
    check(full, real)
    OUT.parent.mkdir(parents=True, exist_ok=True)
    full.to_excel(OUT, sheet_name=SHEET, index=False)
    back = pd.read_excel(OUT, sheet_name=SHEET)
    for c in ("planned_departure_time", "eta_delivery_note"):
        assert (back[c] - full[c]).abs().max() < pd.Timedelta(milliseconds=1), "presisi jam hilang"

    day = production_day(full.eta_delivery_note)
    week = (day - day.iloc[0]).dt.days // 7 + 1
    print(f"{OUT.name}: {len(full)} truk, {day.nunique()} hari produksi ({len(real)} asli)")
    for w, g in full.groupby(week):
        d = production_day(g.eta_delivery_note)
        src = "asli" if g.index.max() < len(real) else "dibuat"
        print(
            f"  minggu {w}: {d.min():%d}–{d.max():%d} Nov · {len(g)} truk · "
            f"{g.planned_volume_l.sum():,} L · mulai {g.farm_id.iloc[0]} · {src}"
        )
    print("  campuran farm:", full.farm_id.value_counts().sort_index().to_dict())


if __name__ == "__main__":
    main()
