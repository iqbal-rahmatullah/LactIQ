from typing import Any, Literal

from pydantic import BaseModel, ConfigDict, Field


def nonneg() -> Any:
    return Field(default=None, ge=0)


class AssetBody(BaseModel):
    """Parameter aset; nama kolom = `asset_configuration` (+ `line_dedication`).

    None = tidak berlaku untuk jenis aset ini.
    """

    model_config = ConfigDict(from_attributes=True)

    asset_id: str = Field(min_length=1, max_length=40)
    asset_type: str
    asset_name: str
    compatible_product_family: list[str] = []
    capacity_l: float | None = nonneg()
    input_flow_lph: float | None = nonneg()
    output_flow_lph: float | None = nonneg()
    process_speed_lph: float | None = nonneg()
    holding_time_limit_hours: float | None = nonneg()
    cip_duration_minutes: int | None = nonneg()
    speed_packph: int | None = nonneg()
    source_aseptic_tank_id: str | None = None
    allowed_sku_ids: list[str] | None = None
    pack_size_codes: list[str] | None = None
    max_parallel_transfers: int | None = nonneg()


class ConnectionBody(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    connection_id: str | None = None  # kosong = pipa baru, nomor GCON dibuat server
    source_asset_id: str
    destination_asset_id: str
    max_flow_lph: float | None = nonneg()
    flow_type: str


class PlantConfig(BaseModel):
    """Isi editor Mesin & pipa. `layout` = posisi, grup, dan sisi sambung (milik frontend)."""

    assets: list[AssetBody]
    connections: list[ConnectionBody]
    layout: dict[str, Any] | None = None


class MasterReport(BaseModel):
    aset: int
    pipa: int
    sku: int
    catatan: list[str]


Mode = Literal["riwayat", "tetap"]


class SettingsBody(BaseModel):
    """Aturan & batas. Kunci = field `stores/settings.ts`; batas sama dengan isian di layar."""

    tolerance_time_min: int = Field(120, ge=15, le=480)
    threshold_tolerance_applied_pct: int = Field(75, ge=10, le=100)
    late_tolerance_min: int = Field(30, ge=0, le=240)
    truck_advance_max_min: int = Field(
        60, ge=0, le=180
    )  # atur jam berangkat: maju maks; 0 = mundur saja
    lab_duration_mode: Mode = "riwayat"
    lab_duration_min: int = Field(30, ge=5, le=180)
    eta_history_days: int = Field(30, ge=7, le=180)
    holding_warn_pct: int = Field(80, ge=10, le=100)
    min_level_pct: int = Field(10, ge=0, le=50)
    changeover_variant_min: int = Field(45, ge=0, le=240)
    changeover_size_min: int = Field(60, ge=0, le=240)
    changeover_paper_min: int = Field(15, ge=0, le=240)
    downtime_estimate_mode: Mode = "riwayat"
    downtime_default_min: int = Field(60, ge=5, le=480)
    block_horizon_days: int = Field(3, ge=1, le=7)
    freeze_window_h: float = Field(2, ge=0, le=24)
    utilisation_target_pct: int = Field(85, ge=50, le=100)
    solver_max_seconds: int = Field(30, ge=5, le=120)
    minimal_change: bool = True
