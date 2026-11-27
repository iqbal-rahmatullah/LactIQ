"""Case 3 tanpa solver: apakah perkiraan susu siap terbaru mengganggu jadwal yang berlaku?

- mundur: susu di tangki mentah akan < 0 sebelum thermizer menarik potongan → potongan terdampak.
- maju: ada truk yang susunya siap ≥ `min_gain` menit lebih awal dari saat jadwal dibuat, dan
  masih ada potongan setelah masa freeze yang bisa ditarik lebih awal.
- aman: selain itu (info saja, jadwal tetap).
"""

from dataclasses import dataclass, field
from typing import Literal

from app.solver.data import Placed, Supply


@dataclass
class Impact:
    status: Literal["aman", "mundur", "maju"]
    first_short_min: int | None = None
    short_l: float = 0.0
    affected: list[str] = field(default_factory=list)  # key potongan
    gain_min: int = 0
    trucks: list[str] = field(default_factory=list)


def milk_impact(
    items: list[Placed],
    now: int,
    level_now: float,
    supply_now: list[Supply],
    supply_plan: list[Supply],
    freeze_min: int,
    min_gain: int = 15,
) -> Impact:
    draws = sorted((i.th_start, i.chunk.milk_l, i.chunk.key) for i in items if i.th_start >= now)
    events: list[tuple[int, int, float, str]] = [
        (s.at_min, 0, s.liters, s.ref) for s in supply_now if s.at_min >= now
    ]
    events += [(t, 1, -liters, key) for t, liters, key in draws]
    level = level_now
    first: int | None = None
    worst = 0.0
    affected: list[str] = []
    for t, kind, d, ref in sorted(events):
        level += d
        if kind == 1 and level < -1e-6:
            if first is None:
                first = t
            worst = min(worst, level)
            affected.append(ref)
    if first is not None:
        return Impact("mundur", first, round(-worst, 1), affected)
    plan_at = {s.ref: s.at_min for s in supply_plan if s.ref}
    gains = [(plan_at[s.ref] - s.at_min, s.ref) for s in supply_now if s.ref in plan_at]
    early = [(g, ref) for g, ref in gains if g >= min_gain and s_after(supply_now, ref, now)]
    movable = [i.chunk.key for i in items if i.start >= now + freeze_min]
    if early and movable:
        return Impact(
            "maju",
            gain_min=max(g for g, _ in early),
            trucks=[r for _, r in early],
            affected=movable[:10],
        )
    return Impact("aman")


def s_after(supply: list[Supply], ref: str, now: int) -> bool:
    return any(s.ref == ref and s.at_min >= now - 180 for s in supply)
