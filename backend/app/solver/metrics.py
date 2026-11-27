"""Ukuran pembanding jadwal: pack, CIP per jenis mesin, ganti produk, pemakaian mesin, susu."""

from collections import defaultdict
from typing import Any

from app.solver.data import Block, Campaign, Placed, Supply
from app.solver.master import CHANGE_VARIANT_MIN, FILLER_CIP_MIN, LINES, SFP_CIP_MIN, SFP_TANKS
from app.solver.timing import change_min


def milk_low_from(items: list[Placed], supply: list[Supply], start: int, level0: float) -> float:
    """Susu terendah di tangki mentah sejak menit `start` (kejadian di menit sama dijumlah)."""
    delta: dict[int, float] = defaultdict(float)
    delta[start] += level0
    for s in supply:
        if s.at_min >= start:
            delta[s.at_min] += s.liters
    for i in items:
        if i.th_start >= start:
            delta[i.th_start] -= i.chunk.milk_l
    level, low = 0.0, float("inf")
    for t in sorted(delta):
        level += delta[t]
        low = min(low, level)
    return round(low, 0)


def kpis(
    items: list[Placed],
    campaigns: list[Campaign],
    targets: dict[str, int],
    supply: list[Supply],
    stock: float,
    horizon: tuple[int, int],
    blocks: list[Block] | None = None,
) -> dict[str, Any]:
    """Angka pembanding. Ganti produk dihitung di dalam DAN antar-kampanye (riwayat mencatat
    ganti varian di setiap pergantian order); jalur yang berhenti menambah 1 CIP sterilizer &
    aseptic tank sebelum jalan lagi."""
    lo, hi = horizon
    packs = sum(i.chunk.packs for i in items)
    target = sum(targets.values())
    fillers_in: dict[int, set[str]] = defaultdict(set)
    for i in items:
        fillers_in[i.campaign].add(i.filler)
    stops = [b for b in blocks or [] if b.resource in LINES and lo <= b.start < hi]
    st_min = sum(LINES[c.line].cip_min for c in campaigns)
    st_min += sum(LINES[b.resource].cip_min for b in stops)
    filler_cip = sum(len(fillers_in[c.id]) for c in campaigns)
    by_filler: dict[str, list[Placed]] = defaultdict(list)
    for i in items:
        by_filler[i.filler].append(i)
    change = between = 0
    for its in by_filler.values():
        its.sort(key=lambda i: i.start)
        for a, b in zip(its, its[1:], strict=False):
            if a.campaign == b.campaign:
                change += change_min(a.chunk, b.chunk)
            elif a.chunk.flavor != b.chunk.flavor:
                between += CHANGE_VARIANT_MIN
            else:
                between += change_min(a.chunk, b.chunk)
    busy = {
        f: round(sum(i.end - i.start for i in its) / 60, 1) for f, its in sorted(by_filler.items())
    }
    span_h = (hi - lo) / 60
    delta: dict[int, float] = defaultdict(float)
    delta[lo] += stock
    for s in supply:
        if lo <= s.at_min < hi:
            delta[s.at_min] += s.liters
    for i in items:
        delta[i.th_start] -= i.chunk.milk_l
    level, low = 0.0, float("inf")
    for t in sorted(delta):  # kejadian di menit yang sama dijumlah dulu (sama seperti model)
        level += delta[t]
        low = min(low, level)
    edges = sorted([(i.th_start, 1) for i in items] + [(i.end + SFP_CIP_MIN, -1) for i in items])
    run, peak = 0, 0
    for _, d in edges:
        run += d
        peak = max(peak, run)
    sched: dict[str, int] = defaultdict(int)
    for i in items:
        sched[i.chunk.sku_id] += i.chunk.packs
    cip_h = {
        "filler": filler_cip * FILLER_CIP_MIN / 60,
        "sterilizer": st_min / 60,
        "aseptic_tank": st_min / 60,
        "tangki_simpan": len(items) * SFP_CIP_MIN / 60,
    }
    return {
        "pack": packs,
        "target_pack": target,
        "persen_target": round(packs / target * 100, 2) if target else 0.0,
        "kampanye": len(campaigns),
        "cip_kali": {
            "filler": filler_cip,
            "sterilizer": len(campaigns) + len(stops),
            "aseptic_tank": len(campaigns) + len(stops),
            "tangki_simpan": len(items),
        },
        "cip_karena_berhenti": len(stops),
        "berhenti_jam": round(
            sum(
                min(b.end, hi) - max(b.start, lo)
                for b in blocks or []
                if b.end > lo and b.start < hi
            )
            / 60,
            1,
        ),
        "cip_jam": {k: round(v, 1) for k, v in cip_h.items()},
        "cip_jam_total": round(sum(cip_h.values()), 1),
        "cip_jam_per_juta_pack": round(sum(cip_h.values()) / packs * 1e6, 1) if packs else 0.0,
        "ganti_produk_jam": round((change + between) / 60, 1),
        "ganti_produk_dalam_kampanye_jam": round(change / 60, 1),
        "ganti_produk_antar_kampanye_jam": round(between / 60, 1),
        "filler_jalan_jam": busy,
        "filler_jalan_persen": round(sum(busy.values()) / (len(by_filler) or 1) / span_h * 100, 1)
        if by_filler
        else 0.0,
        "thermizer_jam": round(sum(i.th_end - i.th_start for i in items) / 60, 1),
        "premix_jam": round(sum((i.blend_end or 0) - (i.blend_start or 0) for i in items) / 60, 1),
        "susu_terendah_l": round(low, 0),
        "tangki_simpan_maks": peak,
        "tangki_simpan_total": len(SFP_TANKS),
        "per_sku": {
            k: {"target": targets.get(k, 0), "terjadwal": sched.get(k, 0)} for k in targets
        },
    }
