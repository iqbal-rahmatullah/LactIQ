from datetime import datetime

from pydantic import BaseModel


class RawTankTruckOut(BaseModel):
    """Truk yang susunya masih di tangki: jam & volume masuk tercatat, sisa perkiraan."""

    delivery_id: str
    farm_id: str
    masuk: datetime  # jam selesai pompa (tombol Selesai degassing)
    volume_l: int  # volume resmi timbang keluar; sebelum timbang keluar = volume rencana
    sisa_l: int  # perkiraan setelah dikurangi tarikan thermizer


class RawTankOut(BaseModel):
    tank_id: str
    nama: str
    degasser: list[str]  # degasser yang mengalirkan susu ke tangki ini (pipa master)
    kapasitas_l: int | None
    batas_diam_jam: float | None
    isi_l: int  # perkiraan = masuk_l − keluar_l
    persen: float  # isi / kapasitas (bisa > 1)
    masuk_l: int  # tercatat: susu truk yang masih (sebagian) ada di tangki
    keluar_l: int  # perkiraan: bagian susu truk itu yang sudah ditarik thermizer
    umur_tertua_jam: float | None  # susu tertua yang masih di tangki
    truk: list[RawTankTruckOut]
    peringatan: list[str]


class RawTanksOut(BaseModel):
    sekarang: datetime
    jadwal_id: int | None  # jadwal berlaku yang dipakai memperkirakan susu keluar
    tangki: list[RawTankOut]
    catatan: list[str]
