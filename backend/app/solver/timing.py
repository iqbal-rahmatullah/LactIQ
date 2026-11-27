"""Durasi dan aturan waktu yang dipakai bersama oleh jadwal awal (greedy) dan model CP-SAT."""

import math
from collections import defaultdict

from app.solver.data import Chunk, Params
from app.solver.master import (
    CHANGE_PAPER_MIN,
    CHANGE_SIZE_MIN,
    CHANGE_VARIANT_MIN,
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
    """Ganti produk di filler di dalam satu kampanye: rasa beda 45 (menang atas ukuran/market),
    rasa sama ukuran beda 60, hanya market beda 15 (changeover_rules.csv)."""
    if a.sku_id == b.sku_id:
        return 0
    if a.flavor != b.flavor:
        return CHANGE_VARIANT_MIN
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


def segments(chunks: list[Chunk]) -> int:
    """Jumlah ruas kampanye minimal: tiap kali urutan kembali dari rasa ke Full Cream = CIP."""
    return 1 + sum(
        1 for a, b in zip(chunks, chunks[1:], strict=False) if a.flavored and not b.flavored
    )


def group_slots(chunks: list[Chunk], p: Params) -> int:
    """Slot kampanye untuk satu kelompok: cukup jam filler (+ cadangan) dan cukup ruas rasa."""
    return max(new_slots(chunks, p), segments(chunks) + 1)


def sequence(chunks: list[Chunk]) -> list[Chunk]:
    """Urutan tetap kelompok Full Cream + rasa: [Full Cream → Cokelat semua], [Full Cream → Stroberi
    semua]. Rasa sama dikumpulkan (sedikit pindah rasa) dan tiap rasa bisa disambung dari Full Cream
    tanpa CIP. Full Cream dibagi rata ke ruas. Urutan di dalam tiap produk cair (wajib dulu, kemasan
    besar dulu) tetap. Uji minggu 1 Nov (greedy): 97,46% → 99,75% target, ganti produk 124 → 110 j;
    ruas yang lebih kecil (dipecah per jam) justru menambah kampanye."""
    out: list[Chunk] = []
    for _, cs in groups_of(chunks).items():
        by: dict[str, list[Chunk]] = defaultdict(list)
        for c in cs:
            by[c.flavor].append(c)
        tails = [by[f] for f in ("CH", "ST") if by.get(f)]
        if not tails or set(by) - {"FC", "CH", "ST"}:
            seq = cs
        else:
            fc = _split(by.get("FC", []), len(tails))
            seq = [c for k, tail in enumerate(tails) for c in fc[k] + tail]
        out += [Chunk(**{**c.__dict__, "order": i}) for i, c in enumerate(seq)]
    return out


def _split(cs: list[Chunk], n: int) -> list[list[Chunk]]:
    """Bagi berurutan menjadi n bagian dengan jumlah pack kira-kira sama."""
    total = sum(c.packs for c in cs) or 1
    out: list[list[Chunk]] = [[] for _ in range(n)]
    acc = 0
    for c in cs:
        out[min(n - 1, int(acc * n / total))].append(c)
        acc += c.packs
    return out


def group_flavor(key: str) -> str:
    """Rasa pertama kelompok untuk giliran: `UHT` (Full Cream + rasa) → FC, `UHT-SK` → SK."""
    return key.split("-")[1] if "-" in key else "FC"


def queue_order(line: str, liquids: list[str], slots: dict[str, int]) -> list[tuple[str, int]]:
    """Kelompok bergiliran per jalur (urutan rasa FLAVOR_ORDER); Full Cream + rasa satu kelompok."""
    rank = {f: i for i, f in enumerate(FLAVOR_ORDER[line])}
    ordered = sorted(liquids, key=lambda lq: rank.get(group_flavor(lq), 99))
    top = max((slots[lq] for lq in ordered), default=0)
    return [(lq, k) for k in range(top) for lq in ordered if k < slots[lq]]
