"""Backtest beberapa minggu berturut-turut (mis. seluruh Oktober) vs riwayat pabrik.

Tiap minggu (Minggu 06:00 – Minggu 06:00): target = order file 05 yang rencana mulainya di minggu
itu; susu = truk file 03 (selesai degassing di minggu itu, volume diterima); stok awal = asumsi
204.900 L (susu riwayat selalu berlebih). Riwayat = log file 01 (filler, tahap Filling) & 02
(CIP per jenis mesin) minggu yang sama. Setiap jadwal LactIQ diperiksa `validate.violations`.

Dua versi LactIQ per minggu:
- ideal: tanpa kerusakan, tanpa barang rusak (batas atas rencana).
- realistis: gangguan nyata minggu itu dari log file 01 & 02 --
  * "Downtime - Equipment Fault" (filler, sterilizer, aseptic tank, tangki, thermizer) = aset
    berhenti dengan lama asli; jalur berhenti wajib CIP sebelum jalan lagi;
  * "Downtime - Machine Stop" (berhenti singkat filler, +-11 mnt) = kecepatan filler dikali
    jam jalan / (jam jalan + jam berhenti singkat) minggu itu (dijeda, bukan dilarang);
  * pack bagus = pack x (1 - porsi barang rusak & sampel riwayat minggu itu).
  Kerusakan dianggap diketahui di awal minggu (perfect foresight), jadi masih sedikit optimistis.

Jalankan (dari folder backend):
    .venv/Scripts/python scripts/backtest_month.py <dataset> <keluaran.json> [detik] [mulai] [n]
    mis.  ... ../dataset bulan.json 10 2026-09-27 5   (27 Sep – 1 Nov = seluruh Oktober)
"""

import json
import sys
import time
from collections import defaultdict
from dataclasses import replace
from datetime import datetime, timedelta
from pathlib import Path
from typing import Any

import openpyxl
import pandas as pd

from app.solver.data import Block, Params, Supply
from app.solver.master import block_resource
from app.solver.metrics import kpis
from app.solver.plan import plan_week
from app.solver.split import floor_demands
from app.solver.validate import violations

STOCK = 204_900.0
WEEK = timedelta(days=7)


def week_inputs(
    orders: pd.DataFrame, trucks: pd.DataFrame, start: datetime
) -> tuple[dict[str, int], list[Supply]]:
    o = orders[(orders.planned_start_time >= start) & (orders.planned_start_time < start + WEEK)]
    targets = {str(k): int(v) for k, v in o.groupby("sku_id")["target_packs"].sum().items()}
    h = trucks[(trucks.degassing_end_time >= start) & (trucks.degassing_end_time < start + WEEK)]
    supply = [
        Supply(
            int((r.degassing_end_time - start).total_seconds() // 60), float(r.received_volume_l)
        )
        for r in h.itertuples()
        if pd.notna(r.received_volume_l)
    ]
    return targets, supply


def fault_block(asset: str, at: datetime, week: datetime, hours: float) -> Block | None:
    """Kerusakan riwayat -> aset berhenti; None kalau aset di luar jadwal (mixer, separator)."""
    try:
        resource, share = block_resource(asset)
    except ValueError:
        return None
    start = int((at - week).total_seconds() // 60)
    return Block(resource, start, start + max(1, round(hours * 60 * share)), asset)


def history(
    data: Path, starts: list[datetime]
) -> tuple[dict[datetime, dict[str, Any]], dict[datetime, list[Block]]]:
    """KPI riwayat per minggu + kerusakan per minggu, satu kali baca log."""

    def week_of(t: datetime | None) -> datetime | None:
        if t is None:
            return None
        for s in starts:
            if s <= t < s + WEEK:
                return s
        return None

    cip: dict[datetime, dict[str, list[float]]] = defaultdict(lambda: defaultdict(list))
    faults: dict[datetime, list[Block]] = defaultdict(list)
    fault_h: dict[datetime, float] = defaultdict(float)

    def fault(r: tuple[Any, ...], ix: dict[str, int], w: datetime) -> None:
        h = float(r[ix["duration_hours"]] or 0)
        b = fault_block(str(r[ix["machine_id"]]), r[ix["start_time"]], w, h)
        if b is not None:
            faults[w].append(b)
            fault_h[w] += h

    wb = openpyxl.load_workbook(data / "02_Processing_Transactions.xlsx", read_only=True)
    rows = wb["Processing Transactions"].iter_rows(values_only=True)
    ix = {k: i for i, k in enumerate(next(rows))}
    for r in rows:
        w = week_of(r[ix["start_time"]])
        if w is None:
            continue
        if r[ix["activity"]] == "CIP":
            cip[w][str(r[ix["machine_type"]])].append(float(r[ix["duration_hours"]] or 0))
        elif r[ix["activity"]] == "Downtime - Equipment Fault":
            fault(r, ix, w)
    act: dict[datetime, dict[str, float]] = defaultdict(lambda: defaultdict(float))
    good: dict[datetime, int] = defaultdict(int)
    lost: dict[datetime, int] = defaultdict(int)  # barang rusak + sampel
    fl_cip: dict[datetime, int] = defaultdict(int)
    wb = openpyxl.load_workbook(data / "01_Filling_Machine_Transactions.xlsx", read_only=True)
    rows = wb["Filling Transactions"].iter_rows(values_only=True)
    ix = {k: i for i, k in enumerate(next(rows))}
    for r in rows:
        w = week_of(r[ix["start_time"]])
        if w is None:
            continue
        if r[ix["activity"]] == "Downtime - Equipment Fault":
            fault(r, ix, w)
        if r[ix["stage"]] != "Filling":
            continue
        a = str(r[ix["activity"]])
        act[w][a] += float(r[ix["duration_hours"]] or 0)
        good[w] += int(r[ix["output_good_packs"]] or 0)
        lost[w] += int(r[ix["output_reject_packs"]] or 0) + int(r[ix["output_sampling_packs"]] or 0)
        fl_cip[w] += a == "CIP"
    out = {}
    for s in starts:
        st, at, sfp = (
            cip[s].get(k, []) for k in ("Sterilizer", "Aseptic Tank", "SFP Storage Tank")
        )
        hours = {
            "filler": float(fl_cip[s]),
            "sterilizer": sum(st),
            "aseptic_tank": sum(at),
            "tangki_simpan": sum(sfp),
        }
        total = sum(act[s].values()) or 1
        running, stop = act[s].get("Running", 0), act[s].get("Downtime - Machine Stop", 0)
        out[s] = {
            "pack": good[s],
            "porsi_rusak_sampel": round(lost[s] / ((good[s] + lost[s]) or 1), 5),
            "filler_tersedia": round(running / ((running + stop) or 1), 4),
            "kerusakan_kali": len(faults[s]),
            "kerusakan_jam": round(fault_h[s], 1),
            "berhenti_singkat_jam": round(stop, 1),
            "cip_kali": {
                "filler": fl_cip[s],
                "sterilizer": len(st),
                "aseptic_tank": len(at),
                "tangki_simpan": len(sfp),
            },
            "cip_jam_total": round(sum(hours.values()), 1),
            "ganti_produk_jam": round(
                act[s].get("Variant Changeover", 0) + act[s].get("Paper Change", 0), 1
            ),
            "filler_jalan_persen": round(running / total * 100, 1),
        }
    return out, faults


KPI_KEYS = (
    "pack",
    "persen_target",
    "kampanye",
    "cip_kali",
    "cip_karena_berhenti",
    "cip_jam_total",
    "ganti_produk_jam",
    "filler_jalan_persen",
    "berhenti_jam",
)


def run(
    targets: dict[str, int],
    supply: list[Supply],
    p: Params,
    blocks: list[Block],
) -> dict[str, Any]:
    t = time.monotonic()
    wp = plan_week(floor_demands(targets, {}, p.floor_fraction), supply, STOCK, p, blocks=blocks)
    k = kpis(wp.items, wp.campaigns, targets, supply, STOCK, (0, p.week_min), blocks)
    out = {x: k[x] for x in KPI_KEYS}
    out["pelanggaran"] = len(violations(wp.items, wp.campaigns, supply, STOCK, p, blocks=blocks))
    out["detik"] = round(time.monotonic() - t, 1)
    return out


def main() -> None:
    data, out_path = Path(sys.argv[1]), Path(sys.argv[2])
    sec = float(sys.argv[3]) if len(sys.argv) > 3 else 10.0
    first = datetime.fromisoformat(sys.argv[4] if len(sys.argv) > 4 else "2026-09-27") + timedelta(
        hours=6
    )
    n = int(sys.argv[5]) if len(sys.argv) > 5 else 5
    starts = [first + k * WEEK for k in range(n)]
    p = Params(stage_seconds=sec, fix_seconds=min(15.0, sec))
    orders = pd.read_excel(data / "05_Production_Fulfillment.xlsx")
    trucks = pd.read_excel(data / "03_Milk_Receiving_History.xlsx")
    hist, faults = history(data, starts)
    result: dict[str, Any] = {"detik_per_tahap": sec, "minggu": []}
    for s in starts:
        targets, supply = week_inputs(orders, trucks, s)
        target, h = sum(targets.values()), hist[s]
        h_pct = round(h["pack"] / target * 100, 2) if target else 0.0
        ideal = run(targets, supply, p, [])
        real = run(targets, supply, replace(p, utilization=h["filler_tersedia"]), faults[s])
        real["pack_bagus"] = round(real["pack"] * (1 - h["porsi_rusak_sampel"]))
        real["persen_bagus"] = round(real["pack_bagus"] / target * 100, 2) if target else 0.0
        row = {
            "mulai": s.isoformat(),
            "target_pack": target,
            "susu_masuk_l": round(sum(x.liters for x in supply)),
            "riwayat": {**h, "persen_target": h_pct},
            "lactiq_ideal": ideal,
            "lactiq_realistis": real,
        }
        result["minggu"].append(row)
        print(
            f"[{s:%d %b}] target {target:,} | riwayat {h['pack']:,} "
            f"({h_pct}%) | ideal {ideal['persen_target']}% | "
            f"realistis {real['pack_bagus']:,} ({real['persen_bagus']}%), kerusakan "
            f"{h['kerusakan_kali']}x {h['kerusakan_jam']} j, filler {h['filler_tersedia']:.1%}, "
            f"CIP {real['cip_jam_total']} j (+{real['cip_karena_berhenti']} karena berhenti) | "
            f"pelanggaran {ideal['pelanggaran']}/{real['pelanggaran']} | "
            f"{ideal['detik'] + real['detik']:.0f} dtk",
            flush=True,
        )
        out_path.write_text(json.dumps(result, indent=1, default=str), encoding="utf-8")
    print("tersimpan:", out_path)


if __name__ == "__main__":
    main()
