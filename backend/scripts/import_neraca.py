"""Hitung neraca harian per tahap dari log pabrik 01/02/03 (DATA_DIR) lalu simpan ke DB.

Jalankan dari folder backend: `uv run python -m scripts.import_neraca [folder]`.
Membaca Excel besar (±1 menit). Impor ulang mengganti seluruh isi neraca. Jalankan setelah
`scripts.import_master` supaya setara susu memakai fraksi susu segar dari master.
"""

import sys
from pathlib import Path

from sqlalchemy.orm import Session

from app.core.config import get_settings
from app.db.session import engine
from app.services.neraca import daily_balance, milk_fractions, read_logs, save


def main() -> None:
    folder = Path(sys.argv[1]) if len(sys.argv) > 1 else get_settings().data_dir
    if folder is None:
        raise SystemExit(
            "Isi DATA_DIR di .env atau beri folder: python -m scripts.import_neraca <folder>"
        )
    with Session(engine) as session:
        fractions = milk_fractions(session)
    if not fractions:
        print("Master belum diimpor: setara susu memakai aturan jenis proses (Blending 0,9).")
    table = daily_balance(*read_logs(folder), fractions)
    with Session(engine) as session, session.begin():
        n = save(session, table)
    full = table[table.complete]
    print(f"{n} hari produksi ({len(full)} lengkap): {table.index.min()} s.d. {table.index.max()}")
    share = full.sfp_milk_l.sum() / full.received_l.sum()
    print(f"Hari lengkap: {share:.1%} susu diterima masuk tangki simpan (setara susu).")


if __name__ == "__main__":
    main()
