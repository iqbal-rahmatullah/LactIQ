from datetime import datetime
from typing import Any, Literal

from pydantic import BaseModel, ConfigDict, Field

from app.schemas.trace import SourceShare


class ItemOut(BaseModel):
    """Satu potongan terjadwal (≤ 1 isi tangki simpan)."""

    model_config = ConfigDict(from_attributes=True)

    kunci: str
    sku_id: str
    produk_cair: str
    jalur: str
    sterilizer: str
    aseptic_tank: str
    filler: str
    tangki_simpan: str
    blok: int
    jenis: str  # wajib | maju (dimajukan dari blok berikutnya)
    kampanye: int
    pack: int
    liter: float
    susu_l: float
    mulai: datetime
    selesai: datetime
    thermizer_mulai: datetime
    thermizer_selesai: datetime
    premix_mulai: datetime | None
    premix_selesai: datetime | None


class OrderOut(BaseModel):
    """Yang dilihat PPIC: potongan berurutan dari SKU sama di filler sama, digabung."""

    filler: str
    sku_id: str
    pack: int
    mulai: datetime
    selesai: datetime
    blok: int
    kampanye: int
    potongan: int
    dimajukan: bool


class CampaignOut(BaseModel):
    no: int
    blok: int
    jalur: str
    sterilizer: str
    aseptic_tank: str
    produk_cair: str
    mulai: datetime
    selesai: datetime
    cip_selesai: datetime


class ScheduleOut(BaseModel):
    run_id: int
    minggu: int
    status: str
    jenis: str
    alasan: str
    dibuat: datetime
    mulai_minggu: datetime
    blok_dikunci: int
    ringkasan: dict[str, Any]
    order: list[OrderOut]
    kampanye: list[CampaignOut]
    potongan: list[ItemOut]
    usulan_menunggu: list[int]


class LockIn(BaseModel):
    blok: Literal[1, 2]


class ImpactItem(BaseModel):
    kunci: str
    sku_id: str
    filler: str
    mulai: datetime
    pack: int


class MilkImpactOut(BaseModel):
    """Case 3: dampak perkiraan susu siap terbaru ke jadwal yang berlaku."""

    minggu: int
    run_id: int
    status: Literal["aman", "mundur", "maju"]
    pesan: str
    susu_sekarang_l: float
    pertama_kurang: datetime | None
    kurang_l: float
    potongan_terdampak: list[ImpactItem]
    maju_menit: int
    truk: list[str]


Reason = Literal[
    "susu_kurang", "susu_telat", "susu_lebih_awal", "mesin_berhenti", "mesin_jalan_lagi", "manual"
]


class ProposalIn(BaseModel):
    alasan: Reason
    catatan: str = Field(default="", max_length=300)


ChangeKind = Literal[
    "geser",
    "dijeda",
    "pindah_filler",
    "pindah_jalur",
    "dimajukan",
    "ke_blok_berikutnya",
    "dikurangi",
    "belum_terjadwal",
]


class ChangeOut(BaseModel):
    kunci: str
    sku_id: str
    jenis: ChangeKind
    blok: int
    filler_lama: str | None
    filler_baru: str | None
    mulai_lama: datetime | None
    mulai_baru: datetime | None
    geser_menit: int
    pack: int


class ProposalOut(BaseModel):
    run_id: int
    minggu: int
    status: str
    alasan: str
    dibuat: datetime
    ringkasan: str
    perubahan: list[ChangeOut]
    kpi_lama: dict[str, Any]
    kpi_baru: dict[str, Any]


class DowntimeReasonOut(BaseModel):
    alasan: str
    median_menit: int
    p75_menit: int
    kejadian: int


class DowntimeReasonsOut(BaseModel):
    """Pilihan alasan berhenti per aset + lama berhenti dari riwayat (acuan perkiraan selesai)."""

    aset: str
    jenis: str
    alasan: list[DowntimeReasonOut]
    default_menit: int


class DowntimeIn(BaseModel):
    aset: str = Field(min_length=2, max_length=20)  # mis. FL-05, ST-03, SFP-07, CON-014
    alasan: str = Field(min_length=1, max_length=80)
    mulai: datetime | None = None  # WIB; kosong = sekarang
    perkiraan_selesai: datetime | None = None  # WIB; kosong = median riwayat alasan itu
    catatan: str = Field(default="", max_length=300)


class DowntimeDoneIn(BaseModel):
    selesai: datetime | None = None  # WIB; kosong = sekarang


class DowntimeOut(BaseModel):
    id: int
    minggu: int
    aset: str
    jenis: str
    alasan: str
    mulai: datetime
    perkiraan_selesai: datetime
    selesai: datetime | None
    sumber_perkiraan: str
    catatan: str
    usulan_id: int | None
    dijadwalkan: bool  # False = di luar jadwal produksi CP-SAT (receiving, separator, cream/premix)


class DowntimeResult(BaseModel):
    """Downtime tersimpan + usulan susun ulang (None kalau belum ada jadwal / tidak perlu)."""

    downtime: DowntimeOut
    usulan: ProposalOut | None


# ---- Tampilan versi jadwal untuk frontend (jalur, kampanye per rasa, slot filler, kurva) ----
class JalurOut(BaseModel):
    path_id: str
    sterilizer: str
    aseptic_tank: str
    fillers: list[str]
    gap_min: int  # CIP sterilizer & aseptic tank di akhir kampanye
    hold_min: int  # batas diam aseptic tank


class RunVersiOut(BaseModel):
    sku_id: str
    filler: str
    menit: int
    packs: int


class SlotVersiOut(BaseModel):
    filler: str
    jenis: Literal["siap", "isi", "ganti"]
    mulai: datetime
    selesai: datetime
    sku_id: str | None
    packs: int


class KampanyeVersiOut(BaseModel):
    """Satu ruas rasa dalam kampanye (Full Cream → Cokelat tampil dua ruas; CIP hanya di ruas
    terakhir: `cip_selesai` = `selesai` untuk ruas yang disambung tanpa CIP)."""

    kode: str
    path_id: str
    cairan: str
    mulai: datetime
    selesai: datetime
    cip_selesai: datetime
    mulai_menit: int
    selesai_menit: int
    susu_l: float
    packs: int
    runs: list[RunVersiOut]
    slots: list[SlotVersiOut]


class SkuCoverOut(BaseModel):
    sku_id: str
    nama: str
    target: int
    terjadwal: int


class KurvaOut(BaseModel):
    jam: datetime
    siap_l: float  # stok awal + susu truk yang sudah siap (kumulatif)
    pakai_l: float  # susu yang ditarik thermizer (kumulatif)


class MetrikOut(BaseModel):
    cakupan_pack: float  # 0–1
    cakupan_liter: float
    sku_penuh: int
    sku_total: int
    kampanye: int
    ganti_jam: float
    filler_jalan_jam: float
    susu_sisa_min_l: float | None
    susu_buang_l: float
    cakupan_greedy: float | None
    batas_atas: float | None
    status_solver: str
    detik: float
    cip_jam: float
    cip_sterilizer_kali: int


class JadwalVersiOut(BaseModel):
    id: int
    minggu: int
    status: Literal["usulan", "berlaku", "arsip"]
    sumber: Literal["penjadwal", "manual"]
    induk_id: int | None
    basi: bool  # usulan yang dasarnya sudah bukan jadwal berlaku
    dibuat: datetime
    disetujui: datetime | None
    mulai: datetime
    selesai: datetime
    alasan: str
    blok_dikunci: int
    jalur: list[JalurOut]
    kampanye: list[KampanyeVersiOut]
    nama_cairan: dict[str, str]
    sku: list[SkuCoverOut]
    kurva: list[KurvaOut]
    metrik: MetrikOut
    catatan: list[str]


class JadwalBundle(BaseModel):
    berlaku: JadwalVersiOut | None
    usulan: JadwalVersiOut | None


class GeserIn(BaseModel):
    kode: str
    menit: int


class DrafIn(BaseModel):
    """Hasil seret manual: kampanye (kode ruas) digeser sekian menit di jalurnya."""

    dasar_id: int
    geser: list[GeserIn]


class PelanggaranOut(BaseModel):
    aturan: str
    pesan: str
    aset: str | None
    jam: datetime | None


class CekOut(BaseModel):
    pelanggaran: list[PelanggaranOut]
    metrik: MetrikOut


class JejakKampanyeOut(BaseModel):
    """Truk yang susunya diperkirakan masuk ke ruas kampanye ini (paling lama siap dipakai dulu)."""

    kampanye: KampanyeVersiOut
    nama: str
    sumber: list[SourceShare]


class PakaiTrukOut(BaseModel):
    kampanye: KampanyeVersiOut
    nama: str
    liter: int


class JejakTrukOut(BaseModel):
    delivery_id: str
    farm_id: str
    volume_l: int
    siap: datetime
    tangki_id: str | None  # tangki susu mentah tercatat (Selesai degassing)
    langsung: bool  # lewat DG-02: langsung ke thermizer (tercatat)
    tercatat: bool  # `siap` = jam selesai pompa asli; False = perkiraan saat jadwal disusun
    dipakai: list[PakaiTrukOut]
    dipakai_mulai: datetime | None
    dipakai_selesai: datetime | None
    sisa_l: int
    pack_ditahan: int
    pack_satu_hari: int
