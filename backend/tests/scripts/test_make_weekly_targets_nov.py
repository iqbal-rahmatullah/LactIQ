import numpy as np
import pandas as pd

from scripts.make_weekly_targets_nov import extend_weeks


def plan() -> pd.DataFrame:
    rows = []
    for week, packs in [(1, (1000, 2000)), (2, (1010, 1980))]:
        for sku, size, n in zip(("A-1000-EXP", "B-250-LOCAL"), (1000, 250), packs, strict=True):
            rows.append(
                {
                    "proposal_id": f"WPP-{len(rows) + 1:04d}",
                    "week": week,
                    "week_start_sunday": pd.Timestamp("2026-11-01") + pd.Timedelta(weeks=week - 1),
                    "sku_id": sku,
                    "product_name": sku[0],
                    "pack_size_ml": size,
                    "market": sku.split("-")[-1],
                    "target_packs": n,
                    "target_volume_l": n * size / 1000,
                }
            )
    return pd.DataFrame(rows)


def test_extend_weeks_scales_week_2_with_observed_ratios() -> None:
    out = extend_weeks(plan(), (3, 4), np.random.default_rng(0))

    w3 = out[out.week == 3].reset_index(drop=True)
    assert list(w3.proposal_id) == ["WPP-0005", "WPP-0006"]
    assert (w3.week_start_sunday == pd.Timestamp("2026-11-15")).all()
    assert list(w3.sku_id) == ["A-1000-EXP", "B-250-LOCAL"]
    allowed = [{round(1010 * r) for r in (1.01, 0.99)}, {round(1980 * r) for r in (1.01, 0.99)}]
    for packs, ok in zip(w3.target_packs, allowed, strict=True):
        assert packs in ok
    assert np.allclose(w3.target_volume_l, w3.target_packs * w3.pack_size_ml / 1000)
    assert list(out[out.week == 4].proposal_id) == ["WPP-0007", "WPP-0008"]
