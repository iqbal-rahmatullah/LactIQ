"""Pemeriksa jadwal yang terpisah dari model: dipakai test, backtest, dan evaluasi.

`violations` = aturan yang dijaga model (hasilnya harus kosong). `physical_checks` = batas fisik
yang BELUM dimodelkan (isi & umur susu di tangki mentah), supaya penyederhanaan terlihat angkanya.
"""

from collections import defaultdict, deque
from typing import Any

from app.solver.data import Block, Campaign, Params, Placed, Supply
from app.solver.master import (
    CHANGE_VARIANT_MIN,
    FILLER_LINE,
    LINES,
    SFP_CIP_MIN,
    SFP_TANKS,
    STARTUP_MIN,
    eligible_fillers,
)
from app.solver.metrics import milk_low_from
from app.solver.tanks import assign_tanks
from app.solver.timing import blend_min, change_min, filler_min, thermizer_min

RAW_TANK_L = 80_000 + 70_000 + 60_000  # RMT-01..03 (asset_configuration.csv)
RAW_HOLD_MIN = 12 * 60  # batas diam tangki mentah RMT-01/02 (RMT-03: 10 jam)


def paused_items(items: list[Placed], blocks: list[Block], p: Params) -> set[str]:
    """Potongan yang dijeda karena asetnya berhenti saat sedang jalan (lama isi bertambah)."""
    out: set[str] = set()
    for i in items:
        if i.end - i.start <= filler_min(i.chunk, i.filler, p):
            continue
        for b in blocks:
            hits = b.resource == i.filler or b.resource == FILLER_LINE[i.filler]
            if hits and i.start < b.start < i.end:
                out.add(i.chunk.key)
    return out


def violations(
    items: list[Placed],
    campaigns: list[Campaign],
    supply: list[Supply],
    stock: float,
    p: Params,
    start: int = 0,
    blocks: list[Block] | None = None,
) -> list[str]:
    """Daftar pelanggaran aturan model. Susu dihitung dari menit `start` dengan isi `stock`.

    `blocks` = aset berhenti: tidak boleh ada potongan yang mulai di aset itu selama berhenti.
    Potongan yang sedang jalan saat aset berhenti boleh lebih lama (dijeda) dan tidak dihitung
    melanggar batas diam (risikonya dilaporkan terpisah lewat `paused_items`).
    """
    out: list[str] = []
    blocks = blocks or []
    camp = {c.id: c for c in campaigns}
    paused = paused_items(items, blocks, p)
    for i in items:
        c, k = i.chunk, i.chunk.key
        if i.filler not in eligible_fillers(c.sku_id) or FILLER_LINE[i.filler] != c.line:
            out.append(f"{k}: filler {i.filler} tidak boleh")
        if k not in paused and i.end - i.start != filler_min(c, i.filler, p):
            out.append(f"{k}: lama isi salah")
        if c.prep is None and i.th_end - i.th_start != thermizer_min(c):
            out.append(f"{k}: lama thermizer salah")
        if k not in paused and i.end - i.th_start > p.sfp_hold_min:
            out.append(f"{k}: diam di tangki simpan {i.end - i.th_start} mnt")
        ready = i.th_end
        if c.prep is not None:  # sudah di tangki sebelum susun ulang
            ready = c.prep[3] if c.prep[3] is not None else c.prep[1]
        elif blend_min(c, p):
            if i.blend_start is None or i.blend_end is None or i.blend_start < i.th_end:
                out.append(f"{k}: premix tidak sesuai urutan")
            else:
                ready = i.blend_end
        if ready + p.lag_min > i.start:
            out.append(f"{k}: filler mulai sebelum produk siap")
        cp = camp.get(i.campaign)
        if cp is None or (cp.line, cp.liquid) != c.group:
            out.append(f"{k}: kampanye tidak cocok")
        elif not (cp.start + STARTUP_MIN <= i.start and i.end <= cp.end):
            out.append(f"{k}: di luar jam kampanye (termasuk langkah awal {STARTUP_MIN} mnt)")
    out += _filler_order(items)
    out += _queues(items)
    out += _campaign_rules(items, campaigns, p, paused)
    out += _idle(items, p)
    out += _flavors(items)
    out += _aseptic_out(items)
    out += _blocked(items, campaigns, blocks, paused)
    if milk_low_from(items, supply, start, stock) < 0:
        out.append("susu di tangki mentah minus")
    sfp = [(i.th_start, i.end + SFP_CIP_MIN) for i in items]
    sfp += [(b.start, b.end) for b in blocks if b.resource.startswith("SFP-")]
    if _max_concurrent(sfp) > len(SFP_TANKS):
        out.append("tangki simpan terpakai > 15")
    clash = tank_clashes(items, blocks)
    if clash:
        out.append(f"{clash} potongan tidak dapat tangki simpan yang bebas")
    return out


def _idle(items: list[Placed], p: Params) -> list[str]:
    """Jalur tidak menganggur > `idle_max_min` di dalam kampanye (aseptic tank kosong = CIP)."""
    out: list[str] = []
    by_campaign: dict[int, list[Placed]] = defaultdict(list)
    for i in items:
        by_campaign[i.campaign].append(i)
    for cid, its in by_campaign.items():
        its.sort(key=lambda i: i.start)
        reach, last = its[0].end, its[0].chunk.liquid
        for i in its[1:]:
            allow = p.idle_max_min + (CHANGE_VARIANT_MIN if i.chunk.liquid != last else 0)
            if i.start - reach > allow:
                out.append(f"kampanye {cid}: jalur menganggur {i.start - reach} mnt (wajib CIP)")
            reach, last = max(reach, i.end), i.chunk.liquid
    return out


def _flavors(items: list[Placed]) -> list[str]:
    """Dalam satu kampanye: Full Cream lalu paling banyak satu rasa; pindah rasa serentak di
    kedua filler dengan jeda ganti varian 45 mnt (aseptic tank hanya berisi satu produk)."""
    out: list[str] = []
    by_campaign: dict[int, list[Placed]] = defaultdict(list)
    for i in items:
        by_campaign[i.campaign].append(i)
    for cid, its in by_campaign.items():
        its.sort(key=lambda i: i.start)
        flavors = {i.chunk.flavor for i in its}
        if {"CH", "ST"} <= flavors:
            out.append(f"kampanye {cid}: Cokelat dan Stroberi tanpa CIP")
        seen_flav = False
        for i in its:
            if i.chunk.flavored:
                seen_flav = True
            elif seen_flav:
                out.append(f"kampanye {cid}: kembali ke {i.chunk.liquid} tanpa CIP")
        liquids = list(dict.fromkeys(i.chunk.liquid for i in its))
        for a, b in zip(liquids, liquids[1:], strict=False):
            end_a = max(i.end for i in its if i.chunk.liquid == a)
            start_b = min(i.start for i in its if i.chunk.liquid == b)
            if start_b < end_a + CHANGE_VARIANT_MIN:
                out.append(f"kampanye {cid}: {b} mulai sebelum {a} selesai + ganti varian")
    return out


def _blocked(
    items: list[Placed], campaigns: list[Campaign], blocks: list[Block], paused: set[str]
) -> list[str]:
    """Tidak ada potongan yang mulai di aset yang sedang berhenti."""
    out: list[str] = []
    for b in blocks:
        if b.resource in FILLER_LINE or b.resource in LINES:
            line_stop = b.resource in LINES
            fillers = LINES[b.resource].fillers if line_stop else (b.resource,)
            restart = b.end + (LINES[b.resource].cip_min if line_stop else 0)
            for i in items:
                if i.filler in fillers and b.start <= i.start < restart:
                    out.append(
                        f"{i.chunk.key}: mulai di {i.filler} saat {b.asset or b.resource} berhenti"
                    )
            if line_stop:
                keys = {i.chunk.key: i.campaign for i in items}
                with_pause = {keys[k] for k in paused if k in keys}
                for c in campaigns:
                    spans = c.start < restart and b.start < c.end
                    if c.line == b.resource and c.id not in with_pause and spans:
                        out.append(f"kampanye {c.id} menembus {b.asset or b.resource} berhenti")
        elif b.resource == "TH":
            for i in items:
                if i.chunk.prep is None and b.start <= i.th_start < b.end:
                    out.append(f"{i.chunk.key}: thermizer dipakai saat berhenti")
    return out


def _filler_order(items: list[Placed]) -> list[str]:
    """1 filler 1 potongan sekali waktu; di kampanye sama ada jeda ganti ukuran/market."""
    out: list[str] = []
    by_filler: dict[str, list[Placed]] = defaultdict(list)
    for i in items:
        by_filler[i.filler].append(i)
    for f, its in by_filler.items():
        its.sort(key=lambda i: i.start)
        for a, b in zip(its, its[1:], strict=False):
            gap = change_min(a.chunk, b.chunk) if a.campaign == b.campaign else 0
            if b.start < a.end + gap:
                out.append(f"{f}: {b.chunk.key} mulai sebelum {a.chunk.key} selesai + {gap} mnt")
    return out


def _queues(items: list[Placed]) -> list[str]:
    """Thermizer & premix masing-masing satu antrean."""
    out: list[str] = []
    th = sorted(items, key=lambda i: i.th_start)
    for a, b in zip(th, th[1:], strict=False):
        if a.th_end > b.th_start:
            out.append(f"thermizer bentrok: {a.chunk.key} & {b.chunk.key}")
    bl = sorted((i for i in items if i.blend_start is not None), key=lambda i: i.blend_start or 0)
    for a, b in zip(bl, bl[1:], strict=False):
        if (a.blend_end or 0) > (b.blend_start or 0):
            out.append(f"premix bentrok: {a.chunk.key} & {b.chunk.key}")
    return out


def _campaign_rules(
    items: list[Placed], campaigns: list[Campaign], p: Params, paused: set[str]
) -> list[str]:
    out: list[str] = []
    used = {i.campaign for i in items}
    stretched = {i.campaign for i in items if i.chunk.key in paused}
    by_line: dict[str, list[Campaign]] = defaultdict(list)
    for c in campaigns:
        if c.id not in used:
            out.append(f"kampanye {c.id} kosong (CIP tanpa produksi)")
        if c.id not in stretched and c.end - c.start > p.max_campaign_min:
            out.append(f"kampanye {c.id} {c.end - c.start} mnt > batas {p.max_campaign_min}")
        if c.cip_end - c.end != LINES[c.line].cip_min:
            out.append(f"kampanye {c.id}: lama CIP salah")
        by_line[c.line].append(c)
    for line, cs in by_line.items():  # CIP sterilizer & aseptic tank di antara kampanye
        cs.sort(key=lambda c: c.start)
        for a, b in zip(cs, cs[1:], strict=False):
            if a.cip_end > b.start:
                out.append(f"{line}: kampanye {b.id} mulai sebelum CIP kampanye {a.id} selesai")
    return out


def _aseptic_out(items: list[Placed]) -> list[str]:
    """Total aliran ke 2 filler ≤ laju keluar aseptic tank jalurnya."""
    out: list[str] = []
    for line, peak in aseptic_peak_lph(items).items():
        if peak > LINES[line].aseptic_out_lph + 1:
            out.append(f"{line}: aliran filler {peak:.0f} L/jam > keluar aseptic tank")
    return out


def aseptic_peak_lph(items: list[Placed]) -> dict[str, float]:
    """Aliran tertinggi dari aseptic tank ke filler per jalur (L/jam)."""
    delta: dict[str, dict[int, float]] = defaultdict(lambda: defaultdict(float))
    for i in items:
        lph = i.chunk.liters / max(1, i.end - i.start) * 60
        delta[i.chunk.line][i.start] += lph
        delta[i.chunk.line][i.end] -= lph
    peaks: dict[str, float] = {}
    for line, d in delta.items():
        level = peak = 0.0
        for t in sorted(d):
            level += d[t]
            peak = max(peak, level)
        peaks[line] = round(peak, 1)
    return peaks


def _max_concurrent(intervals: Any) -> int:
    """Jumlah selang [mulai, selesai) yang bertumpuk paling banyak."""
    ev: list[tuple[int, int]] = []
    for s, e in intervals:
        ev += [(s, 1), (e, -1)]
    level = peak = 0
    for _, d in sorted(ev):  # -1 sebelum +1 di menit sama
        level += d
        peak = max(peak, level)
    return peak


def tank_clashes(items: list[Placed], blocks: list[Block] | None = None) -> int:
    """Potongan yang tangki simpannya masih terisi/CIP, sedang berhenti, atau tidak cocok."""
    down = [(b.resource, b.start, b.end) for b in blocks or [] if b.resource.startswith("SFP-")]
    tank = assign_tanks(items, down)
    spec = {t.id: t for t in SFP_TANKS}
    by_tank: dict[str, list[Placed]] = defaultdict(list)
    bad = 0
    for i in items:
        t = spec[tank[i.chunk.key]]
        if t.capacity_l < i.chunk.liters or (i.chunk.flavor == "SK" and not t.skim_ok):
            bad += 1
        by_tank[t.id].append(i)
    for tid, its in by_tank.items():
        its.sort(key=lambda i: i.th_start)
        for r, b0, b1 in down:  # tangki berhenti: tidak boleh diisi selama berhenti
            if r == tid:
                bad += sum(1 for i in its if b0 <= i.th_start < b1)
        bad += sum(
            1 for a, b in zip(its, its[1:], strict=False) if a.end + SFP_CIP_MIN > b.th_start
        )
    return bad


def physical_checks(
    items: list[Placed], supply: list[Supply], stock: float, start: int = 0
) -> dict[str, float]:
    """Batas fisik yang belum dimodelkan: isi tangki susu mentah dan umur susu sebelum thermizer.

    Susu ditarik FIFO; stok awal dianggap masuk di menit `start` (umur sebenarnya tidak tercatat).
    """
    ev: list[tuple[int, int, float]] = [(start, 0, stock)] if stock > 0 else []
    ev += [(s.at_min, 0, s.liters) for s in supply if s.at_min >= start and s.liters > 0]
    ev += [(i.th_start, 1, i.chunk.milk_l) for i in items if i.th_start >= start]
    ev.sort()
    fifo: deque[list[float]] = deque()
    level = peak = 0.0
    over_from: int | None = None
    over_min = 0
    oldest = 0.0
    aged_l = 0.0
    for t, kind, liters in ev:
        if kind == 0:
            fifo.append([float(t), liters])
            level += liters
        else:
            level -= liters
            need = liters
            while need > 1e-6 and fifo:
                head = fifo[0]
                take = min(need, head[1])
                age = t - head[0]
                oldest = max(oldest, age)
                if age > RAW_HOLD_MIN:
                    aged_l += take
                head[1] -= take
                need -= take
                if head[1] <= 1e-6:
                    fifo.popleft()
        peak = max(peak, level)
        if level > RAW_TANK_L and over_from is None:
            over_from = t
        elif level <= RAW_TANK_L and over_from is not None:
            over_min += t - over_from
            over_from = None
    if over_from is not None and ev:
        over_min += ev[-1][0] - over_from
    return {
        "susu_mentah_puncak_l": round(peak),
        "kapasitas_tangki_mentah_l": RAW_TANK_L,
        "jam_di_atas_kapasitas_mentah": round(over_min / 60, 1),
        "umur_susu_mentah_maks_jam": round(oldest / 60, 1),
        "susu_diam_lebih_12_jam_l": round(aged_l),
    }
