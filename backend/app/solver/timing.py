"""Durasi dan aturan waktu yang dipakai bersama oleh jadwal awal (greedy) dan model CP-SAT."""

import math
from collections import defaultdict

from app.solver.data import Chunk, Params
from app.solver.master import (
    CHANGE_PAPER_MIN,
    CHANGE_SIZE_MIN,
    FILLER_SPEED,
    FLAVOR_ORDER,
    THERMIZER_LPH,
)


def filler_min(c: Chunk, filler: str, p: Params) -> int:
    return max(1, math.ceil(c.packs / (FILLER_SPEED[filler] * p.utilization) * 60))


def thermizer_min(c: Chunk) -> int:
    return max(1, math.ceil(c.milk_l / THERMIZER_LPH * 60))


def blend_min(c: Chunk, p: Params) -> int:
    if not c.blended or not p.blend_lph:
        return 0
    return max(1, math.ceil(c.liters / p.blend_lph * 60))


def change_min(a: Chunk, b: Chunk) -> int:
    """Ganti produk di filler di dalam satu kampanye (produk cair sama): ukuran 60, market 15."""
    if a.sku_id == b.sku_id:
        return 0
    return CHANGE_SIZE_MIN if a.size_ml != b.size_ml else CHANGE_PAPER_MIN


def groups_of(chunks: list[Chunk]) -> dict[tuple[str, str], list[Chunk]]:
    out: dict[tuple[str, str], list[Chunk]] = defaultdict(list)
    for c in sorted(chunks, key=lambda c: (c.group, c.order)):
        out[c.group].append(c)
    return dict(out)


def new_slots(chunks: list[Chunk], p: Params) -> int:
    """Jumlah slot kampanye baru untuk satu grup: cukup untuk menampung jam filler-nya, + 2
    cadangan karena kampanye ditutup lebih awal kalau jalur akan menganggur (tangki kosong)."""
    need = sum(c.packs / sum(FILLER_SPEED[f] for f in c.fillers) for c in chunks) * 60
    return min(p.max_slots, max(1, math.ceil(need / (0.85 * p.max_campaign_min))) + 2)


def queue_order(line: str, liquids: list[str], slots: dict[str, int]) -> list[tuple[str, int]]:
    """Rasa bergiliran: FC0, CH0, ST0, FC1, CH1, ST1, … (Full Cream dulu tiap putaran)."""
    rank = {f: i for i, f in enumerate(FLAVOR_ORDER[line])}
    ordered = sorted(liquids, key=lambda lq: rank.get(lq.split("-")[1], 99))
    top = max((slots[lq] for lq in ordered), default=0)
    return [(lq, k) for k in range(top) for lq in ordered if k < slots[lq]]
