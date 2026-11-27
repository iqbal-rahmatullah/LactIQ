"""Pemeriksa aturan independen (#39) untuk jadwal dari mana pun: CP-SAT, jadwal awal, seret manual,
usulan susun ulang. Sengaja tidak memakai kode solver supaya kesalahan solver ikut tertangkap."""

from collections.abc import Mapping, Sequence

import numpy as np

from app.solver.kampanye.model import (
    Campaign,
    Metrics,
    Problem,
    SkuDemand,
    Violation,
    changeover_min,
    supply_at,
)

GRID_MIN = 15
TOLERANCE_L = 1.0


def _rb(x: float) -> str:
    return f"{x:,.0f}".replace(",", ".")


def _hours(minutes: int) -> str:
    return f"{minutes / 60:g}".replace(".", ",")


def _fresh_l(c: Campaign, skus: Mapping[str, SkuDemand], speed: Mapping[str, int]) -> float:
    return sum(
        r.minutes * speed[r.filler] / 60 * skus[r.sku_id].ml / 1000 * skus[r.sku_id].milk_fraction
        for r in c.runs
        if r.sku_id in skus and r.filler in speed
    )


def _grid(horizon: int) -> np.ndarray:
    return np.unique(np.append(np.arange(0, horizon + 1, GRID_MIN), horizon)).astype(float)


def _usage(problem: Problem, campaigns: Sequence[Campaign], grid: np.ndarray) -> np.ndarray:
    """Susu terpakai sejak menit 0, ditarik merata dari mulai sampai selesai kampanye."""
    skus = {s.sku_id: s for s in problem.skus}
    out = np.zeros(len(grid))
    for c in campaigns:
        span = max(c.end_min - c.start_min, 1)
        before = min(1.0, max(0.0, -c.start_min / span))
        out += _fresh_l(c, skus, problem.speed_packph) * (
            np.clip((grid - c.start_min) / span, 0, 1) - before
        )
    return out


def _supply(problem: Problem, grid: np.ndarray) -> np.ndarray:
    assert problem.supply is not None
    return np.array([supply_at(problem.supply, int(g)) for g in grid])


def check(problem: Problem, campaigns: Sequence[Campaign]) -> list[Violation]:
    rules, horizon = problem.rules, problem.horizon_min
    paths = {p.path_id: p for p in problem.paths}
    skus = {s.sku_id: s for s in problem.skus}
    fixed = set(problem.fixed)
    out: list[Violation] = []
    present = set(campaigns)
    for c in problem.fixed:
        if c not in present:
            out.append(
                Violation(
                    "terkunci",
                    f"Kampanye terkunci {c.path_id} (mulai menit {c.start_min}) "
                    "berubah atau hilang",
                    c.path_id,
                    c.start_min,
                )
            )

    by_path: dict[str, list[Campaign]] = {}
    for c in campaigns:
        by_path.setdefault(c.path_id, []).append(c)
    for pid, cs in by_path.items():
        path = paths.get(pid)
        if path is None:
            out.append(Violation("jalur", f"Jalur {pid} tidak dikenal", pid))
            continue
        cs.sort(key=lambda c: (c.start_min, c.end_min))
        for i, c in enumerate(cs, 1):
            name = f"{pid} kampanye {i} (mulai menit {c.start_min})"
            dur = c.end_min - c.start_min

            def add(rule: str, text: str, asset: str | None, at: int | None = c.start_min) -> None:
                out.append(Violation(rule, text, asset, at))

            if dur <= 0:
                add("durasi", f"{name} tidak punya durasi (selesai ≤ mulai)", path.aseptic_tank)
            if c.end_min > horizon or (c.start_min < 0 and c not in fixed):
                add("horizon", f"{name} di luar jadwal (menit 0–{horizon})", path.sterilizer)
            if dur > path.hold_min:
                add(
                    "durasi",
                    f"{name} lebih dari {_hours(path.hold_min)} jam: "
                    f"batas aseptic tank {path.aseptic_tank}",
                    path.aseptic_tank,
                )
            for w0, w1 in problem.blocked.get(pid, ()):
                if c.start_min < w1 and c.end_min > w0:
                    add(
                        "blokir",
                        f"{name} jalan saat jalur {pid} berhenti (menit {w0}–{w1})",
                        pid,
                        max(c.start_min, w0),
                    )
            if i > 1:
                gap = c.start_min - cs[i - 2].end_min
                if gap < 0:
                    add(
                        "tabrakan",
                        f"{name} bertabrakan dengan kampanye {i - 1} "
                        f"di {path.sterilizer} dan {path.aseptic_tank}",
                        path.sterilizer,
                    )
                elif gap < path.gap_min:
                    add(
                        "jeda_cip",
                        f"{name} mulai {gap} menit setelah kampanye {i - 1} selesai; "
                        f"CIP {path.sterilizer} dan {path.aseptic_tank} butuh {path.gap_min} menit",
                        path.sterilizer,
                    )
            known = True
            for r in c.runs:
                s = skus.get(r.sku_id)
                if s is None:
                    add("sku", f"{name}: SKU {r.sku_id} tidak ada di daftar target", r.filler)
                    known = False
                    continue
                if r.filler not in path.fillers:
                    add("filler", f"{name}: {r.filler} bukan filler jalur {pid}", r.filler)
                    known = False
                elif r.filler not in s.fillers:
                    add("filler", f"{name}: {r.sku_id} tidak bisa diisi di {r.filler}", r.filler)
                if s.liquid != c.liquid:
                    add(
                        "cairan",
                        f"{name}: {r.sku_id} bukan cairan {c.liquid}; aseptic tank "
                        f"{path.aseptic_tank} hanya boleh satu cairan per kampanye",
                        path.aseptic_tank,
                    )
                if r.minutes < rules.min_run_min:
                    add(
                        "run_min",
                        f"{name}: {r.sku_id} di {r.filler} hanya {r.minutes} menit "
                        f"(minimal {rules.min_run_min})",
                        r.filler,
                    )
            if not known:
                continue
            for f in path.fillers:
                busy = sum(r.minutes for r in c.runs if r.filler == f)
                if not busy:
                    continue
                co = changeover_min(problem, c, f)
                need = rules.prep_min + busy + co
                if need > dur:
                    add(
                        "muat",
                        f"{name}: {f} butuh {need} menit (langkah awal {rules.prep_min} "
                        f"+ isi {busy} + ganti produk {co}), kampanye hanya {dur} menit",
                        f,
                    )

    if problem.supply is not None and campaigns:
        grid = _grid(horizon)
        slack = _supply(problem, grid) - _usage(problem, campaigns, grid)
        bad = np.flatnonzero(slack < -TOLERANCE_L)
        if bad.size:
            g = int(grid[bad[0]])
            out.append(
                Violation("susu", f"Susu kurang ±{_rb(-slack[bad[0]])} L pada menit {g}", None, g)
            )
    return out


def metrics(problem: Problem, campaigns: Sequence[Campaign]) -> Metrics:
    speed = problem.speed_packph
    prod = {s.sku_id: 0.0 for s in problem.skus}
    run_min = co_min = 0
    for c in campaigns:
        for r in c.runs:
            if r.sku_id in prod:
                prod[r.sku_id] += r.minutes * speed[r.filler] / 60
            run_min += r.minutes
        co_min += sum(
            changeover_min(problem, c, f) for f in dict.fromkeys(r.filler for r in c.runs)
        )
    wanted = [s for s in problem.skus if s.target_packs > 0]
    target = sum(s.target_packs for s in wanted)
    target_l = sum(s.target_packs * s.ml / 1000 for s in wanted)
    covered = sum(min(prod[s.sku_id], s.target_packs) for s in wanted)
    covered_l = sum(min(prod[s.sku_id], s.target_packs) * s.ml / 1000 for s in wanted)
    slack = None
    if problem.supply is not None:
        grid = _grid(problem.horizon_min)
        slack = float((_supply(problem, grid) - _usage(problem, campaigns, grid)).min())
    return Metrics(
        cover_packs=covered / target if target else 1.0,
        cover_liters=covered_l / target_l if target_l else 1.0,
        skus_full=sum(prod[s.sku_id] >= 0.995 * s.target_packs for s in wanted),
        skus_total=len(wanted),
        campaigns=len(campaigns),
        changeover_h=co_min / 60,
        filler_run_h=run_min / 60,
        milk_min_slack_l=slack,
        packs={k: round(v) for k, v in prod.items()},
    )


def waste_l(problem: Problem, campaigns: Sequence[Campaign]) -> float:
    """Susu yang harus dibuang karena stok melebihi kapasitas tangki (dihitung tiap 15 menit)."""
    if problem.supply is None or problem.supply.stock_cap_l is None:
        return 0.0
    grid = _grid(problem.horizon_min)
    stock = _supply(problem, grid) - _usage(problem, campaigns, grid)
    wasted = 0.0
    for x in stock:
        wasted += max(0.0, x - wasted - problem.supply.stock_cap_l)
    return wasted
