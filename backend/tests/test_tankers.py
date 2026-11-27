from collections.abc import Iterator

import pandas as pd
import pytest
from fastapi.testclient import TestClient
from sqlalchemy.orm import Session

from app.db.session import get_session
from app.main import app
from app.services.tankers import tankers_from_history


def test_daftar_tanker_dari_riwayat_tanpa_berat() -> None:
    history = pd.DataFrame(
        {
            "tanker_id": ["TNK-002", "TNK-001", "TNK-002"],
            "farm_id": ["FARM-02", "FARM-01", "FARM-02"],
            "plate_no": ["N 2 B", "N 1 A", "N 2 B"],
            "tare_weight_kg": [12000.0, 11500.0, 12000.0],
        }
    )
    rows = tankers_from_history(history)
    assert [r.tanker_id for r in rows] == ["TNK-001", "TNK-002"]
    assert rows[0].model_dump() == {
        "tanker_id": "TNK-001",
        "farm_id": "FARM-01",
        "plate_no": "N 1 A",
    }


@pytest.fixture
def client(db_session: Session) -> Iterator[TestClient]:
    app.dependency_overrides[get_session] = lambda: db_session
    yield TestClient(app)
    app.dependency_overrides.clear()


def test_tambah_ubah_dan_lihat_tanker_per_farm(client: TestClient) -> None:
    for t in (("TNK-901", "FARM-01", "N 9 A"), ("TNK-902", "FARM-02", "N 9 B")):
        r = client.post(
            "/api/tankers", json=dict(zip(("tanker_id", "farm_id", "plate_no"), t, strict=True))
        )
        assert r.status_code == 200, r.text
    r = client.patch("/api/tankers/TNK-901", json={"plate_no": "N 9 Z"})
    assert r.json()["plate_no"] == "N 9 Z"
    rows = client.get("/api/tankers", params={"farm": "FARM-01"}).json()
    assert [
        (t["tanker_id"], t["plate_no"]) for t in rows if t["tanker_id"].startswith("TNK-9")
    ] == [("TNK-901", "N 9 Z")]


def test_tanker_ganda_atau_farm_salah_ditolak(client: TestClient) -> None:
    body = {"tanker_id": "TNK-903", "farm_id": "FARM-01", "plate_no": "N 1"}
    assert client.post("/api/tankers", json=body).status_code == 200
    assert client.post("/api/tankers", json=body).status_code == 409
    assert (
        client.post(
            "/api/tankers", json={**body, "tanker_id": "TNK-904", "farm_id": "Farm 1"}
        ).status_code
        == 422
    )
    assert client.patch("/api/tankers/TNK-999", json={"plate_no": "X"}).status_code == 404
