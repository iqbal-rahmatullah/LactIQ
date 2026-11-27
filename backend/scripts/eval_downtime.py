"""Backtest downtime mesin/pipa (tanpa DB): alurnya sama dengan `services.schedule.report_downtime`.

A. Skenario minggu 1 November: satu aset berhenti saat sedang jalan (Senin siang), lama berhenti
   dari riwayat (median / p75 per penyebab) + satu uji terberat (sterilizer 8 jam).
B. Putar ulang kerusakan nyata minggu 25–31 Okt (log file 01 & 02, "Downtime - Equipment Fault")
   ke jadwal LactIQ minggu itu, berurutan: saat berhenti dipakai perkiraan median riwayat; kalau
   ternyata lebih lama ≥ 15 mnt, dibuat usulan lagi. Setiap usulan langsung disetujui.

Jalankan (dari folder backend):
    .venv/Scripts/python scripts/eval_downtime.py <folder_dataset> <keluaran.json> [detik]
"""

import json
import sys
import time
from collections import Counter, defaultdict
from dataclasses import dataclass, replace
from datetime import timedelta
from pathlib import Path
from typing import Any

import openpyxl
from backtest_schedule import OKT0, nov_inputs, okt_inputs

from app.solver.data import Block, Campaign, Params, Placed, Supply
from app.solver.master import (
    DOWNTIME_DEFAULT_MIN,
    DOWNTIME_HISTORY,
    FILLER_LINE,
    LINES,
    asset_type,
    block_resource,
)
from app.solver.metrics import kpis
from app.solver.plan import keep_old, level_after, plan_block2, plan_week, replan
from app.solver.split import floor_demands
from app.solver.validate import paused_items, violations

MONDAY_NOON = 1800  # Senin 12:00 WIB


@dataclass
class Week:
    items: list[Placed]
    campaigns: list[Campaign]
    block_of: dict[str, int]


def _block(asset: str, start: int, minutes: int) -> Block:
    resource, share = block_resource(asset)
    return Block(resource, start, start + max(1, round(minutes * share)), asset)


def _fillers(asset: str) -> tuple[str, ...]:
    resource, _ = block_resource(asset)
    if resource in FILLER_LINE:
        return (resource,)
    if resource in LINES:
        return LINES[resource].fillers
    return tuple(FILLER_LINE)  # thermizer / tangki simpan: semua filler


def propose(
    cur: Week,
    now: int,
    blocks: list[Block],
    targets: dict[str, int],
    supply: list[Supply],
    stock: float,
    p: Params,
) -> tuple[Week, dict[str, Any]]:
    """Satu usulan (blok berjalan disusun ulang; di blok 1 rencana blok 2 ikut), lalu disetujui."""
    raw = level_after(stock, supply, cur.items, now)
    level = max(0.0, raw)
    block = 1 if now < p.block1_min else 2
    if block == 1:
        caps = dict(targets)
    else:  # blok 2: batas = target − yang sudah di blok 1
        done: dict[str, int] = defaultdict(int)
        for i in cur.items:
            if cur.block_of.get(i.chunk.key, 1) == 1:
                done[i.chunk.sku_id] += i.chunk.packs
        caps = {k: max(0, v - done[k]) for k, v in targets.items()}
    sol, _ = replan(
        cur.items, cur.campaigns, cur.block_of, now, level, supply, caps, p, blocks=blocks
    )
    parts: list[tuple[list[Placed], list[Campaign], int]]
    if block == 1:
        old_b2 = [i for i in cur.items if cur.block_of.get(i.chunk.key, 1) == 2]
        b2 = plan_block2(
            floor_demands(targets, {}, p.floor_fraction),
            supply,
            stock,
            p,
            sol.items,
            sol.campaigns,
            old=(old_b2, cur.campaigns),
            blocks=blocks,
        )
        parts = [(sol.items, sol.campaigns, 1), (b2.items, b2.campaigns, 2)]
    else:
        prev = [i for i in cur.items if cur.block_of.get(i.chunk.key, 1) == 1]
        used = {i.campaign for i in prev}
        prev_c = [c for c in cur.campaigns if c.id in used]
        parts = [(prev, prev_c, 1), (sol.items, sol.campaigns, 2)]
    items: list[Placed] = []
    camps: list[Campaign] = []
    block_of: dict[str, int] = {}
    for its, cs, blk in parts:
        remap: dict[int, int] = {}
        for c in sorted(cs, key=lambda c: c.start):
            if any(i.campaign == c.id for i in its):
                remap[c.id] = len(camps)
                camps.append(replace(c, id=len(camps)))
        for i in its:
            items.append(replace(i, campaign=remap[i.campaign]))
            block_of[i.chunk.key] = blk
    new = Week(items, camps, block_of)
    kept = keep_old(cur.items, new.items, supply, now, raw, blocks)
    if kept:
        new = cur
    info = changes(cur, new, now, block, blocks, p)
    info["jadwal_lama_dipertahankan"] = kept
    info["solver"] = sol.stats.get("metode")
    return new, info


def changes(
    old: Week, new: Week, now: int, block: int, blocks: list[Block], p: Params
) -> dict[str, Any]:
    def base(i: Placed) -> str:
        return i.chunk.alt_of or i.chunk.key

    after = {base(i): i for i in new.items}
    before = {base(o): o for o in old.items}
    ch: Counter[str] = Counter()
    shifts: list[int] = []
    for k, o in before.items():
        if old.block_of.get(o.chunk.key, 1) != block or o.end <= now:
            continue
        n = after.get(k)
        if n is None:
            ch["ke_blok_berikutnya" if block == 1 else "belum_terjadwal"] += 1
        elif n.chunk.line != o.chunk.line:
            ch["pindah_jalur"] += 1
        elif n.filler != o.filler:
            ch["pindah_filler"] += 1
        elif abs(n.start - o.start) >= 5:
            ch["geser"] += 1
            shifts.append(n.start - o.start)
        elif n.end - o.end >= 5:
            ch["dijeda"] += 1
    for k, n in after.items():
        o = before.get(k)
        moved_up = o is not None and old.block_of.get(o.chunk.key, 1) > block
        if (o is None or moved_up) and new.block_of.get(n.chunk.key, 1) == block:
            ch["dimajukan"] += 1
    paused = paused_items(new.items, blocks, p)
    over = [
        i.chunk.key
        for i in new.items
        if i.chunk.key in paused and i.end - i.th_start > p.sfp_hold_min
    ]
    later = [s for s in shifts if s > 0]
    return {
        "perubahan": {k: v for k, v in ch.items() if v},
        "geser_rata_menit": round(sum(abs(s) for s in shifts) / len(shifts)) if shifts else 0,
        "mundur_rata_menit": round(sum(later) / len(later)) if later else 0,
        "lewat_batas_diam": over,
    }


def week_kpi(
    w: Week,
    targets: dict[str, int],
    supply: list[Supply],
    stock: float,
    p: Params,
    blocks: list[Block],
) -> dict[str, Any]:
    k = kpis(w.items, w.campaigns, targets, supply, stock, (0, p.week_min), blocks)
    return {
        x: k[x]
        for x in (
            "pack",
            "persen_target",
            "kampanye",
            "cip_karena_berhenti",
            "cip_jam_total",
            "ganti_produk_jam",
            "berhenti_jam",
        )
    }


def scenarios(data: Path, p: Params) -> dict[str, Any]:
    targets, supply, stock = nov_inputs(data)
    t = time.monotonic()
    wp = plan_week(floor_demands(targets, {}, p.floor_fraction), supply, stock, p)
    base = Week(wp.items, wp.campaigns, wp.block_of)
    out: dict[str, Any] = {
        "jadwal_awal": week_kpi(base, targets, supply, stock, p, [])
        | {"detik": round(time.monotonic() - t, 1)}
    }
    print("[nov jadwal awal]", out["jadwal_awal"], flush=True)
    hist = DOWNTIME_HISTORY
    cases = [
        (
            "filler_FL-05_sensor_median",
            "FL-05",
            "Sensor filling error",
            hist["Filler"]["Sensor filling error"][0],
        ),
        (
            "filler_FL-08_conveyor_median",
            "FL-08",
            "Conveyor macet / kemasan numpuk",
            hist["Filler"]["Conveyor macet / kemasan numpuk"][0],
        ),
        (
            "sterilizer_ST-01_median",
            "ST-01",
            "Sterilizer stop, instrumen / utilitas",
            hist["Sterilizer"]["Sterilizer stop, instrumen / utilitas"][0],
        ),
        (
            "sterilizer_ST-03_p75",
            "ST-03",
            "Sterilizer stop, instrumen / utilitas",
            hist["Sterilizer"]["Sterilizer stop, instrumen / utilitas"][1],
        ),
        (
            "aseptic_AT-05_median",
            "AT-05",
            "Valve / level tank bermasalah",
            hist["Aseptic Tank"]["Valve / level tank bermasalah"][0],
        ),
        (
            "thermizer_TH-02_median",
            "TH-02",
            "Mesin proses stop",
            hist["Thermizer"]["Mesin proses stop"][0],
        ),
        (
            "tangki_SFP-05_median",
            "SFP-05",
            "Valve / level tank bermasalah",
            hist["SFP Storage Tank"]["Valve / level tank bermasalah"][0],
        ),
        ("pipa_CON-014_ST03-AT03", "CON-014", "Bocor", DOWNTIME_DEFAULT_MIN),
        ("terberat_ST-01_8_jam", "ST-01", "uji terberat", 8 * 60),
    ]
    for name, asset, reason, minutes in cases:
        fillers = _fillers(asset)
        busy = min(
            (i for i in base.items if i.filler in fillers and i.start >= MONDAY_NOON),
            key=lambda i: i.start,
        )
        now = busy.start + 30  # aset sedang dipakai
        blocks = [_block(asset, now, minutes)]
        t = time.monotonic()
        new, info = propose(base, now, blocks, targets, supply, stock, p)
        k = week_kpi(new, targets, supply, stock, p, blocks)
        out[name] = {
            "aset": asset,
            "jenis": asset_type(asset),
            "alasan": reason,
            "menit": minutes,
            "mulai_menit": now,
            **info,
            "kpi": k,
            "selisih_pack": k["pack"] - out["jadwal_awal"]["pack"],
            "pelanggaran_aturan": violations(
                new.items, new.campaigns, supply, stock, p, blocks=blocks
            ),
            "detik": round(time.monotonic() - t, 1),
        }
        r = out[name]
        print(
            f"[{name}] {r['perubahan']} · pack {r['selisih_pack']:+,} · pelanggaran "
            f"{len(r['pelanggaran_aturan'])} · {r['detik']} dtk",
            flush=True,
        )
    return out


def faults(data: Path) -> list[tuple[int, str, str, int]]:
    """Kerusakan nyata minggu 25–31 Okt di aset yang dijadwalkan: (menit, aset, penyebab, menit)."""
    lo, hi = OKT0, OKT0 + timedelta(days=7)
    out = []
    for fn, sheet in (
        ("01_Filling_Machine_Transactions.xlsx", "Filling Transactions"),
        ("02_Processing_Transactions.xlsx", "Processing Transactions"),
    ):
        wb = openpyxl.load_workbook(data / fn, read_only=True)
        rows = wb[sheet].iter_rows(values_only=True)
        ix = {k: i for i, k in enumerate(next(rows))}
        for r in rows:
            s = r[ix["start_time"]]
            if r[ix["activity"]] != "Downtime - Equipment Fault" or s is None or not lo <= s < hi:
                continue
            asset = str(r[ix["machine_id"]])
            try:
                block_resource(asset)
            except ValueError:
                continue  # mixer, separator, premix, cream: di luar jadwal produksi
            minutes = round(float(r[ix["duration_hours"]] or 0) * 60)
            out.append(
                (int((s - lo).total_seconds() // 60), asset, str(r[ix["downtime_type"]]), minutes)
            )
    return sorted(out)


def replay(data: Path, p: Params) -> dict[str, Any]:
    targets, supply, stock = okt_inputs(data)
    t = time.monotonic()
    wp = plan_week(floor_demands(targets, {}, p.floor_fraction), supply, stock, p)
    cur = Week(wp.items, wp.campaigns, wp.block_of)
    base = week_kpi(cur, targets, supply, stock, p, [])
    print("[okt jadwal awal]", base, flush=True)
    blocks: list[Block] = []
    log: list[dict[str, Any]] = []
    totals: Counter[str] = Counter()
    for minute, asset, reason, actual in faults(data):
        est = DOWNTIME_HISTORY[asset_type(asset)].get(reason, (DOWNTIME_DEFAULT_MIN, 0, 0))[0]
        blocks.append(_block(asset, minute, est))
        cur, info = propose(cur, minute, blocks, targets, supply, stock, p)
        second = None
        if actual - est >= 15:  # ternyata lebih lama: usulan lagi saat perkiraan lewat
            blocks[-1] = _block(asset, minute, actual)
            cur, second = propose(cur, minute + est, blocks, targets, supply, stock, p)
        elif est - actual >= 15:
            blocks[-1] = _block(asset, minute, actual)  # lebih cepat: jadwal lama tetap sah
        for d in (info, second or {}):
            totals.update(d.get("perubahan", {}))
        log.append(
            {
                "menit": minute,
                "aset": asset,
                "penyebab": reason,
                "perkiraan_menit": est,
                "asli_menit": actual,
                "usulan": info,
                "usulan_kedua": second,
            }
        )
        print(f"[okt {minute} {asset} {actual} mnt] {info['perubahan']}", flush=True)
    final = week_kpi(cur, targets, supply, stock, p, blocks)
    return {
        "jadwal_awal": base,
        "setelah_semua_kerusakan": final,
        "kerusakan": len(log),
        "menit_berhenti_asli": sum(e["asli_menit"] for e in log),
        "total_perubahan": dict(totals),
        "selisih_pack": final["pack"] - base["pack"],
        "pelanggaran_aturan": violations(cur.items, cur.campaigns, supply, stock, p, blocks=blocks),
        "detik": round(time.monotonic() - t, 1),
        "log": log,
    }


def main() -> None:
    data = Path(sys.argv[1])
    out_path = Path(sys.argv[2])
    sec = float(sys.argv[3]) if len(sys.argv) > 3 else 10.0
    p = Params(stage_seconds=sec, fix_seconds=min(15.0, sec))
    result: dict[str, Any] = {"detik_per_tahap": sec, "skenario_nov": scenarios(data, p)}
    out_path.write_text(json.dumps(result, indent=1, default=str), encoding="utf-8")
    result["putar_ulang_okt"] = replay(data, p)
    out_path.write_text(json.dumps(result, indent=1, default=str), encoding="utf-8")
    print("tersimpan:", out_path)


if __name__ == "__main__":
    main()
