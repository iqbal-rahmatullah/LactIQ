import os
from collections.abc import Iterator
from pathlib import Path

import pytest
from alembic.config import Config
from sqlalchemy import Engine, create_engine
from sqlalchemy.orm import Session

from alembic import command

# Tes DB butuh Postgres sungguhan (timestamptz). Contoh lokal:
# docker run -d --name lactiq-test-db -e POSTGRES_USER=lactiq -e POSTGRES_PASSWORD=lactiq \
#   -e POSTGRES_DB=lactiq_test -p 55432:5432 postgres:18-alpine
# TEST_DATABASE_URL=postgresql+psycopg://lactiq:lactiq@localhost:55432/lactiq_test uv run pytest
TEST_DB = os.environ.get("TEST_DATABASE_URL")


@pytest.fixture(scope="session")
def alembic_cfg() -> Config:
    if not TEST_DB:
        pytest.skip("TEST_DATABASE_URL tidak diisi, tes DB dilewati")
    cfg = Config(Path(__file__).parents[1] / "alembic.ini")
    cfg.set_main_option("sqlalchemy.url", TEST_DB.replace("%", "%%"))
    command.upgrade(cfg, "head")
    return cfg


@pytest.fixture(scope="session")
def db_engine(alembic_cfg: Config) -> Iterator[Engine]:
    assert TEST_DB
    engine = create_engine(TEST_DB, connect_args={"options": "-c timezone=utc"})
    yield engine
    engine.dispose()


@pytest.fixture
def db_session(db_engine: Engine) -> Iterator[Session]:
    """Satu tes = satu transaksi yang di-rollback, jadi DB uji tetap bersih."""
    with db_engine.connect() as conn:
        trans = conn.begin()
        session = Session(bind=conn, join_transaction_mode="create_savepoint")
        yield session
        session.close()
        trans.rollback()
