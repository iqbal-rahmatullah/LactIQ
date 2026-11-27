"""Urutan pencarian satu horizon: jadwal awal (greedy) → cek sah → tahap 1 → tahap 2.

Setiap langkah punya cadangan: kalau CP-SAT tidak menemukan yang lebih baik dalam batas waktu,
hasil langkah sebelumnya yang dipakai. Jadi hasil tidak pernah lebih buruk dari jadwal awal.
"""

import time
from collections import defaultdict
from dataclasses import dataclass
from typing import Any

from ortools.sat.python import cp_model

from app.solver.data import Placed, Problem, Solution
from app.solver.greedy import GreedyResult, greedy
from app.solver.model import Vars, assemble, build, extract, fix_to


@dataclass
class _Run:
    status: str
    objective: float
    bound: float
    seconds: float
    values: list[int]
    items: list[Placed]
    campaigns: list[Any]
    packs_w: int


def _solve(pb: Problem, v: Vars, seconds: float, hint: list[int] | None) -> _Run | None:
    if hint is not None:
        v.model.clear_hints()
        for i, val in enumerate(hint):
            v.model.proto.solution_hint.vars.append(i)
            v.model.proto.solution_hint.values.append(val)
    sv = cp_model.CpSolver()
    sv.parameters.max_time_in_seconds = seconds
    sv.parameters.num_workers = pb.params.workers
    # Presolve/probing bisa menghabiskan hampir seluruh batas waktu pada model ini.
    sv.parameters.cp_model_probing_level = 0
    sv.parameters.max_presolve_iterations = 1
    st = sv.solve(v.model)
    if st not in (cp_model.OPTIMAL, cp_model.FEASIBLE):
        return None
    items, campaigns = extract(pb, v, sv)
    return _Run(
        status=sv.status_name(st),
        objective=float(sv.objective_value),
        bound=float(sv.best_objective_bound),
        seconds=round(float(sv.wall_time), 2),
        values=list(sv.response_proto.solution),
        items=items,
        campaigns=campaigns,
        packs_w=int(sv.value(v.packs_w)),
    )


def from_greedy(pb: Problem, g: GreedyResult) -> Solution:
    members: dict[tuple[str, str, int], list[Placed]] = defaultdict(list)
    for key, pl in g.placed.items():
        members[(pl.chunk.line, pl.chunk.liquid, g.slot[key])].append(pl)
    # slot < jumlah kampanye beku grup itu = perpanjangan kampanye beku (urut jam mulai)
    fixed: dict[tuple[str, str], list[int]] = defaultdict(list)
    for fc in sorted(pb.fixed_campaigns, key=lambda c: c.start):
        fixed[(fc.line, fc.liquid)].append(fc.id)
    fixed_id_of: dict[tuple[str, str, int], int] = {}
    for line, liquid, idx in members:
        ids = fixed.get((line, liquid), [])
        if idx < len(ids):
            fixed_id_of[(line, liquid, idx)] = ids[idx]
    items, campaigns = assemble(pb, members, fixed_id_of)
    return Solution(items, campaigns)


def solve_greedy(pb: Problem) -> Solution:
    """Jadwal awal saja, tanpa CP-SAT: pembanding dan pengaman tingkat minggu."""
    t_start = time.monotonic()
    sol = from_greedy(pb, greedy(pb))
    sol.stats = {
        "potongan": len(pb.chunks),
        "metode": "jadwal awal",
        "detik": round(time.monotonic() - t_start, 1),
    }
    return sol


def solve(pb: Problem) -> Solution:
    p = pb.params
    t_start = time.monotonic()
    g = greedy(pb)
    greedy_packs = sum(pl.chunk.packs for pl in g.placed.values())
    stats: dict[str, object] = {
        "potongan": len(pb.chunks),
        "greedy_pack": greedy_packs,
        "greedy_sah": False,
        "tahap1": None,
        "tahap2": None,
    }
    if not pb.chunks:
        sol = from_greedy(pb, g)
        sol.stats = stats | {"metode": "kosong", "detik": 0.0}
        return sol

    best: _Run | None = None
    check = build(pb, 1)
    fix_to(check, pb, g.placed, g.slot)
    fixed_run = _solve(pb, check, p.fix_seconds, None)
    if fixed_run is not None:
        stats["greedy_sah"] = True
        best = fixed_run

    s1 = _solve(pb, build(pb, 1), p.stage_seconds, best.values if best else None)
    if s1 is not None:
        stats["tahap1"] = {
            "status": s1.status,
            "pack_bobot": s1.packs_w,
            "batas_atas": s1.bound,
            "detik": s1.seconds,
        }
        if best is None or s1.packs_w >= best.packs_w:
            best = s1
    if best is None:
        sol = from_greedy(pb, g)
        sol.stats = stats | {
            "metode": "greedy (belum dicek CP-SAT)",
            "detik": round(time.monotonic() - t_start, 1),
        }
        return sol

    s2 = _solve(pb, build(pb, 2, best.packs_w), p.stage_seconds, best.values)
    method = "tahap 1" if best is s1 else "greedy (dicek CP-SAT)"
    if s2 is not None:
        stats["tahap2"] = {
            "status": s2.status,
            "tujuan": s2.objective,
            "batas_bawah": s2.bound,
            "detik": s2.seconds,
        }
        best = s2
        method = "tahap 2"
    sol = Solution(best.items, best.campaigns)
    sol.stats = stats | {"metode": method, "detik": round(time.monotonic() - t_start, 1)}
    return sol
