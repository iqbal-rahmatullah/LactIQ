from datetime import date

from pydantic import BaseModel, ConfigDict


class NeracaOut(BaseModel):
    """Liter per tahap satu hari produksi (06.00–06.00). Tahap tanpa log tidak ada di sini."""

    model_config = ConfigDict(from_attributes=True)

    day: date
    trucks: int
    received_l: float
    sfp_in_l: float
    sterilized_l: float
    filled_l: float
    good_l: float
    reject_l: float
    sample_l: float
    good_packs: int
    complete: bool
