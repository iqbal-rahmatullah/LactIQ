"""Jadwal awal cepat yang sah (titik mulai CP-SAT). Tanpa ini CP-SAT tidak menemukan jadwal berisi.

Dua cara:
- rotasi (generate): jalur yang paling cepat bebas mengambil kampanye berikutnya, rasa bergiliran;
- perbaikan (susun ulang, `Problem.campaign_plan` terisi): kampanye lama dipertahankan urutannya,
  tiap potongan dicoba di jam & filler lamanya dan hanya digeser kalau susu/mesin tidak cukup.
Potongan ditaruh setelah susu cukup, thermizer & premix/mixing kosong, dan ada tangki simpan kosong;
tidak di aset yang sedang berhenti; kampanye ditutup kalau potongan berikutnya baru bisa mulai lebih
dari `idle_max_min` setelah potongan sebelumnya selesai (aseptic tank kosong = wajib CIP).
"""

import bisect
from collections import defaultdict
from dataclasses import dataclass, field

from app.solver.data import Campaign, Chunk, Placed, Problem
from app.solver.master import (
    CHANGE_VARIANT_MIN,
    FILLER_LINE,
    LINES,
    SFP_CIP_MIN,
    SFP_TANKS,
    STARTUP_MIN,
)
from app.solver.timing import (
    blend_min,
    change_min,
    filler_min,
    group_slots,
    groups_of,
    queue_order,
    thermizer_min,
)


@dataclass
class GreedyResult:
    placed: dict[str, Placed] = field(default_factory=dict)
    # indeks slot di model: kampanye beku dulu (urut jam mulai), lalu slot baru
    slot: dict[str, int] = field(default_factory=dict)
    campaigns: dict[tuple[str, str, int], tuple[int, int]] = field(default_factory=dict)


class _Busy:
    """Garis waktu 0/1 dengan jumlah kumulatif: cek interval kosong O(1)."""

    def __init__(self, t0: int, length: int) -> None:
        self.t0, self.b = t0, [0] * length
        self.cum = [0] * (length + 1)

    def mark(self, a: int, c: int) -> None:
        for i in range(max(0, a - self.t0), min(len(self.b), c - self.t0)):
            self.b[i] = 1
        acc = 0
        for i, v in enumerate(self.b):
            self.cum[i] = acc
            acc += v
        self.cum[len(self.b)] = acc

    def free(self, a: int, c: int) -> bool:
        i, j = a - self.t0, c - self.t0
        if i < 0 or j > len(self.b):
            return False
        return self.cum[j] - self.cum[i] == 0


def _hit(intervals: list[tuple[int, int]], a: int, b: int) -> int | None:
    """Akhir terjauh selang yang bertabrakan dengan [a, b), atau None."""
    ends = [e for s, e in intervals if a < e and s < b]
    return max(ends) if ends else None


class _State:
    """Sumber daya bersama: susu, thermizer, premix/mixing, tangki simpan, filler, jalur."""

    def __init__(self, pb: Problem) -> None:
        self.pb, self.p, self.t0, self.h = pb, pb.params, pb.t0, pb.horizon
        self.n = self.h - self.t0 + 1
        self.avail = [pb.level0] * self.n
        for sp in pb.supply:
            if self.t0 <= sp.at_min <= self.h:
                for i in range(sp.at_min - self.t0, self.n):
                    self.avail[i] += sp.liters
        self.cons = [0.0] * self.n
        self.sufmin = [0.0] * self.n
        self.th = _Busy(self.t0, self.n)
        self.bl = _Busy(self.t0, self.n)
        self.sfp = [0] * (self.n + 2 * 24 * 60)
        self.fl_free = {
            f: max(self.t0, pb.filler_free.get(f, self.t0))
            for line in LINES.values()
            for f in line.fillers
        }
        self.line_free = {ln: max(self.t0, pb.line_free.get(ln, self.t0)) for ln in LINES}
        self.last_on: dict[str, Placed] = {}  # potongan beku terakhir per filler
        for fx in pb.fixed:
            self._take(fx.chunk, fx.th_start, fx.th_end, fx.blend_start, fx.blend_end, fx.end)
            self.fl_free[fx.filler] = max(self.fl_free[fx.filler], fx.end)
            cur = self.last_on.get(fx.filler)
            if cur is None or fx.end > cur.end:
                self.last_on[fx.filler] = fx
        self.fl_blocks: dict[str, list[tuple[int, int]]] = defaultdict(list)
        self.line_blocks: dict[str, list[tuple[int, int]]] = defaultdict(list)
        for blk in pb.blocked:
            if blk.end <= self.t0:
                continue
            if blk.resource in FILLER_LINE:
                self.fl_blocks[blk.resource].append((blk.start, blk.end))
            elif blk.resource in LINES:  # jalan lagi setelah CIP sterilizer & aseptic tank
                cip = LINES[blk.resource].cip_min
                self.line_blocks[blk.resource].append((blk.start, blk.end + cip))
            elif blk.resource == "TH":
                self.th.mark(blk.start, blk.end)
            elif blk.resource.startswith("SFP-"):
                for i in range(max(0, blk.start - self.t0), min(len(self.sfp), blk.end - self.t0)):
                    self.sfp[i] += 1
        for c in pb.chunks:  # produk sudah di tangki: thermizer/premix yang masih berjalan
            if c.prep is not None and c.alt_of is None:
                th_s, th_e, b_s, b_e = c.prep
                if th_e > self.t0:
                    self.th.mark(th_s, th_e)
                if b_s is not None and b_e is not None and b_e > self.t0:
                    self.bl.mark(b_s, b_e)
        self.refresh()

    def _take(self, c: Chunk, ts: int, te: int, bs: int | None, be: int | None, end: int) -> None:
        if ts >= self.t0:
            for i in range(ts - self.t0, self.n):
                self.cons[i] += c.milk_l
        self.th.mark(ts, te)
        if bs is not None and be is not None:
            self.bl.mark(bs, be)
        for i in range(max(0, ts - self.t0), min(len(self.sfp), end + SFP_CIP_MIN - self.t0)):
            self.sfp[i] += 1

    def _take_prepped(self, c: Chunk, end: int) -> None:
        assert c.prep is not None
        for i in range(
            max(0, c.prep[0] - self.t0), min(len(self.sfp), end + SFP_CIP_MIN - self.t0)
        ):
            self.sfp[i] += 1

    def _sfp_room(self, th_start: int, end: int) -> bool:
        """Tangki simpan potongan yang sudah terisi masih tercatat muat sampai kuras + CIP."""
        lo, hi = max(0, th_start - self.t0), max(0, end + SFP_CIP_MIN - self.t0)
        return max(self.sfp[lo:hi], default=0) < len(SFP_TANKS)

    def refresh(self) -> None:
        run = float("inf")
        for i in range(self.n - 1, -1, -1):
            run = min(run, self.avail[i] - self.cons[i])
            self.sufmin[i] = run

    def first_milk(self, liters: float) -> int:
        i = bisect.bisect_left(self.sufmin, liters - 1e-6)
        return self.t0 + i if i < self.n else self.h + 1

    def find_prep(self, c: Chunk, start: int, dur: int) -> tuple[int, int | None] | None:
        """Jam thermizer (dan premix) untuk potongan yang mulai di filler pada `start`."""
        p, t0 = self.p, self.t0
        tdur, bdur = thermizer_min(c), blend_min(c, p)
        lo = max(t0, start + dur - p.sfp_hold_min)
        end_sfp = start + dur + SFP_CIP_MIN - t0
        hi_ts = start - p.lag_min - bdur - tdur
        if hi_ts < lo:
            return None
        window_max = max(self.sfp[max(0, hi_ts - t0) : end_sfp], default=0)
        for ts in range(hi_ts, lo - 1, -1):
            window_max = max(window_max, self.sfp[ts - t0])
            if window_max >= len(SFP_TANKS):
                return None
            if self.sufmin[ts - t0] < c.milk_l - 1e-6 or not self.th.free(ts, ts + tdur):
                continue
            if not bdur:
                return ts, None
            for bs in range(start - p.lag_min - bdur, ts + tdur - 1, -1):
                if self.bl.free(bs, bs + bdur):
                    return ts, bs
        return None

    def campaign(
        self,
        line: str,
        chunks: list[Chunk],
        cstart: int | None,
        lb_line: int,
        not_before: dict[str, int],
        prefer: dict[str, str],
        members: list[Placed] | None = None,
    ) -> tuple[list[Placed], list[Chunk], int | None, int]:
        """Taruh potongan berurutan dalam satu kampanye → (tertaruh, sisa, mulai, akhir).

        `members` = potongan beku kampanye yang diperpanjang (jeda ganti produk & jalur tidak
        menganggur dihitung dari situ)."""
        p, h = self.p, self.h
        last: dict[str, Chunk] = {}
        group = chunks[0].group if chunks else ("", "")
        for f in LINES[line].fillers:
            lo = self.last_on.get(f)
            if lo is not None and lo.chunk.group == group:
                last[f] = lo.chunk
        liq_end: dict[str, int] = {}  # akhir terjauh per produk cair di kampanye ini
        for fx in members or []:
            liq_end[fx.chunk.liquid] = max(liq_end.get(fx.chunk.liquid, 0), fx.end)
        local = {f: max(self.fl_free[f], lb_line) for f in LINES[line].fillers}
        cover = max((fx.end for fx in members), default=None) if members else None
        placed: list[Placed] = []
        rest: list[Chunk] = []
        cend = 0
        for c in chunks:
            if rest:
                rest.append(c)
                continue
            flavors = {x.split("-")[1] for x in liq_end}
            if (not c.flavored and flavors & {"CH", "ST"}) or (
                c.flavored and flavors & {"CH", "ST"} - {c.flavor}
            ):
                rest.append(c)  # rasa → Full Cream / Cokelat ↔ Stroberi: wajib CIP, kampanye baru
                continue
            sync = max((e for x, e in liq_end.items() if x != c.liquid), default=None)
            order = sorted(c.fillers, key=lambda f: f != prefer.get(c.key, f))
            best: tuple[int, str, int, int, int | None] | None = None
            # pindah rasa: jeda ganti varian 45 mnt + batas menganggur biasa
            extra = CHANGE_VARIANT_MIN if sync is not None else 0
            limit = None if cover is None else cover + p.idle_max_min + extra
            for f in order:
                dur = filler_min(c, f, p)
                base = local[f] + (change_min(last[f], c) if f in last else 0)
                lb = max(base, (lb_line if cstart is None else cstart) + STARTUP_MIN)
                lb = max(lb, not_before.get(c.key, lb))
                if sync is not None:  # kedua filler pindah rasa bersamaan (aseptic tank 1 produk)
                    lb = max(lb, sync + CHANGE_VARIANT_MIN)
                deadline: int | None = None
                if c.prep is not None:  # produk sudah di tangki: tanpa susu & thermizer
                    th_s, th_e, b_s, b_e = c.prep
                    t = max(lb, (b_e if b_e is not None else th_e) + p.lag_min)
                    deadline = th_s + p.sfp_hold_min
                else:
                    need = thermizer_min(c) + blend_min(c, p) + p.lag_min
                    t = max(lb, self.first_milk(c.milk_l) + need)
                while t + dur <= h:
                    if limit is not None and t > limit:
                        break  # aseptic tank sudah kosong: kampanye ditutup
                    if deadline is not None and t + dur > deadline:
                        break
                    jump = _hit(self.fl_blocks[f], t, t + dur)
                    if jump is not None:  # filler berhenti
                        t = jump
                        continue
                    cs = cstart if cstart is not None else t - STARTUP_MIN
                    if t + dur - cs > p.max_campaign_min:
                        break
                    jump = _hit(self.line_blocks[line], cs, t + dur)
                    if jump is not None:  # jalur berhenti
                        if cstart is not None:
                            break  # kampanye berjalan harus selesai sebelum jalur berhenti
                        t = jump + STARTUP_MIN
                        continue
                    if c.prep is not None:
                        if self._sfp_room(c.prep[0], t + dur) and (
                            best is None or t + dur < best[0]
                        ):
                            best = (t + dur, f, t, c.prep[0], c.prep[2])
                        break
                    prep = self.find_prep(c, t, dur)
                    if prep is not None:
                        if best is None or t + dur < best[0]:
                            best = (t + dur, f, t, prep[0], prep[1])
                        break
                    t += 10
                if best is not None and best[1] == prefer.get(c.key):
                    break  # filler lama masih bisa: pertahankan
            if best is None:
                rest.append(c)
                continue
            end, f, t, ts, bs = best
            if c.prep is not None:
                self._take_prepped(c, end)
                pl = Placed(c, f, t, end, c.prep[0], c.prep[1], c.prep[2], c.prep[3], -1)
            else:
                tdur, bdur = thermizer_min(c), blend_min(c, p)
                be = None if bs is None else bs + bdur
                self._take(c, ts, ts + tdur, bs, be, end)
                self.refresh()
                pl = Placed(c, f, t, end, ts, ts + tdur, bs, be, -1)
            local[f] = end
            last[f] = c
            if cstart is None:
                cstart = t - STARTUP_MIN
            cend = max(cend, end)
            cover = end if cover is None else max(cover, end)
            liq_end[c.liquid] = max(liq_end.get(c.liquid, 0), end)
            placed.append(pl)
        for f in LINES[line].fillers:
            self.fl_free[f] = max(self.fl_free[f], local[f])
        return placed, rest, cstart, cend


def _slot_counts(
    pb: Problem, groups: dict[tuple[str, str], list[Chunk]]
) -> dict[tuple[str, str], int]:
    return {g: max(group_slots(cs, pb.params), pb.min_slots.get(g, 0)) for g, cs in groups.items()}


def greedy(pb: Problem) -> GreedyResult:
    return _repair(pb) if pb.campaign_plan else _rotation(pb)


def _rotation(pb: Problem) -> GreedyResult:
    st = _State(pb)
    res = GreedyResult()
    for fc in pb.fixed_campaigns:
        st.line_free[fc.line] = max(st.line_free[fc.line], fc.cip_end)
    groups = groups_of(pb.chunks)
    fixed_count = {
        g: sum(1 for fc in pb.fixed_campaigns if (fc.line, fc.liquid) == g) for g in groups
    }
    slots = _slot_counts(pb, groups)
    queue = {
        line: queue_order(
            line,
            [g[1] for g in groups if g[0] == line],
            {g[1]: slots[g] for g in groups if g[0] == line},
        )
        for line in LINES
    }
    pending = {g: list(cs) for g, cs in groups.items()}
    while any(queue.values()):
        line = min((ln for ln in LINES if queue[ln]), key=lambda ln: st.line_free[ln])
        liquid, k = queue[line].pop(0)
        g = (line, liquid)
        if not pending[g]:
            continue
        placed, rest, cstart, cend = st.campaign(line, pending[g], None, st.line_free[line], {}, {})
        idx = fixed_count[g] + k
        for pl in placed:
            res.placed[pl.chunk.key] = pl
            res.slot[pl.chunk.key] = idx
        pending[g] = rest
        if cstart is not None:
            res.campaigns[(line, liquid, idx)] = (cstart, cend)
            st.line_free[line] = cend + LINES[line].cip_min
        if not rest:
            queue[line] = [q for q in queue[line] if q[0] != liquid]
    return res


def _repair(pb: Problem) -> GreedyResult:
    """Susun ulang: ikuti kampanye lama (urut jam mulai lama di semua jalur)."""
    st = _State(pb)
    res = GreedyResult()
    by_key = {c.key: c for c in pb.chunks}
    groups = groups_of(pb.chunks)
    fixed: dict[tuple[str, str], list[Campaign]] = defaultdict(list)
    for fc in sorted(pb.fixed_campaigns, key=lambda c: c.start):
        fixed[(fc.line, fc.liquid)].append(fc)
    fixed_ids = {fc.id: (i, fc) for g, fcs in fixed.items() for i, fc in enumerate(fcs)}
    latest_fixed: dict[str, Campaign] = {}
    for fc in pb.fixed_campaigns:
        if fc.line not in latest_fixed or fc.start > latest_fixed[fc.line].start:
            latest_fixed[fc.line] = fc
        st.line_free[fc.line] = max(st.line_free[fc.line], fc.cip_end)
    slots = _slot_counts(pb, groups)
    used: dict[tuple[str, str], int] = defaultdict(int)  # slot baru terpakai per grup

    tasks: list[tuple[int, str, str, list[Chunk], int | None]] = []
    covered: set[str] = set()
    for line, liquid, keys, fixed_id in pb.campaign_plan:
        cs = [by_key[k] for k in keys if k in by_key]
        if cs:
            first = min(pb.old_start.get(c.key, pb.horizon) for c in cs)
            tasks.append((first, line, liquid, cs, fixed_id))
            covered.update(c.key for c in cs)
    for g, cs in groups.items():  # kandidat dimajukan / potongan baru: di belakang jalurnya
        extra = [c for c in cs if c.key not in covered]
        if extra:
            tasks.append((pb.horizon, g[0], g[1], extra, None))
    tasks.sort(key=lambda t: (t[0], t[1]))
    carry: dict[tuple[str, str], list[Chunk]] = defaultdict(list)
    done: set[str] = set()  # kunci asal yang sudah tertaruh (asal atau alternatif jalurnya)
    for _, line, liquid, cs, fixed_id in tasks:
        g = (line, liquid)
        chunks = [c for c in carry.pop(g, []) + cs if (c.alt_of or c.key) not in done]
        if not chunks:
            continue
        if fixed_id is not None and fixed_id in fixed_ids and latest_fixed.get(line) is not None:
            idx, fc = fixed_ids[fixed_id]
            if latest_fixed[line].id != fc.id:
                carry[g] = chunks
                continue
            members = [fx for fx in pb.fixed if fx.campaign == fc.id]
            placed, rest, _, cend = st.campaign(
                line, chunks, fc.start, fc.start, pb.old_start, pb.old_filler, members
            )
            cend = max(cend, fc.end)
            res.campaigns[(line, liquid, idx)] = (fc.start, cend)
            st.line_free[line] = max(st.line_free[line], cend + LINES[line].cip_min)
        else:
            if used[g] >= slots.get(g, 0):
                carry[g] = chunks
                continue
            idx = len(fixed[g]) + used[g]
            placed, rest, cstart, cend = st.campaign(
                line, chunks, None, st.line_free[line], pb.old_start, pb.old_filler
            )
            if cstart is not None:
                used[g] += 1
                res.campaigns[(line, liquid, idx)] = (cstart, cend)
                st.line_free[line] = cend + LINES[line].cip_min
        for pl in placed:
            res.placed[pl.chunk.key] = pl
            res.slot[pl.chunk.key] = idx
            done.add(pl.chunk.alt_of or pl.chunk.key)
        if rest:
            carry[g] = rest
    for g, left in carry.items():  # sisa tanpa kampanye lama lagi: kampanye baru di belakang jalur
        line, liquid = g
        chunks = [c for c in left if (c.alt_of or c.key) not in done]
        while chunks and used[g] < slots.get(g, 0):
            idx = len(fixed[g]) + used[g]
            placed, chunks, cstart, cend = st.campaign(
                line, chunks, None, st.line_free[line], pb.old_start, pb.old_filler
            )
            if cstart is None:
                break
            used[g] += 1
            res.campaigns[(line, liquid, idx)] = (cstart, cend)
            st.line_free[line] = cend + LINES[line].cip_min
            for pl in placed:
                res.placed[pl.chunk.key] = pl
                res.slot[pl.chunk.key] = idx
                done.add(pl.chunk.alt_of or pl.chunk.key)
    return res
