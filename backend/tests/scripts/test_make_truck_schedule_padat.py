import numpy as np
import pandas as pd

from scripts.make_truck_schedule_padat import bootstrap_days

TRAVEL = {"FARM-01": 90, "FARM-02": 150, "FARM-03": 190}


def history() -> pd.DataFrame:
    """4 hari produksi: hari pertama & terakhir terpotong (tepi), 2 hari tengah lengkap."""
    rows = []
    for day, n in [("2026-05-01", 1), ("2026-05-02", 3), ("2026-05-03", 2), ("2026-05-04", 1)]:
        for k in range(n):
            farm = ["FARM-01", "FARM-02", "FARM-03"][k % 3]
            eta = pd.Timestamp(day) + pd.Timedelta(hours=7 + k, minutes=n)
            rows.append(
                {
                    "delivery_id": f"RDLV-{len(rows) + 1:06d}",
                    "delivery_note_no": "x",
                    "farm_id": farm,
                    "planned_departure_time": eta - pd.Timedelta(minutes=TRAVEL[farm]),
                    "planned_volume_l": 20_000 + 100 * n + k,
                    "eta_delivery_note": eta,
                }
            )
    return pd.DataFrame(rows)


def test_bootstrap_copies_whole_complete_days_onto_target_days() -> None:
    days = pd.date_range("2026-11-01", periods=3)

    out = bootstrap_days(history(), days, np.random.default_rng(1))

    pday = (out.eta_delivery_note - pd.Timedelta(hours=6)).dt.normalize()
    assert list(pday.unique()) == list(days)
    for _, g in out.groupby(pday):
        n = len(g)
        assert n in {2, 3}  # hanya hari lengkap; hari tepi (1 truk) tidak dipakai
        assert set(g.planned_volume_l) == {20_000 + 100 * n + k for k in range(n)}
        tod = (g.eta_delivery_note - g.eta_delivery_note.dt.normalize()).sort_values()
        assert list(tod) == [pd.Timedelta(hours=7 + k, minutes=n) for k in range(n)]
    travel = out.farm_id.map(lambda f: pd.Timedelta(minutes=TRAVEL[f]))
    assert (out.eta_delivery_note - out.planned_departure_time == travel).all()
    assert list(out.delivery_id[:2]) == ["FUT-RDLV-00001", "FUT-RDLV-00002"]
    assert out.delivery_note_no[0] == f"SJ-{out.farm_id[0][-2:]}-20261101-F00001"
