"""API neraca rencana dari jadwal produksi CP-SAT (DB uji, solver 2 detik per tahap)."""

from collections.abc import Iterator
from pathlib import Path
from typing import Any

import pytest
from fastapi.testclient import TestClient
from sqlalchemy.orm import Session

from app.db.session import get_session
from app.main import app
from app.ml.predictor import Predictor
from app.services import schedule as schedule_service
from app.services.receiving import get_history, get_predictor
from app.solver.data import Params
from tests.test_plans_api import setup

FAST = Params(stage_seconds=2, fix_seconds=2, workers=2)


@pytest.fixture
def client(
    db_session: Session, tmp_path: Path, monkeypatch: pytest.MonkeyPatch
) -> Iterator[TestClient]:
    app.dependency_overrides[get_session] = lambda: db_session
    app.dependency_overrides[get_predictor] = lambda: Predictor(tmp_path)
    app.dependency_overrides[get_history] = lambda: None
    monkeypatch.setattr(schedule_service, "solver_params", lambda: FAST)
    yield TestClient(app)
    app.dependency_overrides.clear()


def rencana(client: TestClient) -> dict[str, Any]:
    r = client.get("/api/neraca/rencana", params={"minggu": 1})
    assert r.status_code == 200, r.text
    return r.json()  # type: ignore[no-any-return]


def test_rencana_tanpa_jadwal_404(client: TestClient) -> None:
    r = client.get("/api/neraca/rencana", params={"minggu": 1})
    assert r.status_code == 404
    assert r.json() == {"detail": "Jadwal produksi minggu 1 belum disusun"}


def test_rencana_cocok_dengan_jadwal_berlaku(client: TestClient) -> None:
    setup(client, n_trucks=40, packs=60_000)
    s = client.post("/api/schedule/weeks/1/generate").json()
    plan = rencana(client)
    days, items, ring = plan["days"], s["potongan"], s["ringkasan"]
    assert items and ring["truk"] == 40
    assert plan["run_id"] == s["run_id"] and plan["raw_capacity_l"] == 210_000
    assert [d["day"] for d in days] == [f"2026-11-0{n}" for n in range(1, 8)]

    assert plan["stock_l"] == ring["stok_awal_l"] == days[0]["raw_start_l"]
    assert sum(d["trucks"] for d in days) == ring["truk"]
    total = lambda key: sum(d[key] for d in days)  # noqa: E731
    assert total("thermizer_l") == pytest.approx(sum(i["susu_l"] for i in items))
    assert total("sfp_in_l") == pytest.approx(sum(i["liter"] for i in items))
    assert total("filled_l") == pytest.approx(sum(i["liter"] for i in items))
    assert abs(total("packs") - sum(i["pack"] for i in items)) <= len(days)  # bulat per hari
    for a, b in zip(days, days[1:], strict=False):
        assert a["raw_end_l"] == b["raw_start_l"]
    # isi tangki mentah sama dengan hitungan penjadwal
    low, peak = ring["kpi"]["susu_terendah_l"], ring["batas_fisik"]["susu_mentah_puncak_l"]
    assert min(d["raw_min_l"] for d in days) == pytest.approx(low, abs=1)
    assert max(d["raw_max_l"] for d in days) == pytest.approx(peak, abs=1)

    # usulan yang disetujui tidak menyimpan stok awal: tetap memakai stok jadwal induknya
    usulan = client.post("/api/schedule/weeks/1/proposals", json={"alasan": "manual"}).json()
    assert client.post(f"/api/schedule/proposals/{usulan['run_id']}/approve").status_code == 200
    after = rencana(client)
    assert after["run_id"] == usulan["run_id"] and after["stock_l"] == plan["stock_l"]
