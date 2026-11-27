"""Isi master truk tangki dari riwayat `03_Milk_Receiving_History.xlsx` (DATA_DIR).

Jalankan dari folder backend: `uv run python -m scripts.seed_tankers`.
Tanker yang sudah ada tidak ditimpa.
"""

import pandas as pd
from sqlalchemy.orm import Session

from app.core.config import get_settings
from app.db.session import engine
from app.models.tanker import Tanker
from app.services.tankers import tankers_from_history


def main() -> None:
    data_dir = get_settings().data_dir
    if data_dir is None:
        raise SystemExit("Isi DATA_DIR di .env dulu (folder dataset mitra)")
    rows = tankers_from_history(pd.read_excel(data_dir / "03_Milk_Receiving_History.xlsx"))
    with Session(engine) as session:
        added = 0
        for r in rows:
            if session.get(Tanker, r.tanker_id) is None:
                session.add(Tanker(**r.model_dump()))
                added += 1
        session.commit()
    print(f"{len(rows)} tanker di riwayat, {added} ditambahkan")


if __name__ == "__main__":
    main()
