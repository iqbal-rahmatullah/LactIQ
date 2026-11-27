from sqlalchemy.orm import Mapped, mapped_column

from app.db.base import Base


class Tanker(Base):
    """Master truk tangki. Tanpa berat: volume selalu timbang masuk − timbang keluar."""

    __tablename__ = "tanker"

    tanker_id: Mapped[str] = mapped_column(primary_key=True)
    farm_id: Mapped[str]
    plate_no: Mapped[str]
