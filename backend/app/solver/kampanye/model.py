"""Kontrak penjadwal kampanye (E16): data masuk/keluar dan aturan dasar yang dipakai solver,
pemeriksa, dan tampilan. Satuan: menit sejak awal horizon (int), liter (float), pack (int)."""

import bisect
from collections.abc import Mapping
from dataclasses import dataclass, field
from typing import Literal


@dataclass(frozen=True)
class SkuDemand:
    sku_id: str
    liquid: str
    size: str
    market: str
    ml: int
    milk_fraction: float
    fillers: tuple[str, ...]
    target_packs: int


@dataclass(frozen=True)
class PathSpec:
    """Satu jalur sterilizer → aseptic tank → filler.

    `gap_min` = jeda antar kampanye
    = max(CIP sterilizer, CIP aseptic tank, CIP filler + ganti rasa).
    `hold_min` = panjang kampanye maksimal (batas simpan aseptic tank).
    """

    path_id: str
    sterilizer: str
    aseptic_tank: str
    fillers: tuple[str, ...]
    gap_min: int
    draw_lph: int
    hold_min: int


@dataclass(frozen=True)
class Rules:
    prep_min: int = 26
    variant_min: int = 45
    size_min: int = 60
    paper_min: int = 15
    min_run_min: int = 30
    # Titik cek susu = jam datang tiap truk; baru dirapatkan ke jarak ini kalau truk sangat padat.
    checkpoint_min: int = 120


@dataclass(frozen=True)
class Supply:
    """Susu siap (setara susu segar) di tangki simpan.

    `cumulative_l[i]` = jumlah susu dari titik 0..i, TIDAK termasuk `base_l`.
    Susu siap s.d. menit t = `base_l` + kumulatif titik terakhir dengan `times_min` ≤ t;
    titik dengan menit ≤ 0 sudah terhitung di menit 0.
    """

    times_min: tuple[int, ...]
    cumulative_l: tuple[float, ...]
    base_l: float
    stock_cap_l: float | None = None


@dataclass(frozen=True)
class Run:
    sku_id: str
    filler: str
    minutes: int


@dataclass(frozen=True)
class Campaign:
    path_id: str
    liquid: str
    start_min: int
    end_min: int
    runs: tuple[Run, ...]


@dataclass(frozen=True)
class Problem:
    horizon_min: int
    paths: tuple[PathSpec, ...]
    skus: tuple[SkuDemand, ...]
    speed_packph: Mapping[str, int]
    supply: Supply | None
    rules: Rules = Rules()
    groups: tuple[tuple[str, ...], ...] = ()
    fixed: tuple[Campaign, ...] = ()
    blocked: Mapping[str, tuple[tuple[int, int], ...]] = field(default_factory=dict)
    max_seconds: float = 30.0
    workers: int = 1
    seed: int = 1


@dataclass(frozen=True)
class Violation:
    rule: str
    message: str
    asset: str | None = None
    at_min: int | None = None


@dataclass(frozen=True)
class Metrics:
    cover_packs: float
    cover_liters: float
    skus_full: int
    skus_total: int
    campaigns: int
    changeover_h: float
    filler_run_h: float
    milk_min_slack_l: float | None
    packs: Mapping[str, int]


@dataclass(frozen=True)
class Slot:
    filler: str
    kind: Literal["siap", "isi", "ganti"]
    start_min: int
    end_min: int
    sku_id: str | None


@dataclass(frozen=True)
class Solution:
    campaigns: tuple[Campaign, ...]
    status: str
    metrics: Metrics
    cover_greedy: float
    bound_cover: float | None
    campaigns_greedy: int
    waste_l: float
    seconds: float
    notes: tuple[str, ...]


def supply_at(supply: Supply, t: int) -> float:
    i = bisect.bisect_right(supply.times_min, t)
    return supply.base_l + (supply.cumulative_l[i - 1] if i else 0.0)


def switch_min(a: SkuDemand | None, b: SkuDemand, rules: Rules) -> int:
    """Ganti produk dari a ke b sesuai urutan aturan: rasa > ukuran > paper (market)."""
    if a is None or a.sku_id == b.sku_id:
        return 0
    if a.liquid != b.liquid:
        return rules.variant_min
    if a.size != b.size:
        return rules.size_min
    return rules.paper_min if a.market != b.market else 0


def _fillers_in_order(problem: Problem, campaign: Campaign) -> list[str]:
    used = dict.fromkeys(r.filler for r in campaign.runs)
    path = next((p for p in problem.paths if p.path_id == campaign.path_id), None)
    first = [f for f in path.fillers if f in used] if path else []
    return first + [f for f in used if f not in first]


def changeover_min(problem: Problem, campaign: Campaign, filler: str) -> int:
    """Total ganti produk di satu filler, mengikuti urutan run di kampanye."""
    skus = {s.sku_id: s for s in problem.skus}
    total, prev = 0, None
    for r in campaign.runs:
        if r.filler == filler:
            total += switch_min(prev, skus[r.sku_id], problem.rules)
            prev = skus[r.sku_id]
    return total


def timeline(problem: Problem, campaign: Campaign) -> list[Slot]:
    """Per filler: langkah awal, lalu isi dan ganti produk berurutan sejak kampanye mulai."""
    skus = {s.sku_id: s for s in problem.skus}
    out: list[Slot] = []
    for f in _fillers_in_order(problem, campaign):
        t = campaign.start_min + problem.rules.prep_min
        out.append(Slot(f, "siap", campaign.start_min, t, None))
        prev = None
        for r in campaign.runs:
            if r.filler != f:
                continue
            c = switch_min(prev, skus[r.sku_id], problem.rules)
            if c:
                out.append(Slot(f, "ganti", t, t + c, None))
                t += c
            out.append(Slot(f, "isi", t, t + r.minutes, r.sku_id))
            t += r.minutes
            prev = skus[r.sku_id]
    return out
