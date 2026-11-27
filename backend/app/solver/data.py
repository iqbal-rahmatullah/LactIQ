"""Dataclass masuk/keluar solver.

Waktu = menit bulat sejak titik nol (Minggu 06:00 WIB minggu itu).
"""

from dataclasses import dataclass, field
from typing import Literal

Kind = Literal["wajib", "maju"]

# Full Cream → Cokelat/Stroberi boleh tanpa CIP (cip_rules + konfirmasi juri), jadi ketiganya satu
# kelompok kampanye per keluarga (UHT/ESL). Cokelat ↔ Stroberi dan rasa → Full Cream tetap CIP.
# Skim & WC tidak disebut aturan: tetap kampanye sendiri.
MIXABLE = ("FC", "CH", "ST")
FLAVORED = ("CH", "ST")


def campaign_group(liquid: str) -> str:
    """Kelompok kampanye: `UHT`/`ESL` untuk Full Cream, Cokelat, Stroberi; lainnya produk cair."""
    family, flavor = liquid.split("-")
    return family if flavor in MIXABLE else liquid


@dataclass(frozen=True)
class Demand:
    """Target satu SKU. `floor_packs` = bagian yang diusahakan masuk blok 1 (lantai lunak 3/7 +
    hasil mundur); sisanya boleh dimajukan kalau masih ada waktu dan susu."""

    sku_id: str
    packs: int
    floor_packs: int = 0


@dataclass(frozen=True)
class Supply:
    """Susu siap di tangki mentah (selesai degassing) pada menit `at_min`."""

    at_min: int
    liters: float
    ref: str = ""


@dataclass(frozen=True)
class Chunk:
    """Potongan: bagian target 1 SKU yang muat di 1 isi tangki simpan. Satuan terkecil."""

    key: str
    sku_id: str
    liquid: str
    flavor: str
    size_ml: int
    market: str
    line: str
    fillers: tuple[str, ...]
    packs: int
    liters: float  # liter produk (isi tangki simpan)
    milk_l: float  # liter susu segar (rasa × 0,9)
    kind: Kind
    order: int  # urutan tetap di dalam grup (jalur, produk cair)
    # Produk sudah di tangki simpan sebelum susun ulang (thermizer/premix selesai atau berjalan):
    # (th_start, th_end, blend_start, blend_end) asli. Tanpa susu lagi; boleh pindah filler/jalur
    # yang boleh untuk SKU-nya; wajib selesai dalam batas diam tangki simpan dari th_start.
    prep: tuple[int, int, int | None, int | None] | None = None
    # Alternatif jalur saat jalur asalnya berhenti: kunci potongan asal. Paling banyak satu dari
    # potongan asal & alternatifnya yang dijadwalkan.
    alt_of: str | None = None

    @property
    def weight(self) -> int:
        return 2 if self.kind == "wajib" else 1

    @property
    def group(self) -> tuple[str, str]:
        return (self.line, campaign_group(self.liquid))

    @property
    def flavored(self) -> bool:
        return self.flavor in FLAVORED

    @property
    def blended(self) -> bool:
        return self.flavor in ("CH", "ST")


@dataclass(frozen=True)
class Block:
    """Aset berhenti (downtime) di [start, end).

    `resource`: filler `FL-xx`; jalur `J1`–`J5` (sterilizer, aseptic tank, atau pipa di antaranya;
    jalan lagi setelah CIP); `TH` (thermizer, durasi sudah dikali porsi kapasitas yang hilang);
    tangki simpan `SFP-xx`. `asset` = aset yang dilaporkan PPIC (mis. ST-03 atau CON-014).
    """

    resource: str
    start: int
    end: int
    asset: str = ""


@dataclass(frozen=True)
class Placed:
    """Potongan yang sudah dijadwalkan."""

    chunk: Chunk
    filler: str
    start: int
    end: int
    th_start: int  # thermizer mengisi tangki simpan
    th_end: int
    blend_start: int | None  # premix/mixing (produk berperisa)
    blend_end: int | None
    campaign: int


@dataclass(frozen=True)
class Campaign:
    """Kampanye di 1 jalur; CIP sterilizer & aseptic tank di akhir. `liquid` = kunci kelompok
    (`campaign_group`): Full Cream boleh disambung Cokelat ATAU Stroberi tanpa CIP."""

    id: int
    line: str
    liquid: str
    start: int
    end: int
    cip_end: int


@dataclass(frozen=True)
class Params:
    chunk_l: float = 30_000.0  # isi tangki simpan terkecil
    chunk_max_min: int | None = None  # batas jam filler per potongan (perlu saat kampanye pendek)
    max_campaign_min: int = 12 * 60  # keputusan owner 28 Nov (riwayat: 1 batch/run, maks 2,28 j)
    lag_min: int = 30  # tangki simpan → sterilizer → aseptic tank → filler
    sfp_hold_min: int = 14 * 60  # batas diam tangki simpan (pakai yang ketat)
    blend_lph: float | None = None  # None = premix tidak dibatasi (ikut riwayat, owner 28 Nov)
    utilization: float = 1.0  # % utilisasi filler (cadangan kerusakan, brief "Batasan")
    floor_fraction: float = 3 / 7
    block1_min: int = 72 * 60
    week_min: int = 168 * 60
    stage_seconds: float = 30.0
    fix_seconds: float = 15.0
    workers: int = 8
    freeze_min: int = 120
    dev_weight: int = 5  # penalti geser per menit saat susun ulang
    campaign_weight: int = 100_000  # bobot 1 kampanye (= 1 CIP) di tahap 2
    max_slots: int = 8  # slot kampanye maks per (jalur, produk cair) per blok
    # Jalur boleh menganggur paling lama ini di dalam kampanye (= ganti ukuran terlama). Lebih lama
    # berarti aseptic tank kosong → wajib CIP (CIP_EMPTY) → harus kampanye baru.
    idle_max_min: int = 60


@dataclass
class Problem:
    chunks: list[Chunk]
    horizon: int  # semua kegiatan selesai sebelum menit ini
    t0: int  # kegiatan baru paling awal
    level0: float  # susu di tangki mentah pada t0
    supply: list[Supply]
    params: Params
    fixed: list[Placed] = field(default_factory=list)
    fixed_campaigns: list[Campaign] = field(default_factory=list)
    line_free: dict[str, int] = field(default_factory=dict)
    filler_free: dict[str, int] = field(default_factory=dict)
    old_start: dict[str, int] = field(default_factory=dict)
    # Potongan di jendela freeze yang tangkinya belum diisi: boleh bergeser hanya kalau
    # terpaksa (susu tidak ada); penalti geser 20× lipat.
    soft_frozen: set[str] = field(default_factory=set)
    # Susun ulang: kampanye lama (jalur, produk cair, kunci potongan, id kampanye beku
    # atau None) sebagai urutan jadwal awal; filler lama; slot minimal per grup.
    campaign_plan: list[tuple[str, str, list[str], int | None]] = field(default_factory=list)
    old_filler: dict[str, str] = field(default_factory=dict)
    min_slots: dict[tuple[str, str], int] = field(default_factory=dict)
    blocked: list[Block] = field(default_factory=list)  # aset berhenti


@dataclass
class Solution:
    items: list[Placed]  # termasuk yang dibekukan
    campaigns: list[Campaign]
    stats: dict[str, object] = field(default_factory=dict)
