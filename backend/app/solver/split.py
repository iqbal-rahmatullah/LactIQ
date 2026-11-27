"""Pemecahan target: SKU → jalur → potongan (≤ 1 isi tangki simpan) → grup kampanye."""

import math
from collections import defaultdict

from app.solver.data import Chunk, Demand, Kind
from app.solver.master import FILLER_LINE, FILLER_SPEED, eligible_fillers, milk_fraction, parse_sku


def line_shares(sku_id: str) -> dict[str, float]:
    """Bagian tiap jalur = jumlah kecepatan filler yang boleh di jalur itu (mis. kemasan kecil
    J4 30.000 vs J5 48.000 pack/jam → 38% / 62%; ESL 1 L → J1 / J2 rata)."""
    speed: dict[str, float] = defaultdict(float)
    for f in eligible_fillers(sku_id):
        speed[FILLER_LINE[f]] += FILLER_SPEED[f]
    total = sum(speed.values())
    return {line: v / total for line, v in sorted(speed.items())} if total else {}


def _divide(total: int, shares: dict[str, float]) -> dict[str, int]:
    lines = list(shares)
    out: dict[str, int] = {}
    for line in lines[:-1]:
        out[line] = round(total * shares[line])
    if lines:
        out[lines[-1]] = total - sum(out.values())
    return out


def make_chunks(
    demands: list[Demand],
    chunk_l: float,
    *,
    split_floor: bool,
    prefix: str = "",
    max_min: int | None = None,
) -> list[Chunk]:
    """`split_floor=True`: potongan dari `floor_packs` = wajib, sisanya = boleh maju.
    `split_floor=False`: semua wajib (blok 2 / sisa minggu).
    `max_min`: batas lama jalan satu potongan di filler paling lambat (kampanye pendek)."""
    raw: list[tuple[Kind, Demand, str, int]] = []
    for d in demands:
        shares = line_shares(d.sku_id)
        parts: list[tuple[Kind, int]] = (
            [("wajib", min(d.floor_packs, d.packs)), ("maju", max(0, d.packs - d.floor_packs))]
            if split_floor
            else [("wajib", d.packs)]
        )
        for kind, packs in parts:
            if packs <= 0:
                continue
            for line, p in _divide(packs, shares).items():
                if p > 0:
                    raw.append((kind, d, line, p))
    chunks: list[Chunk] = []
    for kind, d, line, p in raw:
        liquid, flavor, size, market = parse_sku(d.sku_id)
        fillers = tuple(f for f in eligible_fillers(d.sku_id) if FILLER_LINE[f] == line)
        k = max(1, math.ceil(p * size / 1000 / chunk_l))
        if max_min:
            slowest = min(FILLER_SPEED[f] for f in fillers)
            k = max(k, math.ceil(p / (slowest * max_min / 60)))
        for i in range(k):
            pp = p // k + (1 if i < p % k else 0)
            if pp <= 0:
                continue
            liters = pp * size / 1000
            chunks.append(
                Chunk(
                    key=f"{prefix}{d.sku_id}|{line}|{kind}|{i}",
                    sku_id=d.sku_id,
                    liquid=liquid,
                    flavor=flavor,
                    size_ml=size,
                    market=market,
                    line=line,
                    fillers=fillers,
                    packs=pp,
                    liters=liters,
                    milk_l=liters * milk_fraction(flavor),
                    kind=kind,
                    order=0,
                )
            )
    return order_chunks(chunks)


def order_chunks(chunks: list[Chunk]) -> list[Chunk]:
    """Urutan tetap di dalam grup: wajib dulu, lalu kemasan besar → kecil, lokal → ekspor."""

    def rank(c: Chunk) -> tuple[int, int, int, str, str]:
        return (c.kind != "wajib", -c.size_ml, c.market != "LOCAL", c.sku_id, c.key)

    out: list[Chunk] = []
    groups: dict[tuple[str, str], list[Chunk]] = defaultdict(list)
    for c in chunks:
        groups[c.group].append(c)
    for key in sorted(groups):
        for i, c in enumerate(sorted(groups[key], key=rank)):
            out.append(
                Chunk(
                    key=c.key,
                    sku_id=c.sku_id,
                    liquid=c.liquid,
                    flavor=c.flavor,
                    size_ml=c.size_ml,
                    market=c.market,
                    line=c.line,
                    fillers=c.fillers,
                    packs=c.packs,
                    liters=c.liters,
                    milk_l=c.milk_l,
                    kind=c.kind,
                    order=i,
                )
            )
    return out


def floor_demands(
    targets: dict[str, int], carried: dict[str, int], fraction: float
) -> list[Demand]:
    """Lantai lunak blok 1 = hasil mundur minggu lalu (semua) + `fraction` × target minggu ini."""
    out = []
    for sku, packs in sorted(targets.items()):
        c = min(carried.get(sku, 0), packs)
        out.append(Demand(sku, packs, c + round((packs - c) * fraction)))
    return out
