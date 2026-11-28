"""Telusur asal susu (#55, #56): liter tiap sumber di tiap tarikan, paling lama siap dipakai dulu.

Dipakai `schedule_view.campaign_trace` / `truck_trace` (`/api/schedule/trace/*`) dan isi tangki
susu mentah (`raw_tanks`). Susu dianggap tercampur di stok bersama: liter ke-x yang ditarik berasal
dari sumber yang paling lama siap. Susu lewat DG-02 (`direct`) langsung ke thermizer, jadi dipakai
lebih dulu dari stok tangki begitu sudah dipompa.
"""

from bisect import bisect_right
from dataclasses import dataclass

STEP = 5  # menit


@dataclass(frozen=True)
class Source:
    delivery_id: str | None  # None = sisa stok awal minggu
    farm_id: str | None
    ready_min: int
    volume_l: float
    tank_id: str | None = None  # tangki susu mentah tercatat (tombol Selesai degassing)
    direct: bool = False  # lewat DG-02: langsung ke thermizer, tidak masuk tangki
    recorded: bool = False  # jam selesai pompa asli; False = perkiraan saat jadwal disusun


@dataclass
class Allocation:
    shares: list[dict[int, float]]  # per tarikan: indeks sumber → liter
    windows: dict[int, tuple[int, int]]  # per sumber: menit pertama & terakhir susunya ditarik


def allocate(sources: list[Source], draws: list[tuple[int, int, float]], until: int) -> Allocation:
    """Liter tiap sumber di tiap tarikan sampai menit `until` (paling lama siap dipakai dulu)."""
    pool = [k for k, s in enumerate(sources) if not s.direct]
    fresh = sorted(
        (k for k, s in enumerate(sources) if s.direct), key=lambda k: sources[k].ready_min
    )
    left = {k: sources[k].volume_l for k in fresh}
    bounds: list[float] = []
    total = 0.0
    for k in pool:
        total += sources[k].volume_l
        bounds.append(total)
    out: list[dict[int, float]] = [{} for _ in draws]
    windows: dict[int, tuple[int, int]] = {}
    used = 0.0
    for t in range(0, until, STEP):
        parts = []
        for i, (a, b, liters) in enumerate(draws):
            lo, hi = max(a, t), min(b, t + STEP)
            if hi > lo:
                parts.append((i, liters * (hi - lo) / max(1, b - a)))
        step_total = sum(p for _, p in parts)
        if step_total <= 0:
            continue
        need = step_total
        for k in fresh:
            if sources[k].ready_min > t or need <= 0:
                break
            got = min(left[k], need)
            if got > 0:
                for i, p in parts:
                    out[i][k] = out[i].get(k, 0.0) + got * p / step_total
                windows[k] = (windows.get(k, (t, t))[0], t + STEP)
                left[k] -= got
                need -= got
        if need <= 0:
            continue
        lo_x, hi_x = used, used + need
        j = bisect_right(bounds, lo_x)
        while j < len(pool) and (bounds[j - 1] if j else 0.0) < hi_x:
            k = pool[j]
            overlap = min(hi_x, bounds[j]) - max(lo_x, bounds[j - 1] if j else 0.0)
            for i, p in parts:
                out[i][k] = out[i].get(k, 0.0) + overlap * p / step_total
            if overlap > 0:
                windows[k] = (windows.get(k, (t, t))[0], t + STEP)
            j += 1
        used = hi_x
    return Allocation(out, windows)
