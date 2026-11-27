from typing import Any

from sqlalchemy import ForeignKey, String
from sqlalchemy.dialects.postgresql import ARRAY, JSONB
from sqlalchemy.orm import Mapped, mapped_column

from app.db.base import Base


class Asset(Base):
    """Satu aset dari `asset_configuration` (+ `line_dedication` untuk filling line).

    N/A di file mitra = NULL (parameter tidak berlaku untuk jenis aset ini).
    """

    __tablename__ = "asset"

    asset_id: Mapped[str] = mapped_column(primary_key=True)
    asset_type: Mapped[str]
    asset_name: Mapped[str]
    compatible_product_family: Mapped[list[str]] = mapped_column(ARRAY(String))
    capacity_l: Mapped[float | None]
    input_flow_lph: Mapped[float | None]
    output_flow_lph: Mapped[float | None]
    process_speed_lph: Mapped[float | None]
    holding_time_limit_hours: Mapped[float | None]
    cip_duration_minutes: Mapped[int | None]
    speed_packph: Mapped[int | None]
    source_aseptic_tank_id: Mapped[str | None]
    allowed_sku_ids: Mapped[list[str] | None] = mapped_column(ARRAY(String))
    pack_size_codes: Mapped[list[str] | None] = mapped_column(ARRAY(String))
    # Tidak ada di data mitra; diisi PPIC lewat editor kalau perlu.
    max_parallel_transfers: Mapped[int | None]


class AssetConnection(Base):
    """Satu pipa dari `asset_connections`."""

    __tablename__ = "asset_connection"

    connection_id: Mapped[str] = mapped_column(primary_key=True)
    source_asset_id: Mapped[str] = mapped_column(ForeignKey("asset.asset_id", ondelete="CASCADE"))
    destination_asset_id: Mapped[str] = mapped_column(
        ForeignKey("asset.asset_id", ondelete="CASCADE")
    )
    max_flow_lph: Mapped[float | None]
    flow_type: Mapped[str]


class FinishedSku(Base):
    """SKU jadi (`finished_sku_catalog` + `product_catalog` + `pack_size_codes`)."""

    __tablename__ = "finished_sku"

    finished_sku_id: Mapped[str] = mapped_column(primary_key=True)
    liquid_sku_id: Mapped[str]
    product_name: Mapped[str]
    product_family: Mapped[str]
    flavour: Mapped[str]
    pack_size_code: Mapped[str]
    pack_ml: Mapped[int]
    market_variant: Mapped[str]
    fresh_milk_fraction: Mapped[float]
    # Filling line yang boleh (`line_finished_sku_compatibility`, eligible = Y).
    lines: Mapped[list[str]] = mapped_column(ARRAY(String))


class AppSetting(Base):
    """Aturan & batas serta tata letak editor. Kunci aturan = nama field `stores/settings.ts`."""

    __tablename__ = "app_setting"

    key: Mapped[str] = mapped_column(primary_key=True)
    value: Mapped[Any] = mapped_column(JSONB)
