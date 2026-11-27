from datetime import date

import pandas as pd

from app.services.neraca import daily_balance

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
