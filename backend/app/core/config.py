from functools import lru_cache
from pathlib import Path

from pydantic_settings import BaseSettings, SettingsConfigDict

# Compose secrets dipasang di /run/secrets (hanya ada di dalam kontainer).
_SECRETS_DIR = "/run/secrets" if Path("/run/secrets").is_dir() else None


class Settings(BaseSettings):
    """Konfigurasi dari .env dan Compose secrets. Lihat docs/rules/platform.md."""

    model_config = SettingsConfigDict(env_file=".env", secrets_dir=_SECRETS_DIR, extra="ignore")

    app_env: str = "dev"
    database_url: str = "postgresql+psycopg://lactiq@localhost:5432/lactiq"
    cors_origins: list[str] = ["http://localhost:5173"]
    ollama_url: str = "http://localhost:11434"
    ollama_model: str = "qwen3:8b"
    solver_max_seconds: float = 10.0
    # Thread CP-SAT per solve. Lebih dari jumlah core membuat batas waktu solver molor jauh.
    solver_workers: int = 8
    wait_limit_minutes: int = 120
    # Folder dataset mitra (03/04 riwayat, 02 stok awal). Di luar repo karena rahasia.
    data_dir: Path | None = None
    # Folder model ML hasil `python -m app.ml.train` (tidak di-commit).
    model_dir: Path = Path("models")


@lru_cache
def get_settings() -> Settings:
    return Settings()
