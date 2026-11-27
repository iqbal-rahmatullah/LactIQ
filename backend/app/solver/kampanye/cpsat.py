"""Penjadwal kampanye CP-SAT (E16), per kelompok jalur yang berbagi SKU: jadwal awal (greedy) →
hint lengkap → tahap 1 volume tertutup maksimal → tahap 2 kampanye lalu ganti produk sesedikit
mungkin dengan hasil tahap 1 dikunci. Kalau CP-SAT tidak menemukan solusi, jadwal awal dipakai."""

import math
import time
from dataclasses import dataclass, replace

import numpy as np
from ortools.sat.python import cp_model
from ortools.sat.python.cp_model_helper import CpSolverStatus

from app.solver.kampanye import checker
from app.solver.kampanye.greedy import (
    campaign_end,
    checkpoints,
    compact,
    draw_lpm,
    fixed_usage,
    fresh_lpm,
    greedy,
    ordered_runs,
    remaining,
)
from app.solver.kampanye.model import (
    Campaign,
    PathSpec,
    Problem,
    SkuDemand,
    Solution,
    Supply,
    supply_at,
)

# Tahap 1 menimbang 100 × pack/jam × ml/1000 per menit jalan = 6.000 per liter produk.
PER_LITER = 6_000
# 1 L susu terbuang dinilai 2× 1 L produk (E17): pindah jalur lebih baik daripada membuang susu.
WASTE_WEIGHT = 2 * PER_LITER
OK = (cp_model.OPTIMAL, cp_model.FEASIBLE)
# Sisa waktu untuk membangun model, jadwal awal, dan pemeriksa.
WORK_SHARE = 0.8
Sum = cp_model.LinearExpr.sum


@dataclass
class _Group:
    campaigns: list[Campaign]
    optimal: bool
    bound: float


def _rb(x: float) -> str:
    return f"{x:,.0f}".replace(",", ".")


def _pct(x: float) -> str:
    return f"{x * 100:.1f}%".replace(".", ",")


def _need_l(skus: list[SkuDemand], packs: dict[str, float] | None = None) -> float:
    return sum(
        (packs[s.sku_id] if packs is not None else s.target_packs) * s.ml / 1000 * s.milk_fraction
        for s in skus
        if s.target_packs > 0
    )


def _scaled(supply: Supply | None, share: float) -> Supply | None:
    if supply is None:
        return None
    cap = supply.stock_cap_l
    return replace(
        supply,
        cumulative_l=tuple(x * share for x in supply.cumulative_l),
        base_l=supply.base_l * share,
        stock_cap_l=None if cap is None else cap * share,
    )


def _covers(windows: tuple[tuple[int, int], ...], horizon: int) -> bool:
    reach = 0
    for w0, w1 in sorted(windows):
        if w0 > reach:
            return False
        reach = max(reach, w1)
    return reach >= horizon


def _components(problem: Problem, path_of: dict[str, str]) -> tuple[tuple[str, ...], ...]:
    """Jalur yang berbagi SKU harus dijadwalkan bersama; yang tidak, bisa dipecah (lebih cepat)."""
    parent = {p.path_id: p.path_id for p in problem.paths}

    def root(x: str) -> str:
        while parent[x] != x:
            x = parent[x]
        return x

    used: set[str] = set()
    for s in problem.skus:
        ps = sorted({path_of[f] for f in s.fillers if f in path_of})
        if s.target_packs <= 0 or not ps:
            continue
        used.update(ps)
        for other in ps[1:]:
            parent[root(other)] = root(ps[0])
    groups: dict[str, list[str]] = {}
    for p in problem.paths:
        if p.path_id in used:
            groups.setdefault(root(p.path_id), []).append(p.path_id)
    return tuple(tuple(g) for g in groups.values())


def _solve_group(sub: Problem, hint: list[Campaign], deadline: float, work: float) -> _Group | None:
    """`work` = jatah waktu deterministik CP-SAT (detik), `deadline` = batas jam dinding."""
    rules, horizon, speed = sub.rules, sub.horizon_min, sub.speed_packph
    skus = {s.sku_id: s for s in sub.skus}
    rem = remaining(sub)
    todo = sorted(s for s in skus if rem[s] > 1e-6)
    if not todo or deadline - time.monotonic() < 0.2:
        return None
    m = cp_model.CpModel()
    every: list[cp_model.IntVar] = []

    def bv() -> cp_model.IntVar:
        every.append(m.new_bool_var(""))
        return every[-1]

    def iv(lo: int, hi: int) -> cp_model.IntVar:
        every.append(m.new_int_var(lo, hi, ""))
        return every[-1]

    fixed = set(sub.fixed)
    mine = {
        p.path_id: sorted(
            (c for c in hint if c not in fixed and c.path_id == p.path_id),
            key=lambda c: c.start_min,
        )
        for p in sub.paths
    }
    act: dict[tuple[str, int], cp_model.IntVar] = {}
    st: dict[tuple[str, int], cp_model.IntVar] = {}
    en: dict[tuple[str, int], cp_model.IntVar] = {}
    liq: dict[tuple[str, int, str], cp_model.IntVar] = {}
    t: dict[tuple[str, str, int], cp_model.IntVar] = {}
    u: dict[tuple[str, str, int], cp_model.IntVar] = {}
    w: dict[tuple[str, int], cp_model.IntVar] = {}
    size_on: dict[tuple[str, str, int], cp_model.IntVar] = {}
    co: dict[tuple[str, int], cp_model.LinearExpr] = {}
    fresh: dict[tuple[str, int], cp_model.LinearExpr] = {}
    fmax: dict[tuple[str, int], int] = {}
    liqs_of: dict[str, list[str]] = {}
    slots: list[tuple[PathSpec, int]] = []
    for p in sub.paths:
        liqs = liqs_of[p.path_id] = sorted(
            {skus[s].liquid for s in todo if set(skus[s].fillers) & set(p.fillers)}
        )
        if not liqs:
            continue
        most = horizon // (rules.prep_min + rules.min_run_min + p.gap_min) + 1
        for k in range(min(max(len(mine[p.path_id]) + 3, 8), most)):
            key = (p.path_id, k)
            slots.append((p, k))
            a = act[key] = bv()
            st[key], en[key] = iv(0, horizon), iv(0, horizon)
            for q in liqs:
                liq[p.path_id, k, q] = bv()
            m.add(sum(liq[p.path_id, k, q] for q in liqs) == a)
            m.add(en[key] >= st[key])
            m.add(en[key] - st[key] <= p.hold_min)
            m.add(st[key] == horizon).only_enforce_if(~a)
            m.add(en[key] == horizon).only_enforce_if(~a)
            if k:
                m.add(a <= act[p.path_id, k - 1])
                m.add(st[key] >= en[p.path_id, k - 1] + p.gap_min).only_enforce_if(a)
            for w0, w1 in sub.blocked.get(p.path_id, ()):
                b = bv()
                m.add(en[key] <= w0).only_enforce_if([a, b])
                m.add(st[key] >= w1).only_enforce_if([a, ~b])
            for c in sub.fixed:
                if c.path_id == p.path_id:
                    b = bv()
                    m.add(en[key] + p.gap_min <= c.start_min).only_enforce_if([a, b])
                    m.add(st[key] >= c.end_min + p.gap_min).only_enforce_if([a, ~b])
            on: list[cp_model.IntVar] = []
            fresh_vars: list[cp_model.IntVar] = []
            fresh_coefs: list[int] = []
            fmax[key] = 0
            for f in p.fillers:
                ss = [s for s in todo if f in skus[s].fillers]
                if not ss:
                    continue
                wf = w[f, k] = bv()
                on.append(wf)
                m.add(wf <= a)
                sizes: dict[str, list[str]] = {}
                for s in ss:
                    tv = t[s, f, k] = iv(0, p.hold_min)
                    uv = u[s, f, k] = bv()
                    m.add(tv <= p.hold_min * uv)
                    m.add(tv >= rules.min_run_min * uv)
                    m.add(uv <= liq[p.path_id, k, skus[s].liquid])
                    sizes.setdefault(skus[s].size, []).append(s)
                    fresh_vars.append(tv)
                    fresh_coefs.append(fresh_lpm(skus[s], speed[f]))
                for z, members in sizes.items():
                    v = size_on[z, f, k] = bv()
                    for s in members:
                        m.add(v >= u[s, f, k])
                    m.add(v <= sum(u[s, f, k] for s in members))
                    m.add(wf >= v)
                m.add(wf <= sum(u[s, f, k] for s in ss))
                # Sah, mempertajam relaksasi: filler hanya jalan saat cairan kampanye cocok.
                for q in liqs:
                    of_q = [t[s, f, k] for s in ss if skus[s].liquid == q]
                    if of_q:
                        m.add(Sum(of_q) <= (p.hold_min - rules.prep_min) * liq[p.path_id, k, q])
                # Run dikelompokkan per ukuran lalu market:
                # ganti ukuran × (jumlah ukuran − 1) + paper × sisanya.
                co[f, k] = (
                    (rules.size_min - rules.paper_min) * Sum([size_on[z, f, k] for z in sizes])
                    + rules.paper_min * Sum([u[s, f, k] for s in ss])
                    - rules.size_min * wf
                )
                m.add(
                    rules.prep_min * wf + Sum([t[s, f, k] for s in ss]) + co[f, k]
                    <= en[key] - st[key]
                )
                fmax[key] += p.hold_min * max(fresh_lpm(skus[s], speed[f]) for s in ss)
            m.add(a <= sum(on))
            fresh[key] = cp_model.LinearExpr.weighted_sum(fresh_vars, fresh_coefs)
            m.add(draw_lpm(p) * (en[key] - st[key]) >= fresh[key])
        # Pertidaksamaan sah yang mempertajam batas atas: total kampanye + CIP ≤ horizon.
        keys = [(p.path_id, k) for q, k in slots if q is p]
        m.add(
            Sum([en[key] - st[key] for key in keys]) + p.gap_min * Sum([act[key] for key in keys])
            <= horizon + p.gap_min
        )

    for s in todo:
        made = [t[key] * speed[key[1]] for key in t if key[0] == s]
        if made:
            m.add(
                sum(made)
                <= math.ceil(60 * rem[s]) + max(speed[f] for f in skus[s].fillers if f in speed)
            )

    cps = checkpoints(sub.supply, horizon, rules)
    if cps:
        times = np.array([c for c, _ in cps], dtype=float)
        room = np.maximum(0.0, np.array([lim for _, lim in cps]) - fixed_usage(sub, times))
        started: dict[tuple[str, int, int], cp_model.IntVar] = {}
        for j, (tau, _) in enumerate(cps):
            terms = []
            for p, k in slots:
                key = (p.path_id, k)
                b = started[p.path_id, k, j] = bv()
                m.add(st[key] <= tau).only_enforce_if(b)
                m.add(st[key] >= tau + 1).only_enforce_if(~b)
                if k:
                    m.add_implication(b, started[p.path_id, k - 1, j])
                if j:
                    m.add_implication(started[p.path_id, k, j - 1], b)
                pick, g = bv(), iv(0, fmax[key])
                # Terpakai s.d. tau ≥ min(volume, laju sterilizer × lama jalan): batas atas tarikan.
                m.add(g >= fresh[key]).only_enforce_if([b, pick])
                m.add(g >= draw_lpm(p) * (tau - st[key])).only_enforce_if([b, ~pick])
                terms.append(g)
            m.add(sum(terms) <= math.floor(room[j]))

    waste: cp_model.IntVar | None = None
    if cps and sub.supply is not None and sub.supply.stock_cap_l is not None:
        cap = sub.supply.stock_cap_l
        low_fixed = np.zeros(len(cps))
        for c in sub.fixed:
            if c.path_id in {p.path_id for p in sub.paths} and all(
                r.sku_id in skus for r in c.runs
            ):
                span = max(c.end_min - c.start_min, 1)
                vol = sum(r.minutes * fresh_lpm(skus[r.sku_id], speed[r.filler]) for r in c.runs)
                low_fixed += vol * (
                    np.clip((times - c.start_min) / span, 0, 1)
                    - min(1.0, max(0.0, -c.start_min / span))
                )
        for j, (tau, _) in enumerate(cps):
            wj = iv(0, 10**9)
            if waste is not None:
                m.add(wj >= waste)
            waste = wj
            excess = supply_at(sub.supply, tau) - cap - low_fixed[j]
            if excess <= 0:
                continue
            terms = []
            for p, k in slots:
                key = (p.path_id, k)
                ended, y, h = bv(), bv(), iv(0, fmax[key])
                m.add(en[key] <= tau).only_enforce_if(ended)
                m.add(en[key] >= tau + 1).only_enforce_if(~ended)
                # Batas bawah terpakai: sisa volume masih harus sempat ditarik sebelum selesai.
                m.add(h <= fresh[key])
                m.add(h <= fresh[key] - draw_lpm(p) * (en[key] - tau)).only_enforce_if([~ended, y])
                m.add(h == 0).only_enforce_if([~ended, ~y])
                terms.append(h)
            m.add(sum(terms) + wj >= math.ceil(excess))

    weight = {
        (s, f): (100 * speed[f] * skus[s].ml) // 1000 + round(1e6 * speed[f] / (60 * rem[s]))
        for (s, f, _) in t
    }
    cover = sum(t[s, f, k] * weight[s, f] for (s, f, k) in t)
    stage1 = cover - WASTE_WEIGHT * waste if waste is not None else cover
    m.maximize(stage1)

    for p, k in slots:
        key = (p.path_id, k)
        hinted = mine[p.path_id][k] if k < len(mine[p.path_id]) else None
        runs = {(r.sku_id, r.filler): r.minutes for r in hinted.runs} if hinted else {}
        m.add_hint(act[key], hinted is not None)
        m.add_hint(st[key], hinted.start_min if hinted else horizon)
        m.add_hint(en[key], hinted.end_min if hinted else horizon)
        for q in liqs_of[p.path_id]:
            m.add_hint(liq[p.path_id, k, q], hinted is not None and hinted.liquid == q)
        for f in p.fillers:
            if (f, k) in w:
                m.add_hint(w[f, k], any(ff == f for _, ff in runs))
        for (s, f, kk), tv in t.items():
            if kk == k and f in p.fillers:
                m.add_hint(tv, runs.get((s, f), 0))
                m.add_hint(u[s, f, kk], runs.get((s, f), 0) > 0)
        for (z, f, kk), v in size_on.items():
            if kk == k and f in p.fillers:
                m.add_hint(v, any(ff == f and skus[s].size == z for s, ff in runs))

    def run(share: float, fix: bool = False) -> tuple[cp_model.CpSolver, CpSolverStatus]:
        solver = cp_model.CpSolver()
        # Waktu deterministik membuat hasil sama tiap dijalankan; jam dinding hanya pengaman.
        solver.parameters.max_deterministic_time = max(0.05, share * work)
        solver.parameters.max_time_in_seconds = max(0.05, deadline - time.monotonic())
        solver.parameters.num_workers = sub.workers
        solver.parameters.random_seed = sub.seed
        solver.parameters.fix_variables_to_their_hinted_value = fix
        return solver, solver.solve(m)

    def rehint(solver: cp_model.CpSolver) -> None:
        m.clear_hints()  # type: ignore[no-untyped-call]
        for v in every:
            m.add_hint(v, solver.value(v))

    # Greedy hanya mengisi variabel utama; langkah ini melengkapi variabel bantu.
    filled, filled_status = run(0.1, fix=True)
    if filled_status in OK:
        rehint(filled)
    s1, status1 = run(0.6)
    if status1 not in OK:
        return None
    best, bound = round(s1.objective_value), float(s1.best_objective_bound)
    rehint(s1)
    m.add(stage1 >= best)
    # Bobot kampanye > total ganti produk yang mungkin: kampanye (= CIP) dulu, baru ganti produk.
    w_camp = sum(len(p.fillers) * p.hold_min for p, _ in slots) + 1
    m.minimize(w_camp * Sum(list(act.values())) + Sum(list(co.values())))
    s2, status2 = run(0.3)
    sol = s2 if status2 in OK else s1

    out: list[Campaign] = []
    for p, k in slots:
        key = (p.path_id, k)
        if not sol.value(act[key]):
            continue
        q = next(q for q in liqs_of[p.path_id] if sol.value(liq[p.path_id, k, q]))
        minutes = {
            (s, f): int(sol.value(tv))
            for (s, f, kk), tv in t.items()
            if kk == k and f in p.fillers and sol.value(tv) > 0
        }
        runs_ = ordered_runs(p, minutes, skus)
        start = int(sol.value(st[key]))
        out.append(Campaign(p.path_id, q, start, campaign_end(p, start, runs_, skus, sub), runs_))
    optimal = status1 == cp_model.OPTIMAL and status2 == cp_model.OPTIMAL
    return _Group(compact(sub, [*out, *sub.fixed]), optimal, bound)


def solve(problem: Problem) -> Solution:
    t0 = time.monotonic()
    deadline = t0 + problem.max_seconds
    horizon = problem.horizon_min
    path_of = {f: p.path_id for p in problem.paths for f in p.fillers}
    wanted = [s for s in problem.skus if s.target_packs > 0]
    notes: list[str] = []
    stopped = {pid for pid, ws in problem.blocked.items() if _covers(ws, horizon)}
    for s in wanted:
        ps = {path_of[f] for f in s.fillers if f in path_of}
        if not ps:
            notes.append(
                f"{s.sku_id} tidak bisa dibuat: tidak ada filler yang cocok di jalur mana pun."
            )
        elif ps <= stopped:
            notes.append(
                f"{s.sku_id} tidak bisa dibuat: semua jalurnya ({', '.join(sorted(ps))}) "
                "berhenti sepanjang jadwal."
            )

    total_need = _need_l(wanted)
    taken: set[str] = set()
    subs: list[Problem] = []
    for g in problem.groups or _components(problem, path_of):
        mine = set(g)
        gskus = []
        for s in problem.skus:
            fl = tuple(f for f in s.fillers if path_of.get(f) in mine)
            if fl and s.sku_id not in taken:
                taken.add(s.sku_id)
                gskus.append(replace(s, fillers=fl))
        share = _need_l(gskus) / total_need if total_need else 0.0
        subs.append(
            replace(
                problem,
                paths=tuple(p for p in problem.paths if p.path_id in mine),
                skus=tuple(gskus),
                supply=_scaled(problem.supply, share),
                groups=(),
                fixed=tuple(c for c in problem.fixed if c.path_id in mine),
                blocked={k: v for k, v in problem.blocked.items() if k in mine},
            )
        )

    weights = [sum(len(s.fillers) for s in sub.skus if s.target_packs > 0) for sub in subs]
    fixed = set(problem.fixed)
    new: list[Campaign] = []
    first: list[Campaign] = []
    statuses: list[str] = []
    bound = 0.0
    for i, sub in enumerate(subs):
        start = greedy(sub)
        first += [c for c in start if c not in fixed]
        now = time.monotonic()
        rest = sum(weights[i:])
        res = (
            _solve_group(
                sub,
                start,
                now + max(0.0, deadline - now) * weights[i] / rest,
                WORK_SHARE * problem.max_seconds * weights[i] / sum(weights),
            )
            if weights[i]
            else None
        )
        if res is not None and not checker.check(sub, [*res.campaigns, *sub.fixed]):
            new += res.campaigns
            statuses.append("OPTIMAL" if res.optimal else "FEASIBLE")
            bound += res.bound
            continue
        new += [c for c in start if c not in fixed]
        if weights[i]:
            statuses.append("GREEDY")
            notes.append(
                f"Jalur {', '.join(p.path_id for p in sub.paths)} memakai jadwal awal: "
                "CP-SAT tidak selesai dalam batas waktu."
            )

    order = {p.path_id: i for i, p in enumerate(problem.paths)}
    campaigns = tuple(
        sorted(
            [*problem.fixed, *new], key=lambda c: (order.get(c.path_id, len(order)), c.start_min)
        )
    )
    metrics = checker.metrics(problem, campaigns)
    waste = checker.waste_l(problem, campaigns)

    if problem.supply is not None and wanted:
        rem = remaining(problem)
        need = _need_l(wanted, {s.sku_id: max(0.0, rem[s.sku_id]) for s in wanted})
        avail = supply_at(problem.supply, horizon) - float(
            fixed_usage(problem, np.array([float(horizon)]))[0]
        )
        if need > avail + 1:
            notes.append(
                f"Susu kurang: sisa target butuh ±{_rb(need)} L susu segar, "
                f"tersedia ±{_rb(avail)} L sampai akhir jadwal."
            )
    short = sorted(
        (
            (s.target_packs - metrics.packs[s.sku_id], s.sku_id)
            for s in wanted
            if metrics.packs[s.sku_id] < 0.995 * s.target_packs
        ),
        reverse=True,
    )
    if short:
        top = ", ".join(sku for _, sku in short[:3])
        notes.append(
            f"{len(short)} dari {len(wanted)} SKU belum tertutup penuh "
            f"(kurang ±{_rb(sum(x for x, _ in short))} pack), terbanyak: {top}."
        )
    bound_cover = None
    capped = problem.supply is not None and problem.supply.stock_cap_l is not None
    target_l = sum(s.target_packs * s.ml / 1000 for s in wanted)
    if statuses and "GREEDY" not in statuses and not capped and target_l:
        # Tahap 1 = 6.000 per liter + pemecah seri ≥ 0, jadi batas atasnya membatasi liter tertutup.
        locked = checker.metrics(problem, problem.fixed).cover_liters * target_l
        bound_cover = min(1.0, (locked + bound / PER_LITER) / target_l)
    if "FEASIBLE" in statuses:
        notes.append(
            "Waktu hitung habis sebelum terbukti optimal; "
            + (
                f"cakupan liter paling tinggi ±{_pct(bound_cover)}."
                if bound_cover is not None and bound_cover < 0.9995
                else "belum terbukti apakah cakupan masih bisa naik."
            )
        )
    if waste > 1:
        notes.append(f"±{_rb(waste)} L susu harus dibuang karena tangki penuh.")
    issues = checker.check(problem, campaigns)
    if issues:
        notes.append(f"Pemeriksa menemukan {len(issues)} pelanggaran, mis. {issues[0].message}.")

    if not campaigns:
        status = "KOSONG"
    elif "GREEDY" in statuses:
        status = "GREEDY"
    elif "FEASIBLE" in statuses:
        status = "FEASIBLE"
    else:
        status = "OPTIMAL"
    return Solution(
        campaigns=campaigns,
        status=status,
        metrics=metrics,
        cover_greedy=checker.metrics(problem, [*problem.fixed, *first]).cover_packs,
        bound_cover=bound_cover,
        campaigns_greedy=len(problem.fixed) + len(first),
        waste_l=waste,
        seconds=time.monotonic() - t0,
        notes=tuple(notes),
    )
