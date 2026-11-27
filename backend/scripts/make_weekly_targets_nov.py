"""Target SKU mingguan November (sheet "Proposed Planning", 9 kolom mitra), satu file per minggu.

Minggu 1–2 = baris asli `06_Future_Production_Planning.xlsx`. Minggu 3–4: target pack minggu 2
× faktor yang diambil acak dari 44 rasio minggu2/minggu1 di data (beda antar minggu di data
hanya ±1,5%); target_volume_l = pack × ml / 1000; proposal_id melanjutkan urutan.

Jalankan: cd backend && uv run python scripts/make_weekly_targets_nov.py [DATA_DIR]
Hasil: dataset/import/target_sku_minggu{1..4}.xlsx (di luar git karena berisi data mitra).
"""

import os
import sys
from pathlib import Path

import numpy as np
import pandas as pd

SHEET = "Proposed Planning"
OUT_DIR = Path(__file__).resolve().parents[2] / "dataset" / "import"


def extend_weeks(
    plan: pd.DataFrame, weeks: tuple[int, ...], rng: np.random.Generator
) -> pd.DataFrame:
    w1 = plan[plan.week == 1].reset_index(drop=True)
    w2 = plan[plan.week == 2].reset_index(drop=True)
    assert (w1.sku_id == w2.sku_id).all(), "urutan SKU minggu 1 dan 2 berbeda"
    ratios = (w2.target_packs / w1.target_packs).to_numpy()
    seq = int(plan.proposal_id.str[-4:].astype(int).max())
    parts = [plan]
    for week in weeks:
        packs = (w2.target_packs * rng.choice(ratios, size=len(w2))).round().astype("int64")
        parts.append(
            w2.assign(
                proposal_id=[f"WPP-{s:04d}" for s in range(seq + 1, seq + 1 + len(w2))],
                week=week,
                week_start_sunday=w2.week_start_sunday + pd.Timedelta(weeks=week - 2),
                target_packs=packs,
                target_volume_l=packs * w2.pack_size_ml / 1000,
            )
        )
        seq += len(w2)
    return pd.concat(parts, ignore_index=True)[plan.columns]


def check(out: pd.DataFrame, plan: pd.DataFrame) -> None:
    assert list(out.columns) == list(plan.columns)
    pd.testing.assert_frame_equal(out.iloc[: len(plan)], plan)
    assert (out.groupby("week").sku_id.nunique() == plan.sku_id.nunique()).all()
    assert out.groupby("week").sku_id.count().eq(plan.sku_id.nunique()).all()
    assert np.allclose(out.target_volume_l, out.target_packs * out.pack_size_ml / 1000)
    assert out.proposal_id.is_unique
    totals = out.groupby("week")[["target_packs", "target_volume_l"]].sum()
    for ref in (1, 2):
        assert ((totals / totals.loc[ref] - 1).abs() <= 0.015).all().all(), "total > ±1,5%"


def main() -> None:
    data_dir = Path(sys.argv[1] if len(sys.argv) > 1 else os.environ["DATA_DIR"])
    plan = pd.read_excel(data_dir / "06_Future_Production_Planning.xlsx", sheet_name=SHEET)
    out = extend_weeks(plan, (3, 4), np.random.default_rng(2026))
    check(out, plan)
    OUT_DIR.mkdir(parents=True, exist_ok=True)
    base = out[out.week == 2].target_packs.sum()
    for week, g in out.groupby("week"):
        path = OUT_DIR / f"target_sku_minggu{week}.xlsx"
        g.to_excel(path, sheet_name=SHEET, index=False)
        src = "asli" if week <= 2 else "dibuat"
        print(
            f"{path.name}: {g.sku_id.nunique()} SKU · {g.target_packs.sum():,} pack · "
            f"{g.target_volume_l.sum():,.0f} L · vs minggu 2 {g.target_packs.sum() / base - 1:+.2%}"
            f" · mulai {g.week_start_sunday.iloc[0]:%d %b} · {src}"
        )


if __name__ == "__main__":
    main()
