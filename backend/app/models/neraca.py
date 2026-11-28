from datetime import date

from sqlalchemy.orm import Mapped, mapped_column

from app.db.base import Base


class NeracaDay(Base):
    """Volume per tahap satu hari produksi (06.00–06.00) dari log pabrik 01/02/03 (#54).

    Bay, degassing, tangki mentah, thermizer, dan separator tidak punya log isi,
    jadi tidak ada kolomnya.
    """

    __tablename__ = "neraca_day"

    day: Mapped[date] = mapped_column(primary_key=True)
    trucks: Mapped[int]
    received_l: Mapped[float]  # 03: volume resmi truk yang selesai degassing hari itu
    sfp_in_l: Mapped[float]  # 02: Storage Filled di tangki simpan
    sfp_milk_l: Mapped[float | None]  # sfp_in_l dalam setara susu segar (None = impor ulang)
    sterilized_l: Mapped[float]  # 02: Sterilizing
    filled_l: Mapped[float]  # 01: baris Filling yang Running (baik + reject + sampel)
    good_l: Mapped[float]
    reject_l: Mapped[float]
    sample_l: Mapped[float]
    good_packs: Mapped[int]
    complete: Mapped[bool]  # False = log hari itu terpotong (akhir data)
