# ruff: noqa: E501  (judul kolom CSV mitra ditulis utuh)
from collections.abc import Iterator
from pathlib import Path

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.core.errors import ImportFailed
from app.db.session import get_session
from app.main import app
from app.models.master import Asset, AssetConnection, FinishedSku
from app.services.master import import_master, read_master

ASSETS = """asset_id,asset_type,compatible_product_family,capacity_l,input_flow_lph,output_flow_lph,process_speed_lph,holding_time_limit_hours,cip_duration_minutes,speed_packph,asset_name
RT-INPUT,Road Tanker Delivery Boundary,,N/A,N/A,N/A,N/A,N/A,N/A,N/A,Boundary
1-Sep,Separation / Standardization,,N/A,1000,1000,1000,N/A,90,N/A,Separator
SFP-01,SFP Storage Tank,UHT,1000,500,500,N/A,18,80,N/A,SFP
ST-01,Sterilizer,UHT,N/A,800,800,800,N/A,110,N/A,Sterilizer
AT-01,Aseptic Tank,UHT,500,800,700,N/A,8,110,N/A,Aseptic
FL-01,Filling Line,UHT,N/A,600,600,N/A,N/A,60,1200,Filler
"""
FILES = {
    "asset_configuration.csv": ASSETS,
    "asset_connections.csv": """connection_id,source_asset_id,destination_asset_id,via_asset_id,max_flow_lph,flow_type
GCON-001,RT-INPUT,1-Sep,,1000,main_milk
GCON-002,1-Sep,SFP-01,,1000,main_milk
GCON-003,SFP-01,ST-01,,800,to_sterilization
GCON-004,ST-01,AT-01,,800,sterilized_product
GCON-005,AT-01,FL-01,,600,aseptic_supply
""",
    "line_dedication.csv": """line_id,allowed_sku_ids,pack_size_codes,source_aseptic_tank_id,speed_packph
FL-01,UHT-FC;UHT-CH,LARGE_A,AT-01,1200
""",
    "changeover_rules.csv": """rule_id,precedence,condition,activity,duration_minutes,additional_note
VARIANT,FIRST,a,Variant Changeover,40,
SIZE,SECOND,b,Size Change,55,
PAPER,THIRD,c,Paper Change,10,
""",
    "cip_rules.csv": """rule_id,trigger,asset_scope,requirement
CIP_FLAVOUR,t,s,r
CIP_CH_ST,t,s,r
CIP_END_PRODUCTION,t,s,r
CIP_EMPTY,t,s,r
CIP_DEDUP,t,s,r
""",
    "product_catalog.csv": """sku_id,product_name,product_family,flavour,allowed_pack_size_codes,market_variants
UHT-FC,UHT Full Cream,UHT,Full Cream,LARGE_A,LOCAL
UHT-CH,UHT Chocolate,UHT,Chocolate,LARGE_A,LOCAL
""",
    "pack_size_codes.csv": """pack_size_code,description,exact_size_ml
LARGE_A,Besar,1000
""",
    "finished_sku_catalog.csv": """finished_sku_id,liquid_sku_id,pack_size_code,market_variant
UHT-FC-1000-LOCAL,UHT-FC,LARGE_A,LOCAL
UHT-CH-1000-LOCAL,UHT-CH,LARGE_A,LOCAL
""",
    "line_finished_sku_compatibility.csv": """line_id,finished_sku_id,liquid_sku_id,pack_size_code,market_variant,eligible
FL-01,UHT-FC-1000-LOCAL,UHT-FC,LARGE_A,LOCAL,Y
FL-01,UHT-CH-1000-LOCAL,UHT-CH,LARGE_A,LOCAL,Y
""",
}


def write(folder: Path, **override: str) -> Path:
    for name, text in {**FILES, **override}.items():
        (folder / name).write_text(text, encoding="utf-8-sig")
    return folder


def test_master_sintetis_terbaca_dengan_alias_separator(tmp_path: Path) -> None:
    m = read_master(write(tmp_path))
    ids = [a.asset_id for a in m.assets]
    assert "SEP-01" in ids and "1-Sep" not in ids
    assert m.connections[0].destination_asset_id == "SEP-01"
    assert any("1-Sep dibaca sebagai SEP-01" in n for n in m.notes)
    fl = next(a for a in m.assets if a.asset_id == "FL-01")
    assert fl.source_aseptic_tank_id == "AT-01" and fl.allowed_sku_ids == ["UHT-FC", "UHT-CH"]
    assert m.changeover == {
        "changeover_variant_min": 40,
        "changeover_size_min": 55,
        "changeover_paper_min": 10,
    }
    assert {s["finished_sku_id"]: s["fresh_milk_fraction"] for s in m.skus} == {
        "UHT-FC-1000-LOCAL": 1.0,
        "UHT-CH-1000-LOCAL": 0.9,
    }


def test_isian_x_dan_kolom_wajib_kosong_ditolak_dengan_baris(tmp_path: Path) -> None:
    bad = ASSETS.replace("SFP-01,SFP Storage Tank,UHT,1000", "SFP-01,SFP Storage Tank,UHT,X")
    bad = bad.replace(
        "ST-01,Sterilizer,UHT,N/A,800,800,800", "ST-01,Sterilizer,UHT,N/A,800,800,N/A"
    )
    with pytest.raises(ImportFailed) as e:
        read_master(write(tmp_path, **{"asset_configuration.csv": bad}))
    found = {(r.baris, r.kolom) for r in e.value.rows}
    assert (4, "asset_configuration.csv › capacity_l") in found
    assert (5, "asset_configuration.csv › process_speed_lph") in found


def test_pipa_ke_aset_yang_tidak_ada_ditolak(tmp_path: Path) -> None:
    pipes = FILES["asset_connections.csv"] + "GCON-006,FL-01,FG-OUTPUT,,600,finished_goods\n"
    with pytest.raises(ImportFailed) as e:
        read_master(write(tmp_path, **{"asset_connections.csv": pipes}))
    assert any("FG-OUTPUT" in r.alasan for r in e.value.rows)


def test_impor_ulang_idempoten(db_session: Session, tmp_path: Path) -> None:
    m = read_master(write(tmp_path))
    import_master(db_session, m)
    first = db_session.scalars(select(Asset).order_by(Asset.asset_id)).all()
    snapshot = [(a.asset_id, a.capacity_l, a.cip_duration_minutes) for a in first]
    import_master(db_session, read_master(tmp_path))
    again = db_session.scalars(select(Asset).order_by(Asset.asset_id)).all()
    assert [(a.asset_id, a.capacity_l, a.cip_duration_minutes) for a in again] == snapshot
    assert db_session.scalar(select(func.count()).select_from(AssetConnection)) == 5
    assert db_session.scalar(select(func.count()).select_from(FinishedSku)) == 2


@pytest.fixture
def client(db_session: Session, tmp_path: Path) -> Iterator[TestClient]:
    import_master(db_session, read_master(write(tmp_path)))
    app.dependency_overrides[get_session] = lambda: db_session
    yield TestClient(app)
    app.dependency_overrides.clear()


def test_editor_menolak_rute_putus_dan_memberi_nomor_pipa_baru(client: TestClient) -> None:
    config = client.get("/api/plant-config").json()
    spare = next(a for a in config["assets"] if a["asset_id"] == "SFP-01") | {"asset_id": "SFP-02"}
    loose = {**config, "assets": [*config["assets"], spare]}
    r = client.put("/api/plant-config", json=loose)
    assert r.status_code == 422 and "Belum tersambung pipa: SFP-02" in r.json()["detail"]

    pipe = {
        "source_asset_id": "SEP-01",
        "destination_asset_id": "SFP-02",
        "max_flow_lph": 900,
        "flow_type": "main_milk",
    }
    ok = {**loose, "connections": [*config["connections"], pipe], "layout": {"v": 1}}
    saved = client.put("/api/plant-config", json=ok).json()
    assert any(c["connection_id"] == "GCON-006" for c in saved["connections"])
    assert client.get("/api/plant-config").json()["layout"] == {"v": 1}


def test_aturan_ditolak_per_field_dan_tersimpan_kalau_valid(client: TestClient) -> None:
    current = client.get("/api/settings").json()
    assert current["changeover_variant_min"] == 40  # dari changeover_rules
    r = client.put("/api/settings", json={**current, "tolerance_time_min": 5})
    assert r.status_code == 422
    r = client.put("/api/settings", json={**current, "tolerance_time_min": 90})
    assert r.status_code == 200
    assert client.get("/api/settings").json()["tolerance_time_min"] == 90
