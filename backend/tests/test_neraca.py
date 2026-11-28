from datetime import date

import pandas as pd
import pytest

from app.services.neraca import daily_balance, plan_days
from app.solver.data import Chunk, Placed, Supply

T = pd.Timestamp


def test_neraca_per_hari_produksi_dan_baris_filling_saja() -> None:
    recv = pd.DataFrame(
        {
            "delivery_id": ["A", "B", "C"],
            "received_volume_l": [1000.0, 2000.0, 500.0],
            # 05.59 masih hari produksi sebelumnya
            "degassing_end_time": [
                T("2026-05-01 06:00"),
                T("2026-05-02 05:59"),
                T("2026-05-02 06:00"),
            ],
        }
    )
    proc = pd.DataFrame(
        {
            "activity": ["Storage Filled", "Storage Filled", "Sterilizing"],
            "machine_type": ["SFP Storage Tank", "Aseptic Tank", "Sterilizer"],
            "product_name": ["UHT Full Cream"] * 3,
            "processing_type": ["Thermization / Standardization"] * 3,
            "start_time": [T("2026-05-01 08:00"), T("2026-05-01 09:00"), T("2026-05-01 10:00")],
            "volume_l": [1800.0, 300.0, 1700.0],
        }
    )
    fill = pd.DataFrame(
        {
            "stage": ["Filling", "Packing", "Filling"],
            "activity": ["Running", "Running", "Waiting Transfer"],
            "start_time": [T("2026-05-01 06:00"), T("2026-05-01 06:00"), T("2026-05-01 12:00")],
            "end_time": [T("2026-05-01 12:00"), T("2026-05-01 12:00"), T("2026-05-03 12:00")],
            "total_output_volume_l": [1690.0, 1690.0, 0.0],
            "output_volume_l": [1680.0, 1680.0, 0.0],
            "output_reject_volume_l": [8.0, 8.0, 0.0],
            "output_sampling_volume_l": [2.0, 2.0, 0.0],
            "output_good_packs": [1680, 1680, 0],
        }
    )
    out = daily_balance(recv, proc, fill)
    may1 = out.loc[date(2026, 5, 1)]
    assert may1.trucks == 2 and may1.received_l == 3000.0
    assert may1.sfp_in_l == 1800.0  # Storage Filled aseptic tank tidak dihitung
    assert may1.sterilized_l == 1700.0
    assert may1.filled_l == 1690.0 and may1.good_packs == 1680  # baris Packing tidak dobel
    assert out.loc[date(2026, 5, 2)].received_l == 500.0
    assert bool(may1.complete) and not bool(out.loc[date(2026, 5, 2)].complete)


def test_setara_susu_tangki_simpan_dari_master_lalu_aturan_jenis_proses() -> None:
    recv = pd.DataFrame(
        {
            "delivery_id": ["A"],
            "received_volume_l": [10_000.0],
            "degassing_end_time": [T("2026-05-01 07:00")],
        }
    )
    proc = pd.DataFrame(
        {
            "activity": ["Storage Filled"] * 4,
            "machine_type": ["SFP Storage Tank"] * 4,
            "product_name": ["UHT Chocolate", "ESL Full Cream", "Produk Baru", "Produk Lain"],
            "processing_type": [
                "Chocolate Blending",
                "Thermization / Standardization",
                "Strawberry Blending",
                "WC Preparation",
            ],
            "start_time": [T("2026-05-01 08:00")] * 4,
            "volume_l": [1000.0, 2000.0, 1000.0, 500.0],
        }
    )
    fill = pd.DataFrame(
        {
            "stage": ["Filling"],
            "activity": ["Running"],
            "start_time": [T("2026-05-01 06:00")],
            "end_time": [T("2026-05-02 07:00")],
            "total_output_volume_l": [4000.0],
            "output_volume_l": [4000.0],
            "output_reject_volume_l": [0.0],
            "output_sampling_volume_l": [0.0],
            "output_good_packs": [4000],
        }
    )
    day = daily_balance(recv, proc, fill, {"UHT Chocolate": 0.85, "ESL Full Cream": 1.0}).loc[
        date(2026, 5, 1)
    ]
    assert day.sfp_in_l == 4500.0  # liter produk tetap
    # master per produk (0,85 dan 1,0); produk tanpa master: Blending 0,9, lainnya 1,0
    assert day.sfp_milk_l == pytest.approx(1000 * 0.85 + 2000 + 1000 * 0.9 + 500)


def _placed(key: str, th_start: int, start: int, end: int, liters: float, milk_l: float) -> Placed:
    chunk = Chunk(
        key=key,
        sku_id="UHT-CH-1000-LOC",
        liquid="UHT-CH",
        flavor="CH",
        size_ml=1000,
        market="LOC",
        line="J1",
        fillers=("FL-01",),
        packs=int(liters),  # pack 1 L
        liters=liters,
        milk_l=milk_l,
        kind="wajib",
        order=0,
    )
    return Placed(chunk, "FL-01", start, end, th_start, th_start + 60, None, None, 0)


def test_neraca_rencana_per_hari_produksi_dari_jadwal() -> None:
    """Menit 0 = Minggu 06.00. Kapasitas tangki mentah 210.000 L."""
    supply = [
        Supply(60, 30_000.0, "T1"),
        Supply(120, 30_000.0, "T2"),
        Supply(1440, 20_000.0, "T3"),  # tepat 06.00 → hari kedua
        Supply(7 * 1440, 99_000.0, "T4"),  # minggu berikutnya: tidak dihitung
    ]
    items = [
        _placed("A", th_start=180, start=300, end=420, liters=30_000, milk_l=27_000),
        # filler 05.20–06.40: separuh hari pertama, separuh hari kedua
        _placed("B", th_start=1380, start=1400, end=1480, liters=30_000, milk_l=30_000),
    ]
    days = plan_days(date(2026, 11, 1), items, supply, stock=200_000)
    assert [d.day for d in days] == [date(2026, 11, d) for d in range(1, 8)]

    d0, d1, d6 = days[0], days[1], days[6]
    assert (d0.trucks, d0.received_l, d0.thermizer_l, d0.sfp_in_l) == (2, 60_000, 57_000, 60_000)
    assert (d0.filled_l, d0.packs, d0.surplus_l) == (45_000, 45_000, 3_000)
    assert (d0.raw_start_l, d0.raw_end_l, d0.raw_min_l, d0.raw_max_l) == (
        200_000,
        203_000,
        200_000,
        260_000,
    )
    assert d0.raw_over_h == 22.0  # 07.00 (230.000 L) s.d. 05.00 (turun ke 203.000 L)

    assert (d1.trucks, d1.received_l, d1.thermizer_l, d1.sfp_in_l) == (1, 20_000, 0, 0)
    assert (d1.filled_l, d1.packs, d1.surplus_l) == (15_000, 15_000, 20_000)
    assert (d1.raw_start_l, d1.raw_end_l, d1.raw_min_l, d1.raw_max_l) == (
        203_000,
        223_000,
        203_000,
        223_000,
    )
    assert d1.raw_over_h == 24.0
    assert (d6.received_l, d6.raw_start_l, d6.raw_end_l) == (0, 223_000, 223_000)
