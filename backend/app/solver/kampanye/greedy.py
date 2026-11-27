"""Jadwal awal cepat (E16): jalur yang paling cepat kosong mengambil cairan dengan sisa kerja
terbesar. Patuh aturan dan susu; jadi titik awal CP-SAT dan cadangan bila CP-SAT gagal."""

import math
from collections.abc import Mapping, Sequence
from dataclasses import replace
from itertools import pairwise

import numpy as np

from app.solver.kampanye.model import (
    Campaign,
    PathSpec,
    Problem,
    Rules,
    Run,
    SkuDemand,
    Supply,
    supply_at,
    switch_min,
)

FRACTIONS = (1.0, 0.75, 0.5, 0.25)


def fresh_lpm(sku: SkuDemand, speed_packph: int) -> int:
    """Liter susu segar per menit, dibulatkan ke atas supaya pemakaian susu tidak kurang hitung."""
    return math.ceil(speed_packph * sku.ml * sku.milk_fraction / 60_000 - 1e-9)


def draw_lpm(path: PathSpec) -> int:
    return max(1, math.ceil(path.draw_lph / 60))


def remaining(problem: Problem) -> dict[str, float]:
    """Sisa target per SKU setelah produksi kampanye terkunci."""
    rem = {s.sku_id: float(max(0, s.target_packs)) for s in problem.skus}
    for c in problem.fixed:
        for r in c.runs:
            if r.sku_id in rem:
                rem[r.sku_id] -= r.minutes * problem.speed_packph[r.filler] / 60
    return rem


def checkpoints(supply: Supply | None, horizon: int, rules: Rules) -> list[tuple[int, float]]:
    """(menit, susu siap tepat sebelum truk di menit itu) + akhir horizon.

    Pemakaian dicek tepat sebelum tiap kedatangan: karena pemakaian tidak pernah turun dan stok
    hanya naik saat truk datang, lolos di titik ini = susu tidak pernah negatif di jam mana pun.
    """
    if supply is None:
        return []
    events = sorted({t for t in supply.times_min if 0 < t <= horizon})
    if len(events) > 2 * horizon // rules.checkpoint_min:
        # Truk sangat padat: satu titik per kelompok, memakai stok sebelum truk pertama (aman).
        clusters: list[list[int]] = []
        for e in events:
            if clusters and e - clusters[-1][0] < rules.checkpoint_min:
                clusters[-1][1] = e
            else:
                clusters.append([e, e])
        cps = [(last, supply_at(supply, first - 1)) for first, last in clusters]
    else:
        cps = [(e, supply_at(supply, e - 1)) for e in events]
    cps.append((horizon, supply_at(supply, horizon)))
    return cps


def campaign_fresh_l(
    campaign: Campaign, skus: Mapping[str, SkuDemand], speed: Mapping[str, int]
) -> int:
    return sum(r.minutes * fresh_lpm(skus[r.sku_id], speed[r.filler]) for r in campaign.runs)


def fixed_usage(problem: Problem, times: np.ndarray) -> np.ndarray:
    """Susu dipakai kampanye terkunci sejak menit 0 (tarikan sebelum menit 0 tidak dihitung).

    Diambil yang terbesar antara tarikan secepat sterilizer dan tarikan merata, supaya aman.
    """
    skus = {s.sku_id: s for s in problem.skus}
    paths = {p.path_id: p for p in problem.paths}
    out = np.zeros(len(times))
    for c in problem.fixed:
        if c.path_id not in paths or any(r.sku_id not in skus for r in c.runs):
            continue
        f = campaign_fresh_l(c, skus, problem.speed_packph)
        rate, s, span = draw_lpm(paths[c.path_id]), c.start_min, max(c.end_min - c.start_min, 1)
        front = np.minimum(f, rate * np.clip(times - s, 0, None)) - min(f, rate * max(0, -s))
        lin = f * (np.clip((times - s) / span, 0, 1) - min(1.0, max(0.0, -s / span)))
        out += np.maximum(front, lin)
    return out


def ordered_runs(
    path: PathSpec, minutes: Mapping[tuple[str, str], int], skus: Mapping[str, SkuDemand]
) -> tuple[Run, ...]:
    """Run per filler, dikelompokkan ukuran lalu market supaya ganti produk paling sedikit."""
    out: list[Run] = []
    for f in path.fillers:
        mine = sorted(
            (s for (s, ff), v in minutes.items() if ff == f and v > 0),
            key=lambda s: (skus[s].size, skus[s].market, s),
        )
        out += [Run(s, f, minutes[s, f]) for s in mine]
    return tuple(out)


def campaign_end(
    path: PathSpec, start: int, runs: Sequence[Run], skus: Mapping[str, SkuDemand], problem: Problem
) -> int:
    """Selesai saat filler terakhir selesai, tapi tidak sebelum sterilizer selesai memproses."""
    work = 0
    for f in path.fillers:
        mine = [r for r in runs if r.filler == f]
        if not mine:
            continue
        co = sum(
            switch_min(skus[a.sku_id], skus[b.sku_id], problem.rules) for a, b in pairwise(mine)
        )
        work = max(work, problem.rules.prep_min + sum(r.minutes for r in mine) + co)
    fresh = sum(r.minutes * fresh_lpm(skus[r.sku_id], problem.speed_packph[r.filler]) for r in runs)
    return start + max(work, math.ceil(fresh / draw_lpm(path)))


class Milk:
    """Pemakaian susu di titik cek; dipakai jadwal awal dan perapatan hasil CP-SAT."""

    def __init__(self, problem: Problem) -> None:
        cps = checkpoints(problem.supply, problem.horizon_min, problem.rules)
        self.times = np.array([t for t, _ in cps], dtype=float)
        limit = np.array([lim for _, lim in cps])
        self.avail = np.maximum(0.0, limit - fixed_usage(problem, self.times))
        self.used = np.zeros(len(self.times))

    def draw(self, start: int, fresh: int, rate: int) -> np.ndarray:
        drawn: np.ndarray = np.minimum(fresh, rate * np.clip(self.times - start, 0, None))
        return drawn

    def ok(self, start: int, fresh: int, rate: int) -> bool:
        return bool(np.all(self.used + self.draw(start, fresh, rate) <= self.avail + 1e-6))

    def add(self, start: int, fresh: int, rate: int, sign: int = 1) -> None:
        self.used += sign * self.draw(start, fresh, rate)


def earliest_start(
    problem: Problem, path: PathSpec, lo: int, hi: int, dur: int, fresh: int, milk: Milk
) -> int | None:
    """Jam mulai paling awal di [lo, hi] yang tidak kena jendela berhenti, kampanye terkunci, atau
    kekurangan susu. Makin lambat mulai makin aman susunya, jadi tiap jendela dicari biner."""
    rate = draw_lpm(path)
    banned = [(w0 - dur, w1) for w0, w1 in problem.blocked.get(path.path_id, ())]
    banned += [
        (c.start_min - dur - path.gap_min, c.end_min + path.gap_min)
        for c in problem.fixed
        if c.path_id == path.path_id
    ]

    def first_ok(a: int, b: int) -> int | None:
        if a > b or not milk.ok(b, fresh, rate):
            return None
        while a < b:
            mid = (a + b) // 2
            if milk.ok(mid, fresh, rate):
                b = mid
            else:
                a = mid + 1
        return a

    cur = lo
    for a, b in sorted(banned):
        if cur > hi:
            return None
        if b <= cur:
            continue
        if a >= cur:
            found = first_ok(cur, min(a, hi))
            if found is not None:
                return found
        cur = max(cur, b)
    return first_ok(cur, hi)


def greedy(problem: Problem) -> list[Campaign]:
    """Semua kampanye (terkunci + baru) untuk jalur di `problem`, urut jalur lalu jam mulai."""
    rules, horizon, speed = problem.rules, problem.horizon_min, problem.speed_packph
    skus = {s.sku_id: s for s in problem.skus}
    rem = remaining(problem)
    milk = Milk(problem)
    ready = {p.path_id: 0 for p in problem.paths}
    done: set[str] = set()
    out = [c for c in problem.fixed if c.path_id in ready]

    def fillers_for(p: PathSpec, q: str) -> list[str]:
        return [
            f for f in p.fillers if any(f in s.fillers and s.liquid == q for s in skus.values())
        ]

    def work(p: PathSpec, q: str) -> float:
        fl = fillers_for(p, q)
        return sum(
            rem[s.sku_id] * 60 / max(speed[f] for f in fl if f in s.fillers)
            for s in skus.values()
            if s.liquid == q and rem[s.sku_id] > 1e-6 and set(s.fillers) & set(fl)
        )

    def fill(
        p: PathSpec, q: str, budget: int
    ) -> tuple[dict[tuple[str, str], int], dict[str, float]]:
        fl = fillers_for(p, q)
        left = dict.fromkeys(fl, budget)
        last: dict[str, SkuDemand | None] = dict.fromkeys(fl)
        r = dict(rem)
        runs: dict[tuple[str, str], int] = {}
        cand = sorted(
            (
                s
                for s in skus.values()
                if s.liquid == q and r[s.sku_id] > 1e-6 and set(s.fillers) & set(fl)
            ),
            key=lambda s: (len(set(s.fillers) & set(fl)), s.size, s.market, s.sku_id),
        )
        for s in cand:
            while r[s.sku_id] > 1e-6:
                opts = [
                    f
                    for f in fl
                    if f in s.fillers
                    and left[f] - switch_min(last[f], s, rules) >= rules.min_run_min
                ]
                if not opts:
                    break
                f = max(opts, key=lambda f: left[f])
                c = switch_min(last[f], s, rules)
                mins = min(math.ceil(r[s.sku_id] * 60 / speed[f]), left[f] - c)
                if mins < rules.min_run_min:
                    break
                runs[s.sku_id, f] = runs.get((s.sku_id, f), 0) + mins
                left[f] -= mins + c
                last[f] = s
                r[s.sku_id] -= mins * speed[f] / 60
        return runs, r

    while True:
        cands = [
            p
            for p in problem.paths
            if p.path_id not in done
            and ready[p.path_id] + rules.prep_min + rules.min_run_min <= horizon
            and any(work(p, q) > 0 for q in {s.liquid for s in skus.values()})
        ]
        if not cands:
            break
        p = min(cands, key=lambda p: ready[p.path_id])
        qs = [
            q
            for q in sorted({s.liquid for s in skus.values()})
            if fillers_for(p, q) and work(p, q) > 0
        ]
        q = max(qs, key=lambda q: (work(p, q), q.endswith("FC")))
        placed = False
        for frac in FRACTIONS:
            runs, r_after = fill(p, q, int((p.hold_min - rules.prep_min) * frac))
            if not runs:
                continue
            ordered = ordered_runs(p, runs, skus)
            dur = campaign_end(p, 0, ordered, skus, problem)
            if dur > p.hold_min:
                continue
            fresh = sum(v * fresh_lpm(skus[s], speed[f]) for (s, f), v in runs.items())
            start = earliest_start(problem, p, ready[p.path_id], horizon - dur, dur, fresh, milk)
            if start is None:
                continue
            milk.add(start, fresh, draw_lpm(p))
            out.append(Campaign(p.path_id, q, start, start + dur, ordered))
            rem = r_after
            ready[p.path_id] = start + dur + p.gap_min
            placed = True
            break
        if not placed:
            done.add(p.path_id)
    order = {p.path_id: i for i, p in enumerate(problem.paths)}
    return sorted(out, key=lambda c: (order.get(c.path_id, len(order)), c.start_min))


def compact(problem: Problem, campaigns: Sequence[Campaign]) -> list[Campaign]:
    """Geser kampanye baru sedini mungkin tanpa mengubah urutan dan isinya; tiap geseran dicek
    terhadap CIP, jendela berhenti, kampanye terkunci, dan susu, jadi jadwal tetap layak."""
    skus = {s.sku_id: s for s in problem.skus}
    fixed = set(problem.fixed)
    moving = [c for c in campaigns if c not in fixed]
    milk = Milk(problem)
    paths = {p.path_id: p for p in problem.paths}
    for c in moving:
        milk.add(
            c.start_min, campaign_fresh_l(c, skus, problem.speed_packph), draw_lpm(paths[c.path_id])
        )
    out: list[Campaign] = []
    for p in problem.paths:
        prev_end: int | None = None
        for c in sorted((c for c in moving if c.path_id == p.path_id), key=lambda c: c.start_min):
            dur, fresh = c.end_min - c.start_min, campaign_fresh_l(c, skus, problem.speed_packph)
            milk.add(c.start_min, fresh, draw_lpm(p), -1)
            lo = 0 if prev_end is None else prev_end + p.gap_min
            start = earliest_start(problem, p, lo, c.start_min, dur, fresh, milk)
            start = c.start_min if start is None else start
            milk.add(start, fresh, draw_lpm(p))
            out.append(replace(c, start_min=start, end_min=start + dur))
            prev_end = start + dur
    return out
