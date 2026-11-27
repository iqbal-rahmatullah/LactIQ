"""Data master pabrik untuk penjadwal.

SEMENTARA hard-code dari CSV master mitra (`dataset/Dataset/asset_configuration.csv`,
`asset_connections.csv`, `line_dedication.csv`, `product_catalog.csv`, `changeover_rules.csv`).
Nanti diganti parameter dinamis; semua angka mesin yang dipakai solver hanya ada di file ini.
"""

from dataclasses import dataclass


@dataclass(frozen=True)
class Line:
    """Jalur tetap: sterilizer → aseptic tank → 2 filler (asset_connections)."""

    id: str
    sterilizer: str
    aseptic_tank: str
    sterilizer_lph: int
    aseptic_out_lph: int
    cip_min: int  # CIP sterilizer = CIP aseptic tank jalur ini
    fillers: tuple[str, ...]


LINES: dict[str, Line] = {
    "J1": Line("J1", "ST-01", "AT-01", 24_000, 22_000, 100, ("FL-01", "FL-02")),
    "J2": Line("J2", "ST-02", "AT-02", 24_000, 22_000, 100, ("FL-03", "FL-04")),
    "J3": Line("J3", "ST-03", "AT-03", 28_000, 26_000, 110, ("FL-05", "FL-06")),
    "J4": Line("J4", "ST-04", "AT-04", 20_000, 18_000, 110, ("FL-07", "FL-08")),
    "J5": Line("J5", "ST-05", "AT-05", 16_000, 12_000, 110, ("FL-09", "FL-10")),
}
FILLER_LINE: dict[str, str] = {f: line.id for line in LINES.values() for f in line.fillers}

# line_dedication.csv: kecepatan pack/jam (konstan apa pun ukurannya).
FILLER_SPEED: dict[str, int] = {
    "FL-01": 12_000,
    "FL-02": 10_000,
    "FL-03": 12_000,
    "FL-04": 10_000,
    "FL-05": 14_000,
    "FL-06": 12_000,
    "FL-07": 10_000,
    "FL-08": 30_000,
    "FL-09": 24_000,
    "FL-10": 24_000,
}
_ESL = ("ESL-FC", "ESL-CH", "ESL-ST")
_UHT = ("UHT-FC", "UHT-CH", "UHT-ST")
FILLER_LIQUIDS: dict[str, tuple[str, ...]] = {
    "FL-01": _ESL,
    "FL-02": _ESL,
    "FL-03": _ESL,
    "FL-04": _ESL,
    "FL-05": _UHT,
    "FL-06": _UHT,
    "FL-07": ("UHT-WC", "UHT-SK"),
    "FL-08": _UHT,
    "FL-09": _UHT,
    "FL-10": _UHT,
}
FILLER_SIZES: dict[str, tuple[int, ...]] = {
    "FL-01": (1000, 950, 320),
    "FL-02": (1000, 950),
    "FL-03": (1000, 950),
    "FL-04": (1000, 950),
    "FL-05": (1000, 950),
    "FL-06": (1000, 950),
    "FL-07": (1000,),
    "FL-08": (250, 200),
    "FL-09": (250, 200),
    "FL-10": (250, 200),
}
# product_catalog.csv: ukuran yang boleh per produk cair.
LIQUID_SIZES: dict[str, tuple[int, ...]] = {
    "ESL-FC": (1000, 950, 320),
    "ESL-CH": (1000, 950, 320),
    "ESL-ST": (1000, 950),
    "UHT-FC": (1000, 950, 250, 200),
    "UHT-CH": (1000, 950, 250, 200),
    "UHT-ST": (1000, 950, 250, 200),
    "UHT-WC": (1000,),
    "UHT-SK": (1000,),
}

# Urutan rasa kampanye per jalur (dipakai jadwal awal). Full Cream dulu: CIP rasa hanya wajib
# untuk Cokelat/Stroberi → Full Cream dan Cokelat ↔ Stroberi (cip_rules.csv).
FLAVOR_ORDER: dict[str, tuple[str, ...]] = {
    "J1": ("FC", "CH", "ST"),
    "J2": ("FC", "CH", "ST"),
    "J3": ("FC", "CH", "ST"),
    "J4": ("SK", "WC", "FC", "CH", "ST"),
    "J5": ("FC", "CH", "ST"),
}


@dataclass(frozen=True)
class SfpTank:
    id: str
    capacity_l: int
    holding_h: int
    skim_ok: bool  # SFP-13..15 tidak untuk UHT Skim


SFP_TANKS: tuple[SfpTank, ...] = tuple(
    SfpTank(f"SFP-{i:02d}", cap, 18 if i <= 10 else 14, i <= 12)
    for i, cap in zip(range(1, 16), [30_000, 35_000, 40_000, 45_000, 50_000] * 3, strict=True)
)

THERMIZER_LPH = 25_000 + 33_000  # TH-01 + TH-02
# Produk berperisa lewat premix → mixing. Master: PREMIX-01 12.000 L/jam + cream CRT 2 × 6.000.
# Default 24.000 L/jam: cocok dengan riwayat (±3,3 jt L berperisa/minggu); 12.000 tidak cocok.
BLEND_LPH = 12_000 + 2 * 6_000

SFP_CIP_MIN = 80
FILLER_CIP_MIN = 60
STARTUP_MIN = (
    11  # langkah awal filler tiap mulai jalan (riwayat: 7.053 Machine Stop = 7.053 Running)
)
CHANGE_VARIANT_MIN = 45  # rasa berubah (dalam kampanye tidak terjadi: 1 kampanye = 1 produk cair)
CHANGE_SIZE_MIN = 60
CHANGE_PAPER_MIN = 15

FULL_MILK_FLAVORS = {"FC", "WC", "SK"}  # 100% susu; rasa (CH, ST) 90%


def parse_sku(sku_id: str) -> tuple[str, str, int, str]:
    """`ESL-CH-1000-EXP` → (produk cair `ESL-CH`, rasa `CH`, 1000 ml, market `EXP`)."""
    family, flavor, size, market = sku_id.split("-")
    return f"{family}-{flavor}", flavor, int(size), market


def milk_fraction(flavor: str) -> float:
    return 1.0 if flavor in FULL_MILK_FLAVORS else 0.9


def eligible_fillers(sku_id: str) -> tuple[str, ...]:
    liquid, _, size, _ = parse_sku(sku_id)
    if size not in LIQUID_SIZES.get(liquid, ()):
        return ()
    return tuple(f for f in FILLER_SPEED if liquid in FILLER_LIQUIDS[f] and size in FILLER_SIZES[f])
