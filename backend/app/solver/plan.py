"""Rencana satu minggu (case 1) dan susun ulang (case 2 & 3) di atas `engine.solve`.

Minggu = blok 1 (Min 06:00–Rab 06:00, dikunci Sabtu) + blok 2 (Rab–Min, disusun ulang Selasa).
Blok 1 berisi potongan wajib (lantai lunak) + kandidat boleh maju; blok 2 = sisa minggu itu.
"""

from collections import defaultdict
from collections.abc import Callable
from dataclasses import dataclass, field, replace

from app.solver.data import (
    Block,
    Campaign,
    Chunk,
    Demand,
    Params,
    Placed,
    Problem,
    Solution,
    Supply,
)
from app.solver.engine import solve, solve_greedy
from app.solver.master import (
    FILLER_LINE,
    FILLER_SPEED,
    LINES,
    SFP_CIP_MIN,
    SFP_TANKS,
    STARTUP_MIN,
    eligible_fillers,
)
from app.solver.metrics import milk_low_from
from app.solver.split import make_chunks
from app.solver.timing import groups_of, sequence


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
    blocks: list[Block] | None = None,
) -> Solution:
    """Blok 2 = sisa target setelah blok 1. `old` (saat usulan) = rencana blok 2 lama: jadwal
    awal mengikuti kampanye lamanya dan jam lama dijaga lewat penalti geser.

    Pengaman: kalau blok 1 berubah, mengikuti rencana lama bisa jauh lebih buruk (evaluasi
    downtime: −182 rb pack). Blok 2 masih rencana (disusun ulang Selasa), jadi jadwal awal dari
    nol (±1 dtk) ikut dihitung dan yang pack-nya lebih banyak dipakai."""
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
    chunks = sequence(
        _unique(
            make_chunks(rest, p.chunk_l, split_floor=False, prefix="B2:", max_min=p.chunk_max_min),
            {i.chunk.key for i in block1},
        )
    )

    def problem() -> Problem:
        return Problem(
            chunks=list(chunks),
            horizon=h,
            t0=t0,
            level0=level_after(stock, supply, block1, t0),
            supply=[s for s in supply if t0 <= s.at_min < h],
            params=p,
            fixed=crossing,
            line_free=dict(line_free),
            filler_free=dict(filler_free),
            blocked=list(blocks or []),
        )

    pb = problem()
    if old is not None:
        _follow(pb, old[0], old[1], frozen_ids=set())
        pb.params = replace(p, dev_weight=50, campaign_weight=20_000)
    sol = (solver or solve)(pb)
    if old is not None:
        fresh = solve_greedy(problem())
        if sum(i.chunk.packs for i in fresh.items) > sum(i.chunk.packs for i in sol.items):
            fresh.stats["pengaman"] = {
                "dipakai": "blok 2 dari nol (lebih banyak pack)",
                "ikut_rencana_lama_pack": sum(i.chunk.packs for i in sol.items),
                "ikut_rencana_lama": sol.stats,
            }
            sol = fresh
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
    blocks: list[Block] | None = None,
) -> WeekPlan:
    """Case 1. `locked_block1` diisi saat generate ulang Selasa (blok 1 sudah dikunci).
    `blocks` = aset berhenti yang sudah diketahui (mis. perbaikan terjadwal).

    Pengaman: blok 1 dioptimasi tanpa melihat blok 2, jadi hasil seminggu bisa kalah dari jadwal
    awal saja (backtest Okt: 98,99% vs 100%). Jadwal awal 7 hari (±2 detik) ikut dihitung; yang
    pack-nya lebih banyak (lalu kampanye lebih sedikit) dipakai.
    """
    wp = _plan_week(demands, supply, stock, p, locked_block1, None, blocks)
    if locked_block1 is not None:  # hanya blok 2: solve() sudah menjamin ≥ jadwal awal
        return wp
    gw = _plan_week(demands, supply, stock, p, None, solve_greedy, blocks)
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
    blocks: list[Block] | None = None,
) -> bool:
    """Usulan tidak boleh lebih buruk dari jadwal lama yang masih sah dengan data terbaru.

    Mis. truk lebih awal atau mesin jalan lagi lebih cepat: jadwal lama tetap sah; kalau susunan
    baru (batas waktu solver) malah lebih sedikit pack seminggu, jadwal lama dipertahankan.
    Jadwal lama tidak sah kalau susu jadi minus atau memakai aset yang sedang berhenti.
    """
    if raw_level < 0 or milk_low_from(old_items, supply, now, raw_level) < 0:
        return False
    if _uses_stopped(old_items, blocks or [], now):
        return False
    return sum(i.chunk.packs for i in new_items) < sum(i.chunk.packs for i in old_items)


def _uses_stopped(items: list[Placed], blocks: list[Block], now: int) -> bool:
    """Ada potongan (yang belum selesai) memakai aset saat aset itu berhenti."""
    for b in blocks:
        if b.end <= now:
            continue
        if b.resource in FILLER_LINE or b.resource in LINES:
            line_stop = b.resource in LINES
            fillers = LINES[b.resource].fillers if line_stop else (b.resource,)
            restart = b.end + (LINES[b.resource].cip_min if line_stop else 0)
            if any(i.filler in fillers and i.start < restart and b.start < i.end for i in items):
                return True
        elif b.resource == "TH" and any(
            i.th_start < b.end and b.start < i.th_end and i.th_start >= b.start for i in items
        ):
            return True
    return False


def _plan_week(
    demands: list[Demand],
    supply: list[Supply],
    stock: float,
    p: Params,
    locked_block1: tuple[list[Placed], list[Campaign]] | None,
    solver: Callable[[Problem], Solution] | None,
    blocks: list[Block] | None = None,
) -> WeekPlan:
    stats: dict[str, object] = {}
    if locked_block1 is None:
        chunks = sequence(
            cap_maju(
                make_chunks(demands, p.chunk_l, split_floor=True, max_min=p.chunk_max_min),
                p,
                p.block1_min,
            )
        )
        pb1 = Problem(
            chunks=chunks,
            horizon=p.block1_min,
            t0=0,
            level0=stock,
            supply=[replace(s, at_min=max(0, s.at_min)) for s in supply if s.at_min < p.block1_min],
            params=p,
            blocked=list(blocks or []),
        )
        sol1 = (solver or solve)(pb1)
        b1_items, b1_campaigns = sol1.items, sol1.campaigns
        stats["blok1"] = sol1.stats
    else:
        b1_items, b1_campaigns = locked_block1
        stats["blok1"] = {"metode": "dikunci"}
    sol2 = plan_block2(
        demands, supply, stock, p, b1_items, b1_campaigns, solver=solver, blocks=blocks
    )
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
    blocks: list[Block] | None = None,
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
    released: list[Placed] = []
    eff_blocks: list[Block] = []
    if blocks:
        frozen, released, eff_blocks, campaigns = apply_blocks(frozen, campaigns, blocks, now)
    room: dict[str, int] = defaultdict(int)
    for sku, cap in caps.items():
        room[sku] = cap
    for i in frozen:
        room[i.chunk.sku_id] -= i.chunk.packs
    chunks: list[Chunk] = []
    for i in released:  # produk sudah di tangki simpan: selalu ikut dijadwalkan
        chunks.append(prepped(i))
        room[i.chunk.sku_id] -= i.chunk.packs
    for i in free:
        if room[i.chunk.sku_id] >= i.chunk.packs:
            chunks.append(i.chunk)
            room[i.chunk.sku_id] -= i.chunk.packs
    pulled: list[Placed] = []
    if block == 1:
        for i in sorted(later, key=lambda i: i.start)[:pull_candidates]:
            chunks.append(replace(i.chunk, kind="maju"))
            pulled.append(i)
    old_at = {i.chunk.key: i.start for i in free + released}
    chunks += line_alternatives(chunks, list(blocks or []), old_at)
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
        blocked=eff_blocks,
    )
    _follow(pb, sorted(free + released, key=lambda i: i.start), campaigns, frozen_ids=fixed_ids)
    pb.params = replace(p, dev_weight=50, campaign_weight=20_000)
    sol = solve(pb)
    placed = {i.chunk.key for i in sol.items}
    untouched = [i for i in later if i.chunk.key not in placed]
    return sol, untouched


ALT_WINDOW_MIN = 4 * 60  # potongan yang rencananya mulai sampai 4 jam setelah jalur jalan lagi


def line_alternatives(
    chunks: list[Chunk], blocks: list[Block], old_start: dict[str, int]
) -> list[Chunk]:
    """Jalur berhenti → potongan jalur itu yang terdampak diberi alternatif di jalur lain yang
    boleh untuk SKU-nya (mis. ESL J1 → J2). Model memilih: tetap (mundur) atau pindah jalur."""
    out: list[Chunk] = []
    for blk in blocks:
        if blk.resource not in LINES:
            continue
        restart = blk.end + LINES[blk.resource].cip_min
        for c in chunks:
            if c.line != blk.resource or c.alt_of is not None:
                continue
            if old_start.get(c.key, blk.start) >= restart + ALT_WINDOW_MIN:
                continue
            for line in LINES:
                fillers = tuple(f for f in eligible_fillers(c.sku_id) if FILLER_LINE[f] == line)
                if line != c.line and fillers:
                    out.append(
                        replace(c, key=f"{c.key}@{line}", line=line, fillers=fillers, alt_of=c.key)
                    )
    return out


def prepped(i: Placed) -> Chunk:
    """Potongan beku yang dilepas: produk sudah di tangki simpan. Susunya tetap tercatat terpakai
    di jam thermizer aslinya (neraca susu), tetapi tidak ditarik lagi oleh model/jadwal awal."""
    return replace(i.chunk, prep=(i.th_start, i.th_end, i.blend_start, i.blend_end))


def apply_blocks(
    frozen: list[Placed], campaigns: list[Campaign], blocks: list[Block], now: int
) -> tuple[list[Placed], list[Placed], list[Block], list[Campaign]]:
    """Downtime pada jadwal berjalan → (beku, dilepas, blok untuk model, kampanye).

    - Potongan yang sedang jalan di aset yang berhenti **dijeda (mundur)**: selesai bertambah
      selama berhenti (+ CIP kalau sterilizer/aseptic tank). Bloknya terserap potongan itu; filler
      lain di jalur yang sama tetap tidak boleh mulai selama berhenti.
    - Potongan beku yang belum mulai (tangki sudah terisi) di aset yang berhenti **dilepas**: boleh
      pindah filler/jalur yang boleh untuk SKU-nya atau mundur, dalam batas diam tangki simpan.
    - Thermizer: mulai berhenti setelah isian yang sedang berjalan selesai. Tangki simpan: mulai
      saat jumlah tangki terisi memungkinkan (satu tangki keluar dari pemakaian).
    """
    items = list(frozen)
    released: list[Placed] = []
    out: list[Block] = []
    camp = {c.id: c for c in campaigns}
    for blk in sorted(blocks, key=lambda b: b.start):
        if blk.end <= now:
            continue
        if blk.resource in FILLER_LINE or blk.resource in LINES:
            line_stop = blk.resource in LINES
            fillers = LINES[blk.resource].fillers if line_stop else (blk.resource,)
            restart = blk.end + (LINES[blk.resource].cip_min if line_stop else 0)
            paused: set[str] = set()
            kept: list[Placed] = []
            for i in items:
                if i.filler not in fillers or i.end <= blk.start:
                    kept.append(i)
                elif i.start < blk.start:  # sedang jalan → dijeda
                    kept.append(replace(i, end=i.end + restart - blk.start))
                    paused.add(i.filler)
                else:  # belum mulai saat berhenti → dilepas (kampanye lamanya ditutup)
                    released.append(i)
            items = kept
            if not paused:
                out.append(blk)
            else:  # terserap; filler lain jalur ini menunggu sampai jalan lagi
                for f in fillers:
                    if f not in paused:
                        out.append(Block(f, blk.start, restart, blk.asset))
        elif blk.resource == "TH":
            busy = [i.th_end for i in items + released if i.th_start <= blk.start < i.th_end]
            start = max([blk.start, *busy])
            if start < blk.end:
                out.append(replace(blk, start=start))
        elif blk.resource.startswith("SFP-"):
            ends = sorted(i.end + SFP_CIP_MIN for i in items + released)
            start = blk.start
            # tangki terisi (beku) hanya berkurang setelah sekarang: cari saat ada yang kosong
            while start < blk.end and sum(1 for e in ends if e > start) >= len(SFP_TANKS):
                start = min(e for e in ends if e > start)
            if start < blk.end:
                out.append(replace(blk, start=start))
    for _ in range(2):  # 2×: pelepasan bisa memendekkan kampanye lagi
        last_end: dict[int, int] = defaultdict(int)  # jam selesai kampanye = potongan bekunya
        first: dict[int, int] = {}
        for i in items:
            last_end[i.campaign] = max(last_end[i.campaign], i.end)
            first[i.campaign] = min(first.get(i.campaign, i.start), i.start)
        for cid, end in last_end.items():
            c = camp[cid]
            if end != c.end:
                camp[cid] = replace(c, end=end, cip_end=end + (c.cip_end - c.end))
        # Kampanye yang memanjang karena dijeda: kampanye beku berikutnya di jalur yang sama yang
        # belum mulai dan tertabrak CIP-nya ikut dilepas (boleh mundur / pindah).
        hit = {
            b
            for b in last_end
            for a in last_end
            if a != b
            and camp[a].line == camp[b].line
            and first[a] < first[b] < camp[a].cip_end + STARTUP_MIN
        }
        late = [i for i in items if i.campaign in hit and i.start >= now]
        if not late:
            break
        items = [i for i in items if i not in late]
        released += late
    return items, released, out, [camp[c.id] for c in campaigns]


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
        line, liquid = (c.line, c.liquid) if c else its[0].chunk.group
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
