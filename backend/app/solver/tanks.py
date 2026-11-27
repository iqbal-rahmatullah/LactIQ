"""Tangki simpan mana untuk tiap potongan (setelah jadwal jadi).

Model memakai batas 15 tangki terpakai bersamaan; di sini tiap potongan diberi tangki nyata:
tangki kosong & sudah CIP, muat, Skim tidak ke SFP-13..15, tidak sedang berhenti. Potongan yang
tangkinya sudah terisi (`pinned`) tetap di tangki itu. Cara cepat dulu (produk non-Skim
mendahulukan SFP-13..15 supaya tangki yang boleh Skim tetap tersedia, lalu tangki terkecil yang
muat); kalau masih ada yang bentrok, dicari ulang dengan CP-SAT kecil (pasti ketemu kalau ada).
"""

from collections import defaultdict

from ortools.sat.python import cp_model

from app.solver.data import Placed
from app.solver.master import SFP_CIP_MIN, SFP_TANKS, SfpTank

EXACT_SECONDS = 10.0
TankDown = tuple[str, int, int]  # (tangki, mulai, selesai) berhenti


def _fits(i: Placed, t: SfpTank, down: list[TankDown]) -> bool:
    if t.capacity_l < i.chunk.liters or (i.chunk.flavor == "SK" and not t.skim_ok):
        return False
    end = i.end + SFP_CIP_MIN
    return not any(r == t.id and i.th_start < b1 and b0 < end for r, b0, b1 in down)


def _quick(
    items: list[Placed], down: list[TankDown], pinned: dict[str, str]
) -> tuple[dict[str, str], int]:
    free_at = {t.id: -(10**9) for t in SFP_TANKS}
    out: dict[str, str] = {}
    clashes = 0
    for i in sorted(items, key=lambda i: (i.th_start, i.start)):
        tid = pinned.get(i.chunk.key)
        if tid is None:
            ok = [t for t in SFP_TANKS if free_at[t.id] <= i.th_start and _fits(i, t, down)]
            if not ok:  # cadangan: tangki yang paling cepat bebas (dicari ulang di _exact)
                clashes += 1
                ok = sorted(SFP_TANKS, key=lambda t: free_at[t.id])[:1]
            skim = i.chunk.flavor == "SK"
            tid = min(ok, key=lambda t: (t.skim_ok and not skim, t.capacity_l, t.id)).id
        elif free_at[tid] > i.th_start:
            clashes += 1
        out[i.chunk.key] = tid
        free_at[tid] = max(free_at[tid], i.end + SFP_CIP_MIN)
    return out, clashes


def _exact(
    items: list[Placed], hint: dict[str, str], down: list[TankDown], pinned: dict[str, str]
) -> dict[str, str] | None:
    m = cp_model.CpModel()
    x: dict[tuple[str, str], cp_model.IntVar] = {}
    by_tank: dict[str, list[cp_model.IntervalVar]] = defaultdict(list)
    for i in items:
        lits = []
        must = pinned.get(i.chunk.key)
        for t in SFP_TANKS:
            if must is not None and t.id != must:
                continue
            if must is None and not _fits(i, t, down):
                continue
            b = m.new_bool_var("")
            x[(i.chunk.key, t.id)] = b
            size = i.end + SFP_CIP_MIN - i.th_start
            by_tank[t.id].append(m.new_optional_fixed_size_interval_var(i.th_start, size, b, ""))
            m.add_hint(b, hint.get(i.chunk.key) == t.id)
            lits.append(b)
        if not lits:
            return None
        m.add_exactly_one(lits)
    for ivs in by_tank.values():
        m.add_no_overlap(ivs)
    solver = cp_model.CpSolver()
    solver.parameters.max_time_in_seconds = EXACT_SECONDS
    solver.parameters.num_workers = 8
    if solver.solve(m) not in (cp_model.OPTIMAL, cp_model.FEASIBLE):
        return None
    return {key: tid for (key, tid), b in x.items() if solver.value(b)}


def assign_tanks(
    items: list[Placed],
    down: list[TankDown] | None = None,
    pinned: dict[str, str] | None = None,
) -> dict[str, str]:
    down, pinned = down or [], pinned or {}
    out, clashes = _quick(items, down, pinned)
    if clashes:
        exact = _exact(items, out, down, pinned)
        if exact is not None:
            return exact
    return out
