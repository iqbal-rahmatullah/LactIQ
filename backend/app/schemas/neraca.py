from datetime import date, datetime

from pydantic import BaseModel, ConfigDict


class NeracaOut(BaseModel):
    """Liter per tahap satu hari produksi (06.00–06.00). Tahap tanpa log tidak ada di sini."""

    model_config = ConfigDict(from_attributes=True)

    day: date
    trucks: int
    received_l: float
    sfp_in_l: float
    sfp_milk_l: float | None  # setara susu segar; None = log diimpor sebelum kolom ini ada
    sterilized_l: float
    filled_l: float
    good_l: float
    reject_l: float
    sample_l: float
    good_packs: int
    complete: bool


class NeracaPlanDay(BaseModel):
    """Satu hari produksi (06.00–06.00) menurut jadwal produksi yang berlaku."""

    day: date
    trucks: int
    received_l: float  # susu siap di tangki mentah (jam susu siap truk)
    thermizer_l: float  # susu segar ditarik thermizer
    sfp_in_l: float  # masuk tangki simpan: liter produk (susu + bahan premix)
    filled_l: float  # diisi filler; potongan yang melewati 06.00 dibagi menurut jam
    packs: int
    surplus_l: float  # selisih pasokan = masuk − ditarik (+ menambah isi tangki mentah)
    raw_start_l: float  # isi tangki mentah 06.00
    raw_end_l: float  # isi tangki mentah 06.00 besok
    raw_min_l: float
    raw_max_l: float
    raw_over_h: float  # jam isi tangki mentah di atas kapasitas


class NeracaPlanOut(BaseModel):
    week: int
    run_id: int
    created_at: datetime
    stock_l: float  # isi tangki mentah Minggu 06.00 (sisa minggu lalu)
    raw_capacity_l: float
    days: list[NeracaPlanDay]
