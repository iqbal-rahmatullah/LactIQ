from datetime import UTC, date, datetime, timedelta, timezone

import pytest
from alembic.autogenerate import compare_metadata
from alembic.config import Config
from alembic.runtime.migration import MigrationContext
from sqlalchemy import Engine, inspect
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from alembic import command
from app.db.base import Base
from app.models.plan import WeeklyTarget
from app.models.truck import TruckTrip

WIB = timezone(timedelta(hours=7))


def test_jam_trip_disimpan_dan_dibaca_sebagai_utc(db_session: Session) -> None:
    db_session.add(
        TruckTrip(
            delivery_id="FUT-RDLV-00001",
            delivery_note_no="SJ-01-20261101-F00001",
            farm_id="FARM-01",
            planned_departure_time=datetime(2026, 11, 1, 4, 33, 52, 235000, tzinfo=WIB),
            planned_volume_l=27405,
            eta_delivery_note=datetime(2026, 11, 1, 6, 3, 52, 235000, tzinfo=WIB),
        )
    )
    db_session.flush()
    db_session.expunge_all()

    trip = db_session.get(TruckTrip, "FUT-RDLV-00001")

    assert trip is not None
    assert trip.planned_departure_time == datetime(2026, 10, 31, 21, 33, 52, 235000, tzinfo=UTC)
    assert trip.planned_departure_time.utcoffset() == timedelta(0)
    assert trip.origin == "impor"
    assert trip.no_show is False
    assert trip.actual_arrival_time is None


def test_origin_di_luar_impor_atau_tambahan_ditolak(db_session: Session) -> None:
    jam = datetime(2026, 11, 1, 6, 0, tzinfo=WIB)
    db_session.add(
        TruckTrip(
            delivery_id="FUT-RDLV-00002",
            delivery_note_no="SJ-02-20261101-F00002",
            farm_id="FARM-02",
            planned_departure_time=jam,
            planned_volume_l=27405,
            eta_delivery_note=jam,
            origin="karangan",
        )
    )

    with pytest.raises(IntegrityError):
        db_session.flush()


def _target(proposal_id: str, sku_id: str) -> WeeklyTarget:
    return WeeklyTarget(
        proposal_id=proposal_id,
        week=1,
        week_start_sunday=date(2026, 11, 1),
        sku_id=sku_id,
        product_name="ESL Chocolate",
        pack_size_ml=1000,
        market="EXP",
        target_packs=282456,
        target_volume_l=282456.0,
    )


def test_satu_sku_hanya_sekali_per_minggu(db_session: Session) -> None:
    db_session.add(_target("WPP-0001", "ESL-CH-1000-EXP"))
    db_session.flush()
    db_session.add(_target("WPP-9999", "ESL-CH-1000-EXP"))

    with pytest.raises(IntegrityError):
        db_session.flush()


def test_migrasi_turun_lalu_naik_lagi(alembic_cfg: Config, db_engine: Engine) -> None:
    command.downgrade(alembic_cfg, "base")
    assert "truck_trip" not in inspect(db_engine).get_table_names()

    command.upgrade(alembic_cfg, "head")
    assert {"truck_trip", "weekly_target"} <= set(inspect(db_engine).get_table_names())


def test_migrasi_sama_dengan_model(db_engine: Engine) -> None:
    with db_engine.connect() as conn:
        diff = compare_metadata(MigrationContext.configure(conn), Base.metadata)

    assert diff == []
