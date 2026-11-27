"""Pemeriksa jadwal yang terpisah dari model: dipakai test, backtest, dan evaluasi.

`violations` = aturan yang dijaga model (hasilnya harus kosong). `physical_checks` = batas fisik
yang BELUM dimodelkan (isi & umur susu di tangki mentah), supaya penyederhanaan terlihat angkanya.
"""

from collections import defaultdict, deque
from typing import Any

from app.solver.data import Campaign, Params, Placed, Supply
from app.solver.master import (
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


def violations(
    items: list[Placed],
    campaigns: list[Campaign],
    supply: list[Supply],
    stock: float,
    p: Params,
    start: int = 0,
) -> list[str]:
    """Daftar pelanggaran aturan model. Susu dihitung dari menit `start` dengan isi `stock`."""
    out: list[str] = []
    camp = {c.id: c for c in campaigns}
    for i in items:
        c, k = i.chunk, i.chunk.key
        if i.filler not in eligible_fillers(c.sku_id) or FILLER_LINE[i.filler] != c.line:
            out.append(f"{k}: filler {i.filler} tidak boleh")
        if i.end - i.start != filler_min(c, i.filler, p):
            out.append(f"{k}: lama isi salah")
        if i.th_end - i.th_start != thermizer_min(c):
            out.append(f"{k}: lama thermizer salah")
        if i.end - i.th_start > p.sfp_hold_min:
            out.append(f"{k}: diam di tangki simpan {i.end - i.th_start} mnt")
        ready = i.th_end
        if blend_min(c, p):
            if i.blend_start is None or i.blend_end is None or i.blend_start < i.th_end:
                out.append(f"{k}: premix tidak sesuai urutan")
            else:
                ready = i.blend_end
        if ready + p.lag_min > i.start:
            out.append(f"{k}: filler mulai sebelum produk siap")
        cp = camp.get(i.campaign)
        if cp is None or (cp.line, cp.liquid) != (c.line, c.liquid):
            out.append(f"{k}: kampanye tidak cocok")
        elif not (cp.start + STARTUP_MIN <= i.start and i.end <= cp.end):
            out.append(f"{k}: di luar jam kampanye (termasuk langkah awal {STARTUP_MIN} mnt)")
    out += _filler_order(items)
    out += _queues(items)
    out += _campaign_rules(items, campaigns, p)
    out += _aseptic_out(items)
    if milk_low_from(items, supply, start, stock) < 0:
        out.append("susu di tangki mentah minus")
    if _max_concurrent((i.th_start, i.end + SFP_CIP_MIN) for i in items) > len(SFP_TANKS):
        out.append("tangki simpan terpakai > 15")
    clash = tank_clashes(items)
    if clash:
        out.append(f"{clash} potongan tidak dapat tangki simpan yang bebas")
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


def _campaign_rules(items: list[Placed], campaigns: list[Campaign], p: Params) -> list[str]:
    out: list[str] = []
    used = {i.campaign for i in items}
    by_line: dict[str, list[Campaign]] = defaultdict(list)
    for c in campaigns:
        if c.id not in used:
            out.append(f"kampanye {c.id} kosong (CIP tanpa produksi)")
        if c.end - c.start > p.max_campaign_min:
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


def tank_clashes(items: list[Placed]) -> int:
    """Potongan yang tangki simpannya masih terisi/CIP atau tidak cocok (Skim, kapasitas)."""
    tank = assign_tanks(items)
    spec = {t.id: t for t in SFP_TANKS}
    by_tank: dict[str, list[Placed]] = defaultdict(list)
    bad = 0
    for i in items:
        t = spec[tank[i.chunk.key]]
        if t.capacity_l < i.chunk.liters or (i.chunk.flavor == "SK" and not t.skim_ok):
            bad += 1
        by_tank[t.id].append(i)
    for its in by_tank.values():
        its.sort(key=lambda i: i.th_start)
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
