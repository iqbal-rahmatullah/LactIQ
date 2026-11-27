"""Backtest & evaluasi penjadwal CP-SAT (case 1) dengan data mitra.

Jalankan (dari folder backend):
    .venv/Scripts/python scripts/backtest_schedule.py <folder_dataset> <keluaran.json> [detik]
        [skenario1,skenario2]   ← opsional: hanya skenario ini, digabung ke keluaran yang ada

Skenario:
- nov_*  : minggu 1 November (target file 06, truk file 04 + perkiraan telat per farm, stok 1 Nov)
- okt_*  : backtest minggu 25–31 Okt 2026 (target = order riwayat minggu itu dari file 05,
           susu siap = selesai degassing asli file 03), dibandingkan dengan log asli file 01/02.
Perkiraan susu siap November memakai median riwayat (telat farm 62/63/61 + 97 mnt tiba → siap);
riset ML menunjukkan ML seri dengan median sebelum truk berangkat.
"""

import json
import sys
import time
from collections import Counter, defaultdict
from dataclasses import asdict, replace
from datetime import datetime, timedelta
from pathlib import Path
from typing import Any

import openpyxl
import pandas as pd

from app.solver.data import Params, Supply
from app.solver.metrics import kpis
from app.solver.plan import plan_week
from app.solver.split import floor_demands
from app.solver.validate import aseptic_peak_lph, physical_checks, violations

NOV0 = datetime(2026, 11, 1, 6, 0)
OKT0 = datetime(2026, 10, 25, 6, 0)
WEEK = timedelta(days=7)
LATE = {"FARM-01": 62, "FARM-02": 63, "FARM-03": 61}  # median telat dari ETA surat jalan
ARRIVE_TO_READY = 97  # timbang 4 + jalan 3 + sampel 11 + lab 37 + pompa/degassing 42
STOCK_NOV = 204_900.0  # Opening Inventory 1 Nov 06:00 (setara susu segar)
HISTORY_RUN_MIN = 137  # sterilizer riwayat maks 2,28 jam di antara dua CIP


def nov_inputs(d: Path) -> tuple[dict[str, int], list[Supply], float]:
    t = pd.read_excel(d / "06_Future_Production_Planning.xlsx")
    t = t[t["week"] == 1]
    targets = {str(k): int(v) for k, v in zip(t["sku_id"], t["target_packs"], strict=True)}
    fs = pd.read_excel(d / "04_Milk_Receiving_Plan.xlsx", sheet_name="Future Supply")
    supply = []
    for r in fs.itertuples():
        at = (r.eta_delivery_note - NOV0).total_seconds() / 60 + LATE[r.farm_id] + ARRIVE_TO_READY
        if 0 <= at < WEEK.total_seconds() / 60:
            supply.append(Supply(int(at), float(r.planned_volume_l), str(r.delivery_id)))
    return targets, supply, STOCK_NOV


def okt_inputs(d: Path) -> tuple[dict[str, int], list[Supply], float]:
    o = pd.read_excel(d / "05_Production_Fulfillment.xlsx")
    o = o[(o["planned_start_time"] >= OKT0) & (o["planned_start_time"] < OKT0 + WEEK)]
    targets = {str(k): int(v) for k, v in o.groupby("sku_id")["target_packs"].sum().items()}
    h = pd.read_excel(d / "03_Milk_Receiving_History.xlsx")
    h = h[(h["degassing_end_time"] >= OKT0) & (h["degassing_end_time"] < OKT0 + WEEK)]
    supply = [
        Supply(
            int((r.degassing_end_time - OKT0).total_seconds() // 60),
            float(r.received_volume_l),
            str(r.delivery_id),
        )
        for r in h.itertuples()
        if pd.notna(r.received_volume_l)
    ]
    # Stok 25 Okt 06:00 tidak tercatat; dipakai angka Opening Inventory 1 Nov (asumsi).
    return targets, supply, STOCK_NOV


def okt_history(d: Path) -> dict[str, Any]:
    """KPI asli minggu 25 Okt 06:00 – 1 Nov 06:00 dari log mesin (file 01 & 02)."""
    lo, hi = OKT0, OKT0 + WEEK
    cip: dict[str, list[float]] = defaultdict(list)
    wb = openpyxl.load_workbook(d / "02_Processing_Transactions.xlsx", read_only=True)
    rows = wb["Processing Transactions"].iter_rows(values_only=True)
    ix = {k: i for i, k in enumerate(next(rows))}
    for r in rows:
        s, a = r[ix["start_time"]], r[ix["activity"]]
        if s is None or not (lo <= s < hi) or a != "CIP":
            continue
        cip[str(r[ix["machine_type"]])].append(float(r[ix["duration_hours"]] or 0) * 60)
    wb = openpyxl.load_workbook(d / "01_Filling_Machine_Transactions.xlsx", read_only=True)
    rows = wb["Filling Transactions"].iter_rows(values_only=True)
    ix = {k: i for i, k in enumerate(next(rows))}
    act: Counter[str] = Counter()
    good = 0
    fl_cip = 0
    orders: set[str] = set()
    for r in rows:
        s = r[ix["start_time"]]
        if r[ix["stage"]] != "Filling" or s is None or not (lo <= s < hi):
            continue
        a = str(r[ix["activity"]])
        act[a] += float(r[ix["duration_hours"]] or 0)
        good += int(r[ix["output_good_packs"]] or 0)
        orders.add(str(r[ix["production_order_id"]]))
        fl_cip += a == "CIP"
    total = sum(act.values())
    st = cip.get("Sterilizer", [])
    at = cip.get("Aseptic Tank", [])
    sfp = cip.get("SFP Storage Tank", [])
    cip_h = {
        "filler": fl_cip * 60 / 60,
        "sterilizer": sum(st) / 60,
        "aseptic_tank": sum(at) / 60,
        "tangki_simpan": sum(sfp) / 60,
    }
    return {
        "pack": good,
        "order": len(orders),
        "cip_kali": {
            "filler": fl_cip,
            "sterilizer": len(st),
            "aseptic_tank": len(at),
            "tangki_simpan": len(sfp),
        },
        "cip_jam": {k: round(v, 1) for k, v in cip_h.items()},
        "cip_jam_total": round(sum(cip_h.values()), 1),
        "cip_jam_per_juta_pack": round(sum(cip_h.values()) / good * 1e6, 1) if good else 0.0,
        "ganti_produk_jam": round(act.get("Variant Changeover", 0) + act.get("Paper Change", 0), 1),
        "filler_jalan_persen": round(act.get("Running", 0) / total * 100, 1) if total else 0.0,
        "porsi_waktu_filler_persen": {k: round(v / total * 100, 1) for k, v in act.most_common()},
    }


def run(
    name: str, targets: dict[str, int], supply: list[Supply], stock: float, p: Params
) -> dict[str, Any]:
    t = time.monotonic()
    wp = plan_week(floor_demands(targets, {}, p.floor_fraction), supply, stock, p)
    k = kpis(wp.items, wp.campaigns, targets, supply, stock, (0, p.week_min))
    k.pop("per_sku")
    b1 = sum(i.chunk.packs for i in wp.items if wp.block_of[i.chunk.key] == 1)
    floor = sum(dm.floor_packs for dm in floor_demands(targets, {}, p.floor_fraction))
    out = {
        "skenario": name,
        "detik": round(time.monotonic() - t, 1),
        "parameter": {
            k2: v
            for k2, v in asdict(p).items()
            if k2
            in (
                "max_campaign_min",
                "max_slots",
                "chunk_max_min",
                "blend_lph",
                "utilization",
                "stage_seconds",
                "chunk_l",
            )
        },
        "kpi": k,
        "blok1_pack": b1,
        "lantai_blok1_pack": floor,
        "belum_terjadwal": wp.unscheduled,
        # Pemeriksa independen: aturan model (harus kosong) + batas fisik yang belum dimodelkan.
        "pelanggaran_aturan": violations(wp.items, wp.campaigns, supply, stock, p),
        "batas_fisik_belum_dimodelkan": physical_checks(wp.items, supply, stock),
        "aseptic_tank_puncak_lph": aseptic_peak_lph(wp.items),
        "solver": wp.stats,
        "truk": len(supply),
        "susu_masuk_l": round(sum(s.liters for s in supply)),
        "stok_awal_l": stock,
    }
    print(
        f"[{name}] {k['persen_target']}% · kampanye {k['kampanye']} · CIP {k['cip_jam_total']} j "
        f"· blok1 {b1:,} (lantai {floor:,}) · pelanggaran {len(out['pelanggaran_aturan'])} "
        f"· {out['detik']} dtk",
        flush=True,
    )
    return out


def main() -> None:
    data = Path(sys.argv[1])
    out_path = Path(sys.argv[2])
    sec = float(sys.argv[3]) if len(sys.argv) > 3 else 30.0
    base = Params(stage_seconds=sec)
    # Kampanye sependek riwayat butuh slot kampanye lebih banyak per grup.
    short = replace(base, max_campaign_min=HISTORY_RUN_MIN, max_slots=16, chunk_max_min=120)
    results: dict[str, Any] = {"dibuat": datetime.now().isoformat(timespec="seconds")}
    nt, ns, nstock = nov_inputs(data)
    ot, os_, ostock = okt_inputs(data)
    results["okt_riwayat"] = okt_history(data)
    results["okt_riwayat"]["target_pack"] = sum(ot.values())
    print(
        "[okt_riwayat]",
        results["okt_riwayat"]["pack"],
        "pack, CIP",
        results["okt_riwayat"]["cip_jam_total"],
        "j",
        flush=True,
    )
    scenarios = [
        ("nov_dasar", nt, ns, nstock, base),
        ("nov_premix_24000", nt, ns, nstock, replace(base, blend_lph=24_000.0)),
        ("nov_kampanye_2_3_jam", nt, ns, nstock, short),
        # Uji tahan: filler 10% lebih lambat (cadangan kerusakan).
        ("nov_utilisasi_90", nt, ns, nstock, replace(base, utilization=0.90)),
        ("okt_dasar", ot, os_, ostock, base),
        ("okt_kampanye_2_3_jam", ot, os_, ostock, short),
        # Riwayat: "Machine Stop" = langkah awal 11 mnt (sudah dimodelkan); rusak murni
        # (Equipment Fault) 0,9% waktu filler → utilisasi ±97%.
        ("okt_utilisasi_97", ot, os_, ostock, replace(base, utilization=0.97)),
    ]
    only = set(sys.argv[4].split(",")) if len(sys.argv) > 4 else None
    if out_path.exists() and only:
        results = json.loads(out_path.read_text(encoding="utf-8")) | results
    for name, t, s, stock, p in scenarios:
        if only and name not in only:
            continue
        results[name] = run(name, t, s, stock, p)
        out_path.write_text(json.dumps(results, indent=1, default=str), encoding="utf-8")
    print("tersimpan:", out_path)


if __name__ == "__main__":
    main()
