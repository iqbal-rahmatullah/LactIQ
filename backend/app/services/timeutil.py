"""Jam: DB & API = UTC; data mitra, model, dan simulasi = WIB tanpa zona."""

from datetime import UTC, date, datetime, timedelta
from zoneinfo import ZoneInfo

WIB = ZoneInfo("Asia/Jakarta")


def wib_to_utc(dt: datetime) -> datetime:
    """Jam WIB tanpa zona (dari Excel) → UTC berzona. Jam yang sudah berzona hanya dikonversi."""
    aware = dt.replace(tzinfo=WIB) if dt.tzinfo is None else dt
    return aware.astimezone(UTC)


def utc_to_wib(dt: datetime) -> datetime:
    """Jam berzona (DB/API) → WIB tanpa zona."""
    aware = dt if dt.tzinfo is not None else dt.replace(tzinfo=UTC)
    return aware.astimezone(WIB).replace(tzinfo=None)


def production_day(wib: datetime) -> date:
    """Hari produksi mulai 06.00 WIB."""
    return (wib - timedelta(hours=6)).date()
