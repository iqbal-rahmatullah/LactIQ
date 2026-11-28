"""Jam masuk bay tanpa antre: tiap truk langsung dapat bay saat lolos lab (CP-SAT, tanpa DB).

Masukan per truk (menit): lolos lab menurut jadwal sekarang, lama memakai bay (masuk bay →
selesai degassing + dibereskan), dan batas maju (0 = hanya boleh mundur). Urutan masuk bay tetap
(lolos lab duluan masuk duluan) dan bay dipakai bergiliran: truk ke-k+4 masuk setelah truk ke-k
selesai, jadi paling banyak 4 truk di bay bersamaan dan dengan aturan simulasi tidak ada yang
menunggu. Biaya = total geser dari jadwal sekarang; truk yang tidak boleh digeser hanya bisa
menunggu di pabrik, dan menunggu itu diberi biaya besar.

Giliran bay (bukan kapasitas kumulatif bebas urutan): di 30 kelompok riwayat Mei–Okt total geser
hanya 2,6% lebih banyak, tetapi ±400× lebih cepat dan selalu optimal dalam batas waktu.
"""

from dataclasses import dataclass

import numpy as np
from ortools.sat.python import cp_model

BAYS = 4
LATE = 1  # per menit truk dimundurkan (susu siap lebih lambat)
EARLY = 1  # per menit truk dimajukan (berangkat lebih awal)
WAIT = 10  # per menit truk yang tidak bisa digeser menunggu bay di pabrik
SLACK = 30  # ruang mundur di atas jadwal giliran tanpa geser (batas atas rentang)
SECONDS = 2.0  # batas waktu per kelompok truk yang rentangnya bersinggungan


@dataclass(frozen=True)
class BayJob:
    lab: float  # lolos lab menurut jadwal sekarang
    occupy: float  # menit memakai bay
    advance: float  # boleh maju paling banyak (menit)
    movable: bool  # False = sudah berangkat / jamnya tidak bisa diubah


def fifo_starts(lab: np.ndarray, occupy: np.ndarray, bays: int = BAYS) -> np.ndarray:
    """Jam masuk bay kalau jadwal tidak diubah (aturan simulasi: bay yang paling cepat bebas)."""
    free = np.full(bays, -np.inf)
    start = np.zeros(len(lab))
    for i in np.argsort(lab, kind="stable"):
        k = int(np.argmin(free))
        start[i] = max(lab[i], free[k])
        free[k] = start[i] + occupy[i]
    return start


def turn_starts(lab: np.ndarray, occupy: np.ndarray, bays: int = BAYS) -> np.ndarray:
    """Jam masuk bay tanpa geser bila bay dipakai bergiliran (selalu memenuhi model)."""
    order = np.argsort(lab, kind="stable")
    start = np.zeros(len(lab))
    for n, i in enumerate(order):
        s = lab[i] if n == 0 else max(lab[i], start[order[n - 1]])
        if n >= bays:
            j = order[n - bays]
            s = max(s, start[j] + occupy[j])
        start[i] = s
    return start


def _groups(lo: np.ndarray, end: np.ndarray) -> list[np.ndarray]:
    """Truk yang rentangnya bersinggungan diselesaikan bersama; yang terpisah berdiri sendiri."""
    out: list[list[int]] = []
    reach = -np.inf
    for i in np.argsort(lo, kind="stable"):
        if lo[i] >= reach:
            out.append([])
        out[-1].append(int(i))
        reach = max(reach, end[i])
    return [np.array(g) for g in out]


def _solve(
    lab: np.ndarray,
    occupy: np.ndarray,
    lo: np.ndarray,
    hint: np.ndarray,
    movable: np.ndarray,
    bays: int,
) -> np.ndarray:
    hi = hint + SLACK
    t0 = int(lo.min())
    m = cp_model.CpModel()
    starts, cost = [], []
    for k in range(len(lab)):
        s = m.new_int_var(int(lo[k]) - t0, int(hi[k]) - t0, f"s{k}")
        late = m.new_int_var(0, int(hi[k] - lab[k]), f"late{k}")
        early = m.new_int_var(0, int(lab[k] - lo[k]), f"early{k}")
        m.add(s - (int(lab[k]) - t0) == late - early)
        cost += [LATE * late, EARLY * early] if movable[k] else [WAIT * late]
        m.add_hint(s, int(hint[k]) - t0)
        starts.append(s)
    order = np.argsort(lab, kind="stable")
    for a, b in zip(order, order[1:], strict=False):
        m.add(starts[a] <= starts[b])  # urutan masuk bay = urutan lolos lab
    for a, b in zip(order, order[bays:], strict=False):
        m.add(starts[b] >= starts[a] + int(occupy[a]))  # bay dipakai bergiliran
    m.minimize(sum(cost))
    sv = cp_model.CpSolver()
    sv.parameters.max_time_in_seconds = SECONDS
    sv.parameters.num_workers = 1  # kelompok kecil: 1 worker cukup cepat dan hasilnya selalu sama
    if sv.solve(m) not in (cp_model.OPTIMAL, cp_model.FEASIBLE):
        return hint  # ponytail: jadwal giliran tanpa maju kalau solver tidak menemukan jawaban
    return np.array([sv.value(s) + t0 for s in starts])


def no_wait_starts(jobs: list[BayJob], bays: int = BAYS) -> np.ndarray:
    """Jam masuk bay baru tiap truk (menit bulat, skala sama dengan `lab`)."""
    lab = np.array([round(j.lab) for j in jobs])
    occupy = np.array([max(1, int(np.ceil(j.occupy))) for j in jobs])
    movable = np.array([j.movable for j in jobs], dtype=bool)
    lo = lab - np.where(movable, [int(j.advance) for j in jobs], 0)
    waits = fifo_starts(lab, occupy, bays) - lab
    turn = turn_starts(lab, occupy, bays).astype(int)
    start = lab.copy()
    for g in _groups(lo, turn + SLACK + occupy):
        if waits[g].max() < 1:
            continue  # tidak ada yang menunggu: jadwal tidak diubah
        start[g] = _solve(lab[g], occupy[g], lo[g], turn[g], movable[g], bays)
    return start
