"""Error domain → JSON {"detail": …} lewat exception handler di main.py."""

from app.schemas.truck import RowError


class ImportFailed(Exception):
    """File import ditolak; tidak ada baris yang disimpan."""

    def __init__(self, detail: str, rows: list[RowError] | None = None) -> None:
        super().__init__(detail)
        self.detail, self.rows = detail, rows or []


class NotFound(Exception):
    pass


class Conflict(Exception):
    """Permintaan bertentangan dengan keadaan sekarang (mis. tombol di luar urutan)."""


class Invalid(Exception):
    """Isian tidak masuk akal (mis. berat timbang keluar ≥ timbang masuk)."""
