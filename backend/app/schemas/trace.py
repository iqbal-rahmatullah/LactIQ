from datetime import datetime

from pydantic import BaseModel


class SourceShare(BaseModel):
    delivery_id: str | None  # None = sisa stok awal minggu (truk minggu lalu)
    farm_id: str | None
    siap: datetime | None
    volume_l: int
    liter: int  # perkiraan liter sumber ini di kampanye
    porsi: float
    tangki_id: str | None  # tangki susu mentah tercatat (Selesai degassing)
    langsung: bool  # lewat DG-02: langsung ke thermizer (tercatat)
    tercatat: bool  # `siap` = jam selesai pompa asli; False = perkiraan saat jadwal disusun
