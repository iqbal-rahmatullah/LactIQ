"""Hitung neraca harian per tahap dari log pabrik 01/02/03 (DATA_DIR) lalu simpan ke DB.

Jalankan dari folder backend: `uv run python -m scripts.import_neraca [folder]`.
Membaca Excel besar (±1 menit). Impor ulang mengganti seluruh isi neraca.
"""

import sys
from pathlib import Path

from sqlalchemy.orm import Session

from app.core.config import get_settings
from app.db.session import engine
from app.services.neraca import daily_balance, read_logs, save


def main() -> None:
    folder = Path(sys.argv[1]) if len(sys.argv) > 1 else get_settings().data_dir
    if folder is None:
        raise SystemExit(
            "Isi DATA_DIR di .env atau beri folder: python -m scripts.import_neraca <folder>"
        )
    table = daily_balance(*read_logs(folder))
    with Session(engine) as session, session.begin():
        n = save(session, table)
    full = table[table.complete]
    print(f"{n} hari produksi ({len(full)} lengkap): {table.index.min()} s.d. {table.index.max()}")


if __name__ == "__main__":
    main()
