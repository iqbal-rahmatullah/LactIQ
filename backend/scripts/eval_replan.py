"""Evaluasi susun ulang (case 2 & 3) dengan data minggu 1 November, tanpa DB.

Jadwal minggu 1 disusun dulu (seperti generate). Lalu Senin 12:00 WIB (menit 1.800) terjadi
kejadian pada truk yang siap dalam 12 jam ke depan: telat 120 mnt, lebih awal 60 mnt, atau
3 truk hilang (lab gagal / tidak datang). Tiap kejadian: cek dampak → susun ulang blok 1 +
rencana blok 2 (alur sama dengan `services.schedule.propose`) → bandingkan dengan jadwal awal.

Jalankan (dari folder backend):
    .venv/Scripts/python scripts/eval_replan.py <folder_dataset> <keluaran.json> [detik]
"""

import json
import sys
import time
from collections import Counter
from dataclasses import replace
from pathlib import Path
from typing import Any

from backtest_schedule import nov_inputs

from app.solver.data import Params, Supply
from app.solver.impact import milk_impact
from app.solver.metrics import kpis, milk_low_from
from app.solver.plan import WeekPlan, keep_old, level_after, plan_block2, plan_week, replan
from app.solver.split import floor_demands
from app.solver.validate import physical_checks, violations

NOW = 1800  # Senin 12:00 WIB (minggu mulai Minggu 06:00)
WINDOW = 12 * 60  # truk yang siap dalam 12 jam ke depan
SHIFT = 10_000  # id kampanye blok 2 dibuat unik saat digabung dengan blok 1


def events(supply: list[Supply]) -> dict[str, list[Supply]]:
    window = [s for s in supply if NOW <= s.at_min < NOW + WINDOW]
    return {
        "telat_120": [replace(s, at_min=s.at_min + 120) if s in window else s for s in supply],
        "awal_60": [replace(s, at_min=s.at_min - 60) if s in window else s for s in supply],
        "hilang_3_truk": [s for s in supply if s not in window[:3]],
    }


def evaluate(
    wp: WeekPlan,
    targets: dict[str, int],
    plan_supply: list[Supply],
    supply: list[Supply],
    stock: float,
    p: Params,
    base_pack: int,
) -> dict[str, Any]:
    t = time.monotonic()
    raw = level_after(stock, supply, wp.items, NOW)
    level = max(0.0, raw)  # kekurangan sebelum jam ini sudah terjadi
    imp = milk_impact(wp.items, NOW, level, supply, plan_supply, p.freeze_min)
    sol, _ = replan(wp.items, wp.campaigns, wp.block_of, NOW, level, supply, dict(targets), p)
    old_b2 = [i for i in wp.items if wp.block_of[i.chunk.key] == 2]
    demands = floor_demands(targets, {}, p.floor_fraction)
    b2 = plan_block2(
        demands, supply, stock, p, sol.items, sol.campaigns, old=(old_b2, wp.campaigns)
    )
    seconds = round(time.monotonic() - t, 1)
    camps = sol.campaigns + [replace(c, id=c.id + SHIFT) for c in b2.campaigns]
    new = list(sol.items) + [replace(i, campaign=i.campaign + SHIFT) for i in b2.items]
    # Pengaman yang sama dengan API: jadwal lama masih sah & susunan baru tidak lebih baik.
    raw_pack = sum(i.chunk.packs for i in new)
    kept = keep_old(wp.items, new, supply, NOW, raw)
    old = {i.chunk.key: i for i in wp.items if wp.block_of[i.chunk.key] == 1}
    if kept:
        new, camps = list(wp.items), list(wp.campaigns)
        after = dict(old)
    else:
        after = {i.chunk.key: i for i in sol.items}
    k = kpis(new, camps, targets, supply, stock, (0, p.week_min))

    changes: Counter[str] = Counter()
    shifts: list[int] = []
    for key, o in old.items():
        n = after.get(key)
        if n is None:
            changes["ke_blok_2"] += 1
        elif n.filler != o.filler:
            changes["pindah_filler"] += 1
        elif abs(n.start - o.start) >= 5:
            changes["geser"] += 1
            shifts.append(abs(n.start - o.start))
    changes["dimajukan_dari_blok_2"] = sum(1 for key in after if key not in old)
    started = [i for i in old.values() if i.start < NOW or i.th_start < NOW]
    return {
        "dampak": imp.status,
        "dampak_kurang_l": imp.short_l,
        "dampak_maju_menit": imp.gain_min,
        "potongan_blok1": len(old),
        "perubahan": dict(changes),
        "geser_rata_menit": round(sum(shifts) / len(shifts)) if shifts else 0,
        "yang_sudah_jalan_tetap": all(
            (after[i.chunk.key].start, after[i.chunk.key].filler) == (i.start, i.filler)
            for i in started
        ),
        "jadwal_lama_dipertahankan": kept,
        "pack_susunan_baru": raw_pack,
        "pack_minggu": k["pack"],
        "selisih_pack": k["pack"] - base_pack,
        "kampanye": k["kampanye"],
        "cip_jam_total": k["cip_jam_total"],
        "susu_terendah_dari_sekarang_l": milk_low_from(new, supply, NOW, level),
        "susu_kurang_sebelum_sekarang_l": round(max(0.0, -raw)),
        "pelanggaran_aturan": violations(new, camps, supply, stock, p),
        "batas_fisik_belum_dimodelkan": physical_checks(new, supply, stock),
        "detik": seconds,
        "solver_blok1": sol.stats.get("metode"),
        "solver_blok2": b2.stats.get("metode"),
    }


def main() -> None:
    data = Path(sys.argv[1])
    out_path = Path(sys.argv[2])
    sec = float(sys.argv[3]) if len(sys.argv) > 3 else 30.0
    p = Params(stage_seconds=sec, fix_seconds=min(15.0, sec))
    targets, supply, stock = nov_inputs(data)
    t = time.monotonic()
    wp = plan_week(floor_demands(targets, {}, p.floor_fraction), supply, stock, p)
    base = kpis(wp.items, wp.campaigns, targets, supply, stock, (0, p.week_min))
    results: dict[str, Any] = {
        "detik_per_tahap": sec,
        "jadwal_awal": {
            "pack": base["pack"],
            "kampanye": base["kampanye"],
            "cip_jam_total": base["cip_jam_total"],
            "susu_terendah_l": base["susu_terendah_l"],
            "pelanggaran_aturan": violations(wp.items, wp.campaigns, supply, stock, p),
            "detik": round(time.monotonic() - t, 1),
        },
    }
    print(
        "[jadwal awal]", base["pack"], "pack ·", results["jadwal_awal"]["detik"], "dtk", flush=True
    )
    for name, sup in events(supply).items():
        results[name] = evaluate(wp, targets, supply, sup, stock, p, base["pack"])
        r = results[name]
        print(
            f"[{name}] {r['dampak']} · perubahan {r['perubahan']} · pack {r['selisih_pack']:+,} "
            f"· pelanggaran {len(r['pelanggaran_aturan'])} · {r['detik']} dtk",
            flush=True,
        )
        out_path.write_text(json.dumps(results, indent=1, default=str), encoding="utf-8")
    print("tersimpan:", out_path)


if __name__ == "__main__":
    main()
