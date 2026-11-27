"""Rencana satu minggu (case 1) dan susun ulang (case 2 & 3) di atas `engine.solve`.

Minggu = blok 1 (Min 06:00–Rab 06:00, dikunci Sabtu) + blok 2 (Rab–Min, disusun ulang Selasa).
Blok 1 berisi potongan wajib (lantai lunak) + kandidat boleh maju; blok 2 = sisa minggu itu.
"""

from collections import defaultdict
from collections.abc import Callable
from dataclasses import dataclass, field, replace

from app.solver.data import Campaign, Chunk, Demand, Params, Placed, Problem, Solution, Supply
from app.solver.engine import solve, solve_greedy
from app.solver.master import FILLER_SPEED, LINES, SFP_CIP_MIN
from app.solver.metrics import milk_low_from
from app.solver.split import make_chunks
from app.solver.timing import groups_of


@dataclass
class WeekPlan:
    items: list[Placed]
    campaigns: list[Campaign]
    block_of: dict[str, int]  # key potongan → blok 1/2
    unscheduled: dict[str, int]  # SKU → pack yang belum masuk minggu ini
    stats: dict[str, object] = field(default_factory=dict)


def cap_maju(chunks: list[Chunk], p: Params, horizon_min: int) -> list[Chunk]:
    """Kandidat boleh maju dibatasi perkiraan jam longgar tiap jalur supaya model tetap kecil."""
    keep = [c for c in chunks if c.kind == "wajib"]
    hours = horizon_min / 60 * 0.85
    for line in LINES:
        lc = [c for c in chunks if c.line == line]
        if not lc:
            continue
        need = sum(
            c.packs / sum(FILLER_SPEED[f] for f in c.fillers) for c in lc if c.kind == "wajib"
        )
        n_groups = len({c.liquid for c in lc})
        spare = max(0.0, hours - need - n_groups * LINES[line].cip_min / 60)
        maju = [c for c in lc if c.kind == "maju"]
        total = sum(c.packs / sum(FILLER_SPEED[f] for f in c.fillers) for c in maju)
        for _, cs in groups_of(maju).items():
            g_total = sum(c.packs / sum(FILLER_SPEED[f] for f in c.fillers) for c in cs)
            allow = spare * (g_total / total) if total else 0.0
            used = 0.0
            for c in cs:
                hc = c.packs / sum(FILLER_SPEED[f] for f in c.fillers)
                if used + hc > allow + 1e-9:
                    break
                keep.append(c)
                used += hc
    return keep


def level_after(stock: float, supply: list[Supply], items: list[Placed], at: int) -> float:
    """Susu di tangki mentah tepat sebelum menit `at` (susu siap & tarikan pada `at` belum)."""
    got = sum(s.liters for s in supply if s.at_min < at)
    used = sum(i.chunk.milk_l for i in items if i.th_start < at)
    return stock + got - used


def _packs(items: list[Placed]) -> dict[str, int]:
    out: dict[str, int] = defaultdict(int)
    for i in items:
        out[i.chunk.sku_id] += i.chunk.packs
    return out


def plan_block2(
    demands: list[Demand],
    supply: list[Supply],
    stock: float,
    p: Params,
    block1: list[Placed],
    block1_campaigns: list[Campaign],
    old: tuple[list[Placed], list[Campaign]] | None = None,
    solver: Callable[[Problem], Solution] | None = None,
) -> Solution:
    """Blok 2 = sisa target setelah blok 1. `old` (saat usulan) = rencana blok 2 lama: jadwal
    awal mengikuti kampanye lamanya dan jam lama dijaga lewat penalti geser."""
    done = _packs(block1)
    rest = [Demand(d.sku_id, d.packs - done.get(d.sku_id, 0)) for d in demands]
    rest = [d for d in rest if d.packs > 0]
    t0, h = p.block1_min, p.week_min
    line_free = {c.line: c.cip_end for c in block1_campaigns}
    line_free = {ln: max(t0, line_free.get(ln, t0)) for ln in LINES}
    filler_free: dict[str, int] = {}
    for i in block1:
        filler_free[i.filler] = max(filler_free.get(i.filler, t0), i.end)
    crossing = [i for i in block1 if i.end + SFP_CIP_MIN > t0]
    chunks = _unique(
        make_chunks(rest, p.chunk_l, split_floor=False, prefix="B2:", max_min=p.chunk_max_min),
        {i.chunk.key for i in block1},
    )
    pb = Problem(
        chunks=chunks,
        horizon=h,
        t0=t0,
        level0=level_after(stock, supply, block1, t0),
        supply=[s for s in supply if t0 <= s.at_min < h],
        params=p,
        fixed=crossing,
        line_free=line_free,
        filler_free=filler_free,
    )
    if old is not None:
        _follow(pb, old[0], old[1], frozen_ids=set())
        pb.params = replace(p, dev_weight=50, campaign_weight=20_000)
    sol = (solver or solve)(pb)
    keys = {c.key for c in pb.chunks}
    fixed_ids = {id(i) for i in crossing}
    items = [i for i in sol.items if i.chunk.key in keys and id(i) not in fixed_ids]
    used = {i.campaign for i in items}
    sol.campaigns = [c for c in sol.campaigns if c.id in used]
    sol.items = items
    return sol


def plan_week(
    demands: list[Demand],
    supply: list[Supply],
    stock: float,
    p: Params,
    locked_block1: tuple[list[Placed], list[Campaign]] | None = None,
) -> WeekPlan:
    """Case 1. `locked_block1` diisi saat generate ulang Selasa (blok 1 sudah dikunci).

    Pengaman: blok 1 dioptimasi tanpa melihat blok 2, jadi hasil seminggu bisa kalah dari jadwal
    awal saja (backtest Okt: 98,99% vs 100%). Jadwal awal 7 hari (±2 detik) ikut dihitung; yang
    pack-nya lebih banyak (lalu kampanye lebih sedikit) dipakai.
    """
    wp = _plan_week(demands, supply, stock, p, locked_block1, None)
    if locked_block1 is not None:  # hanya blok 2: solve() sudah menjamin ≥ jadwal awal
        return wp
    gw = _plan_week(demands, supply, stock, p, None, solve_greedy)
    cpsat, plain = _score(wp), _score(gw)
    if plain > cpsat:
        gw.stats["pengaman"] = {
            "dipakai": "jadwal awal (lebih baik dari CP-SAT)",
            "cpsat_pack": cpsat[0],
            "cpsat_kampanye": -cpsat[1],
        }
        return gw
    wp.stats["pengaman"] = {
        "dipakai": "CP-SAT",
        "jadwal_awal_pack": plain[0],
        "jadwal_awal_kampanye": -plain[1],
    }
    return wp


def _score(wp: WeekPlan) -> tuple[int, int]:
    return sum(i.chunk.packs for i in wp.items), -len(wp.campaigns)


def keep_old(
    old_items: list[Placed],
    new_items: list[Placed],
    supply: list[Supply],
    now: int,
    raw_level: float,
) -> bool:
    """Usulan tidak boleh lebih buruk dari jadwal lama yang masih sah dengan data susu terbaru.

    Mis. truk lebih awal: jadwal lama tetap sah; kalau susunan baru (batas waktu solver) malah
    lebih sedikit pack seminggu, jadwal lama yang dipertahankan.
    """
    if raw_level < 0 or milk_low_from(old_items, supply, now, raw_level) < 0:
        return False
    return sum(i.chunk.packs for i in new_items) < sum(i.chunk.packs for i in old_items)


def _plan_week(
    demands: list[Demand],
    supply: list[Supply],
    stock: float,
    p: Params,
    locked_block1: tuple[list[Placed], list[Campaign]] | None,
    solver: Callable[[Problem], Solution] | None,
) -> WeekPlan:
    stats: dict[str, object] = {}
    if locked_block1 is None:
        chunks = cap_maju(
            make_chunks(demands, p.chunk_l, split_floor=True, max_min=p.chunk_max_min),
            p,
            p.block1_min,
        )
        pb1 = Problem(
            chunks=chunks,
            horizon=p.block1_min,
            t0=0,
            level0=stock,
            supply=[replace(s, at_min=max(0, s.at_min)) for s in supply if s.at_min < p.block1_min],
            params=p,
        )
        sol1 = (solver or solve)(pb1)
        b1_items, b1_campaigns = sol1.items, sol1.campaigns
        stats["blok1"] = sol1.stats
    else:
        b1_items, b1_campaigns = locked_block1
        stats["blok1"] = {"metode": "dikunci"}
    sol2 = plan_block2(demands, supply, stock, p, b1_items, b1_campaigns, solver=solver)
    stats["blok2"] = sol2.stats
    campaigns: list[Campaign] = []
    remap: dict[tuple[int, int], int] = {}
    for blk, cs in ((1, b1_campaigns), (2, sol2.campaigns)):
        for c in sorted(cs, key=lambda c: c.start):
            remap[(blk, c.id)] = len(campaigns)
            campaigns.append(replace(c, id=len(campaigns)))
    items: list[Placed] = []
    block_of: dict[str, int] = {}
    for blk, its in ((1, b1_items), (2, sol2.items)):
        for i in its:
            items.append(replace(i, campaign=remap[(blk, i.campaign)]))
            block_of[i.chunk.key] = blk
    done = _packs(items)
    unscheduled = {
        d.sku_id: d.packs - done.get(d.sku_id, 0)
        for d in demands
        if d.packs > done.get(d.sku_id, 0)
    }
    return WeekPlan(
        sorted(items, key=lambda i: (i.start, i.filler)), campaigns, block_of, unscheduled, stats
    )


def replan(
    current: list[Placed],
    campaigns: list[Campaign],
    block_of: dict[str, int],
    now: int,
    level_now: float,
    supply: list[Supply],
    caps: dict[str, int],
    p: Params,
    pull_candidates: int = 12,
) -> tuple[Solution, list[Placed]]:
    """Case 2 & 3: susun ulang sisa blok berjalan dengan perubahan sekecil mungkin.

    Dibekukan keras: potongan yang sudah jalan atau tangki simpannya sudah diisi (thermizer
    sudah menarik susu). Yang mulai < `freeze_min` lagi tapi tangkinya belum diisi hanya boleh
    bergeser kalau terpaksa (penalti geser 20×), mis. susunya tidak datang.
    Bebas: sisa potongan blok ini (wajib, dijaga jam lamanya lewat penalti geser) + potongan
    awal blok berikutnya sebagai kandidat dimajukan (hanya di blok 1).
    `caps`: pack maksimal per SKU di blok ini (target baru setelah keputusan susu kurang).
    Mengembalikan (solusi blok ini, potongan blok berikutnya yang tidak berubah).
    """
    block = 1 if now < p.block1_min else 2
    block_end = p.block1_min if block == 1 else p.week_min
    mine = [i for i in current if block_of.get(i.chunk.key, 1) == block]
    later = [i for i in current if block_of.get(i.chunk.key, 1) > block]
    frozen = [i for i in mine if i.start < now or i.th_start < now]
    free = sorted((i for i in mine if i not in frozen), key=lambda i: i.start)
    room: dict[str, int] = defaultdict(int)
    for sku, cap in caps.items():
        room[sku] = cap
    for i in frozen:
        room[i.chunk.sku_id] -= i.chunk.packs
    chunks: list[Chunk] = []
    for i in free:
        if room[i.chunk.sku_id] >= i.chunk.packs:
            chunks.append(i.chunk)
            room[i.chunk.sku_id] -= i.chunk.packs
    pulled: list[Placed] = []
    if block == 1:
        for i in sorted(later, key=lambda i: i.start)[:pull_candidates]:
            chunks.append(replace(i.chunk, kind="maju"))
            pulled.append(i)
    fixed_ids = {i.campaign for i in frozen}
    pb = Problem(
        chunks=_reorder(chunks),
        horizon=block_end,
        t0=now,
        level0=level_now,
        supply=[s for s in supply if now <= s.at_min < block_end],
        params=p,
        fixed=frozen,
        fixed_campaigns=[c for c in campaigns if c.id in fixed_ids],
        line_free={ln: now for ln in LINES},
        filler_free={},
        soft_frozen={i.chunk.key for i in free if i.start < now + p.freeze_min},
    )
    _follow(pb, free, campaigns, frozen_ids=fixed_ids)
    pb.params = replace(p, dev_weight=50, campaign_weight=20_000)
    sol = solve(pb)
    placed = {i.chunk.key for i in sol.items}
    untouched = [i for i in later if i.chunk.key not in placed]
    return sol, untouched


def _follow(
    pb: Problem, old: list[Placed], campaigns: list[Campaign], frozen_ids: set[int]
) -> None:
    """Isi petunjuk susun ulang: urutan kampanye lama, jam & filler lama, slot cukup."""
    keys = {c.key for c in pb.chunks}
    by_campaign: dict[int, list[Placed]] = defaultdict(list)
    for i in old:
        if i.chunk.key in keys:
            by_campaign[i.campaign].append(i)
    camp = {c.id: c for c in campaigns}
    count: dict[tuple[str, str], int] = defaultdict(int)
    for cid, its in sorted(by_campaign.items(), key=lambda kv: min(i.start for i in kv[1])):
        c = camp.get(cid)
        line, liquid = (c.line, c.liquid) if c else (its[0].chunk.line, its[0].chunk.liquid)
        fixed_id = cid if cid in frozen_ids else None
        pb.campaign_plan.append(
            (line, liquid, [i.chunk.key for i in sorted(its, key=lambda i: i.start)], fixed_id)
        )
        if fixed_id is None:
            count[(line, liquid)] += 1
    pb.old_start.update({i.chunk.key: i.start for i in old if i.chunk.key in keys})
    pb.old_filler.update({i.chunk.key: i.filler for i in old if i.chunk.key in keys})
    pb.min_slots.update({g: n + 2 for g, n in count.items()})
    # Nomor urut tetap mengikuti rencana lama (lalu potongan baru), supaya jadwal awal yang
    # mengikuti kampanye lama tetap sah menurut aturan urutan di model.
    seq = [k for _, _, ks, _ in pb.campaign_plan for k in ks]
    rank = {k: i for i, k in enumerate(seq)}
    ordered = sorted(pb.chunks, key=lambda x: (x.group, rank.get(x.key, len(seq) + x.order)))
    pos: dict[tuple[str, str], int] = defaultdict(int)
    renum: list[Chunk] = []
    for ch in ordered:
        renum.append(replace(ch, order=pos[ch.group]))
        pos[ch.group] += 1
    pb.chunks = renum


def _unique(chunks: list[Chunk], taken: set[str]) -> list[Chunk]:
    """Kunci potongan harus unik seminggu: potongan blok 2 yang sudah dimajukan ke blok 1
    memakai kunci `B2:…` yang bisa sama dengan potongan baru hasil pecah ulang sisa target."""
    out: list[Chunk] = []
    used = set(taken)
    for c in chunks:
        key, n = c.key, 1
        while key in used:
            key, n = f"{c.key}#{n}", n + 1
        used.add(key)
        out.append(c if key == c.key else replace(c, key=key))
    return out


def _reorder(chunks: list[Chunk]) -> list[Chunk]:
    """Nomor urut baru di dalam grup mengikuti urutan lama (wajib dulu, lalu kandidat maju)."""
    out: list[Chunk] = []
    for _, cs in groups_of([replace(c, order=n) for n, c in enumerate(chunks)]).items():
        for i, c in enumerate(cs):
            out.append(replace(c, order=i))
    return out
