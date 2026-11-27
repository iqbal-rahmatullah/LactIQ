"""Sifat jadwal penjadwal kampanye (bukan jadwal persis), dengan pabrik sintetis kecil."""

import time
from dataclasses import replace

from app.solver.kampanye.checker import check
from app.solver.kampanye.cpsat import solve
from app.solver.kampanye.model import (
    Campaign,
    PathSpec,
    Problem,
    Run,
    SkuDemand,
    Supply,
    changeover_min,
    timeline,
)

DAY = 24 * 60
PATHS = (
    PathSpec("P1", "ST-1", "AT-1", ("F1", "F2"), gap_min=105, draw_lph=24_000, hold_min=480),
    PathSpec("P2", "ST-2", "AT-2", ("F3",), gap_min=110, draw_lph=16_000, hold_min=480),
)
SPEED = {"F1": 6_000, "F2": 4_000, "F3": 5_000}


def sku(
    sku_id: str, liquid: str, size: str, market: str, ml: int, fillers: tuple[str, ...], target: int
) -> SkuDemand:
    fraction = 0.9 if "-CH" in liquid else 1.0
    return SkuDemand(sku_id, liquid, size, market, ml, fraction, fillers, target)


SKUS = (
    sku("A-FC-1000-L", "A-FC", "L1000", "LOCAL", 1000, ("F1", "F2"), 30_000),
    sku("A-FC-1000-E", "A-FC", "L1000", "EXP", 1000, ("F1", "F2"), 10_000),
    sku("A-FC-500-L", "A-FC", "S500", "LOCAL", 500, ("F1",), 20_000),
    sku("A-CH-1000-L", "A-CH", "L1000", "LOCAL", 1000, ("F1", "F2"), 15_000),
    sku("B-FC-1000-L", "B-FC", "L1000", "LOCAL", 1000, ("F3",), 25_000),
)


def plenty(horizon: int, base: float = 200_000) -> Supply:
    times = tuple(range(90, horizon + 1, 90))
    return Supply(times, tuple(20_000.0 * (i + 1) for i in range(len(times))), base)


def plant(**kw: object) -> Problem:
    base = Problem(2 * DAY, PATHS, SKUS, SPEED, plenty(2 * DAY), max_seconds=4)
    return replace(base, **kw)  # type: ignore[arg-type]


def test_jadwal_lolos_pemeriksa_dan_menutup_target() -> None:
    p = plant()
    sol = solve(p)
    assert check(p, sol.campaigns) == []
    assert sol.status in {"OPTIMAL", "FEASIBLE"}
    assert sol.metrics.cover_packs >= 0.99
    assert sol.metrics.cover_packs >= sol.cover_greedy - 1e-9
    assert all(c.liquid in {"A-FC", "A-CH", "B-FC"} for c in sol.campaigns)


def test_kampanye_terkunci_tetap_dan_dihormati() -> None:
    locked = Campaign("P1", "A-CH", 0, 300, (Run("A-CH-1000-L", "F1", 200),))
    p = plant(fixed=(locked,))
    sol = solve(p)
    assert locked in sol.campaigns
    assert check(p, sol.campaigns) == []
    others = [c for c in sol.campaigns if c.path_id == "P1" and c != locked]
    assert all(c.start_min >= locked.end_min + 105 for c in others)


def test_jendela_berhenti_tidak_dipakai() -> None:
    p = plant(blocked={"P1": ((600, 1_200),)})
    sol = solve(p)
    assert check(p, sol.campaigns) == []
    p1 = [c for c in sol.campaigns if c.path_id == "P1"]
    assert not [c for c in p1 if c.start_min < 1_200 and c.end_min > 600]
    assert sol.metrics.cover_packs > 0.9


def test_susu_kurang_cakupan_parsial_dengan_catatan() -> None:
    p = plant(supply=Supply((), (), 20_000))
    sol = solve(p)
    assert check(p, sol.campaigns) == []
    assert 0 < sol.metrics.cover_liters < 0.25
    assert any(n.startswith("Susu kurang") for n in sol.notes)


def test_sku_tanpa_filler_jadi_catatan_bukan_error() -> None:
    p = plant(skus=(*SKUS, sku("Z-FC-1000-L", "Z-FC", "L1000", "LOCAL", 1000, ("FX",), 5_000)))
    sol = solve(p)
    assert any("Z-FC-1000-L tidak bisa dibuat" in n for n in sol.notes)
    assert check(p, sol.campaigns) == []


def test_batas_waktu_dipatuhi() -> None:
    week = 7 * DAY
    big = tuple(replace(s, target_packs=s.target_packs * 4) for s in SKUS)
    p = plant(horizon_min=week, skus=big, supply=plenty(week), max_seconds=1.5)
    t0 = time.monotonic()
    sol = solve(p)
    assert time.monotonic() - t0 < p.max_seconds + 1.5
    assert check(p, sol.campaigns) == []


def test_deterministik() -> None:
    assert solve(plant()).campaigns == solve(plant()).campaigns


def test_pemeriksa_menangkap_pelanggaran() -> None:
    p = plant(supply=Supply((), (), 1_000))
    bad = [
        Campaign("P1", "A-FC", 0, 600, (Run("A-FC-1000-L", "F1", 500),)),
        Campaign(
            "P1", "A-FC", 650, 800, (Run("B-FC-1000-L", "F1", 60), Run("A-FC-500-L", "F1", 10))
        ),
    ]
    rules = {v.rule for v in check(p, bad)}
    assert {"durasi", "jeda_cip", "filler", "cairan", "run_min", "susu"} <= rules


def test_urutan_isi_dan_ganti_produk() -> None:
    p = plant()
    c = Campaign(
        "P1",
        "A-FC",
        0,
        300,
        (Run("A-FC-1000-E", "F1", 60), Run("A-FC-1000-L", "F1", 60), Run("A-FC-500-L", "F1", 60)),
    )
    slots = [(s.kind, s.start_min, s.end_min) for s in timeline(p, c)]
    assert slots == [
        ("siap", 0, 26),
        ("isi", 26, 86),
        ("ganti", 86, 101),
        ("isi", 101, 161),
        ("ganti", 161, 221),
        ("isi", 221, 281),
    ]
    assert changeover_min(p, c, "F1") == 75
