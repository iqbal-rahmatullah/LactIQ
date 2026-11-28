"""Folder contoh-upload/: file Excel siap upload ke LactIQ (sudah berisi nilai, tidak perlu diisi).

Isi = keluaran generator di dataset/import/ (dibaca dari data mitra, tidak diketik tangan) dengan
nama berurutan sesuai urutan upload, ditambah dua skenario demo:
- skenario_bay_padat.xlsx: jadwal truk padat pola riwayat (make_truck_schedule_padat.py), untuk
  fitur atur jam berangkat supaya bay tidak bentrok;
- skenario_susu_kurang_minggu3.xlsx: target minggu 3 × 1,10 (volume dihitung ulang), untuk alur
  keputusan saat susu kurang (minta truk / mundurkan / kurangi).
Setiap file dicek dengan pembaca impor backend yang sama dengan tombol upload.

Jalankan generator dulu (butuh DATA_DIR), lalu:
    cd backend && uv run python -m scripts.make_contoh_upload
Hasil di luar git (berisi baris data mitra); README.md di folder itu ikut di-commit.
"""

import shutil
from pathlib import Path

import pandas as pd

from app.services.truck_import import read_rows
from app.services.weekly import read_targets

ROOT = Path(__file__).resolve().parents[2]
SRC = ROOT / "dataset" / "import"
OUT = ROOT / "contoh-upload"
COPIES = {
    "1_jadwal_truk_november.xlsx": "jadwal_truk_november.xlsx",
    "2_target_minggu1.xlsx": "target_sku_minggu1.xlsx",
    "3_target_minggu2.xlsx": "target_sku_minggu2.xlsx",
    "4_target_minggu3.xlsx": "target_sku_minggu3.xlsx",
    "5_target_minggu4.xlsx": "target_sku_minggu4.xlsx",
    "skenario_bay_padat.xlsx": "jadwal_truk_november_padat.xlsx",
}
SHORTAGE = 1.10  # target minggu 3 naik 10% → kebutuhan susu melebihi pasokan


def main() -> None:
    missing = [src for src in COPIES.values() if not (SRC / src).exists()]
    if missing:
        raise SystemExit(
            f"Jalankan generator dulu (scripts/make_*.py), belum ada: {', '.join(missing)}"
        )
    OUT.mkdir(exist_ok=True)
    for dst, src in COPIES.items():
        shutil.copyfile(SRC / src, OUT / dst)
    w3 = pd.read_excel(SRC / "target_sku_minggu3.xlsx", sheet_name=0)
    w3["target_packs"] = (w3["target_packs"] * SHORTAGE).round().astype(int)
    w3["target_volume_l"] = w3["target_packs"] * w3["pack_size_ml"] / 1000
    w3.to_excel(
        OUT / "skenario_susu_kurang_minggu3.xlsx", sheet_name="Proposed Planning", index=False
    )

    for f in sorted(OUT.glob("*.xlsx")):
        is_target = "target" in f.name or "susu_kurang" in f.name
        rows = read_targets(f.read_bytes()) if is_target else read_rows(f.read_bytes())
        print(f"✓ {f.name}: {len(rows)} baris lolos pemeriksaan impor")


if __name__ == "__main__":
    main()
