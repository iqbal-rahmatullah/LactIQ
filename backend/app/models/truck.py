from datetime import datetime

from sqlalchemy import CheckConstraint, false
from sqlalchemy.orm import Mapped, mapped_column

from app.db.base import Base


class TruckTrip(Base):
    """Satu trip truk susu.

    Kolom jadwal = 6 kolom file mitra (sheet Future Supply). Kolom jam asli dari tombol
    hari H memakai nama yang sama dengan `03_Milk_Receiving_History.xlsx`.
    """

    __tablename__ = "truck_trip"
    __table_args__ = (
        CheckConstraint("origin IN ('impor', 'tambahan')", name="origin"),
        CheckConstraint("lab_result IN ('lolos', 'gagal')", name="lab_result"),
    )

    # Jadwal (dari Excel)
    delivery_id: Mapped[str] = mapped_column(primary_key=True)
    delivery_note_no: Mapped[str]
    farm_id: Mapped[str]
    planned_departure_time: Mapped[datetime] = mapped_column(index=True)
    planned_volume_l: Mapped[int]
    eta_delivery_note: Mapped[datetime]
    origin: Mapped[str] = mapped_column(default="impor", server_default="impor")
    # Jam berangkat sebelum dimundurkan supaya bay tidak bentrok (None = belum pernah digeser).
    original_departure_time: Mapped[datetime | None]

    # Jam asli (dari tombol hari H)
    actual_departure_time: Mapped[datetime | None]
    actual_arrival_time: Mapped[datetime | None]
    # Perkiraan tiba LactIQ tepat sebelum tombol Tiba: dasar tanda "lebih awal X mnt".
    expected_arrival_time: Mapped[datetime | None]
    # PPIC memilih "Majukan susu" (truk lebih awal, ada bay kosong).
    advanced_at: Mapped[datetime | None]
    weigh_in_time: Mapped[datetime | None]
    gross_weight_kg: Mapped[float | None]
    sampling_start_time: Mapped[datetime | None]
    sampling_end_time: Mapped[datetime | None]
    lab_release_time: Mapped[datetime | None]
    lab_result: Mapped[str | None]
    bay_id: Mapped[str | None]
    # Bay yang dipesan otomatis saat Tiba (nomor terkecil yang kosong saat perkiraan lab lolos).
    reserved_bay_id: Mapped[str | None]
    bay_entry_time: Mapped[datetime | None]
    degassing_id: Mapped[str | None]
    degassing_start_time: Mapped[datetime | None]
    degassing_end_time: Mapped[datetime | None]
    # Tangki susu mentah tujuan saat Selesai degassing (pompa); None = lewat DG-02 / belum.
    tank_id: Mapped[str | None]
    weigh_out_time: Mapped[datetime | None]
    tare_weight_kg: Mapped[float | None]
    received_volume_l: Mapped[float | None]
    no_show: Mapped[bool] = mapped_column(default=False, server_default=false())
