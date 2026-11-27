import numpy as np
import pandas as pd

from scripts.make_truck_schedule_nov import extend, infer

FARMS = ["FARM-01", "FARM-02", "FARM-03"]
SLOTS = 4
SPACING = pd.Timedelta(hours=6)
FARM_OFF = {
    "FARM-01": pd.Timedelta(seconds=232.235),
    "FARM-02": pd.Timedelta(seconds=234.869),
    "FARM-03": pd.Timedelta(seconds=247.519),
}
TRAVEL = {"FARM-01": 90, "FARM-02": 150, "FARM-03": 190}
TOTALS = (1_000_003, 1_000_500)


def synthetic() -> pd.DataFrame:
    """2 minggu × 7 hari × 4 slot, dibuat dengan aturan yang sama seperti Future Supply."""
    rows, seq = [], 0
    for w, (start, total) in enumerate(zip((0, 2), TOTALS, strict=True)):
        for dow in range(7):
            day = pd.Timestamp("2026-11-01") + pd.Timedelta(days=7 * w + dow)
            day_total = total // 7 if dow < 6 else total - 6 * (total // 7)
            for k in range(SLOTS):
                seq += 1
                farm = FARMS[(start + k) % 3]
                eta = day + pd.Timedelta(hours=6) + k * SPACING + FARM_OFF[farm]
                vol = day_total // SLOTS
                if k == SLOTS - 1:
                    vol = day_total - (SLOTS - 1) * vol
                rows.append(
                    {
                        "delivery_id": f"FUT-RDLV-{seq:05d}",
                        "delivery_note_no": f"SJ-{farm[-2:]}-{day:%Y%m%d}-F{seq:05d}",
                        "farm_id": farm,
                        "planned_departure_time": eta - pd.Timedelta(minutes=TRAVEL[farm]),
                        "planned_volume_l": vol,
                        "eta_delivery_note": eta,
                    }
                )
    return pd.DataFrame(rows)


def test_infer_reads_the_generation_rules() -> None:
    p = infer(synthetic())

    assert p["slots"] == SLOTS
    assert p["spacing"] == SPACING
    assert p["start"] == 0 and p["shift"] == 2
    assert p["farm_offset"] == FARM_OFF
    assert p["travel"] == {f: pd.Timedelta(minutes=m) for f, m in TRAVEL.items()}
    assert sorted(p["weekly_totals"]) == sorted(TOTALS)


def test_extend_starts_week_3_with_shifted_farm_and_continues_ids() -> None:
    real = synthetic()

    out = extend(real, last_day=pd.Timestamp("2026-11-16"), rng=np.random.default_rng(0))
    new = out.iloc[len(real) :].reset_index(drop=True)

    assert len(new) == 2 * SLOTS
    assert list(new.farm_id[:SLOTS]) == ["FARM-02", "FARM-03", "FARM-01", "FARM-02"]
    assert new.delivery_id[0] == "FUT-RDLV-00057"
    assert new.delivery_note_no[0] == "SJ-02-20261115-F00057"
    assert new.eta_delivery_note[0] == pd.Timestamp("2026-11-15 06:00") + FARM_OFF["FARM-02"]
    travel = new.farm_id.map(lambda f: pd.Timedelta(minutes=TRAVEL[f]))
    assert (new.eta_delivery_note - new.planned_departure_time == travel).all()
    assert new.planned_volume_l[:SLOTS].sum() in {t // 7 for t in TOTALS}
