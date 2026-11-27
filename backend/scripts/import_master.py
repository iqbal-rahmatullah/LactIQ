"""Impor master final mitra (aset, pipa, SKU jadi, aturan ganti produk) dari DATA_DIR ke DB.

Jalankan dari folder backend: `uv run python -m scripts.import_master [folder]`.
Impor ulang file yang sama menghasilkan isi yang sama; satu isian salah → tidak ada yang disimpan.
"""

import sys
from pathlib import Path

from sqlalchemy.orm import Session

from app.core.config import get_settings
from app.core.errors import ImportFailed
from app.db.session import engine
from app.services.master import import_master, read_master


def main() -> None:
    folder = Path(sys.argv[1]) if len(sys.argv) > 1 else get_settings().data_dir
    if folder is None:
        raise SystemExit(
            "Isi DATA_DIR di .env atau beri folder: python -m scripts.import_master <folder>"
        )
    try:
        master = read_master(folder)
    except ImportFailed as e:
        print(e.detail)
        for r in e.rows:
            print(f"  baris {r.baris} · {r.kolom}: {r.alasan}")
        raise SystemExit(1) from e
    with Session(engine) as session, session.begin():
        report = import_master(session, master)
    print(f"Master diimpor: {report.aset} aset, {report.pipa} pipa, {report.sku} SKU jadi")
    for note in report.catatan:
        print(f"  catatan: {note}")


if __name__ == "__main__":
    main()
