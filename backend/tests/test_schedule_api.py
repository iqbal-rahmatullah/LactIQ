"""API jadwal produksi (case 1–3) dengan DB uji. Solver dibatasi 2 detik per tahap."""

from collections.abc import Iterator
from pathlib import Path

import pytest
from fastapi.testclient import TestClient
from sqlalchemy.orm import Session

from app.db.session import get_session
from app.main import app
from app.ml.predictor import Predictor
from app.services import schedule as schedule_service
from app.services.receiving import get_history, get_predictor
from app.solver.data import Params
from tests.test_plans_api import event, setup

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


def generate(client: TestClient) -> dict[str, object]:
    r = client.post("/api/schedule/weeks/1/generate")
    assert r.status_code == 200, r.text
    return r.json()  # type: ignore[no-any-return]


def test_generate_kunci_dan_generate_ulang_blok_2(client: TestClient) -> None:
    setup(client, n_trucks=40, packs=60_000)
    s = generate(client)
    assert s["status"] == "aktif" and s["blok_dikunci"] == 0
    items = s["potongan"]
    assert isinstance(items, list) and items
    assert {i["blok"] for i in items} <= {1, 2}
    per_sku: dict[str, int] = {}
    for i in items:
        per_sku[i["sku_id"]] = per_sku.get(i["sku_id"], 0) + i["pack"]
        assert i["tangki_simpan"].startswith("SFP-")
        assert i["thermizer_selesai"] <= i["mulai"]
    assert all(v <= 60_000 for v in per_sku.values())
    assert s["order"] and s["kampanye"]
    assert client.get("/api/schedule/weeks/1").json()["run_id"] == s["run_id"]

    locked = client.post("/api/schedule/weeks/1/lock", json={"blok": 1}).json()
    assert locked["blok_dikunci"] == 1
    again = generate(client)  # Selasa: blok 1 tetap, hanya blok 2 disusun ulang
    blok1 = lambda run: sorted(  # noqa: E731
        (i["kunci"], i["filler"], i["mulai"]) for i in run["potongan"] if i["blok"] == 1
    )
    assert blok1(again) == blok1(s)
    assert again["blok_dikunci"] == 1

    assert client.post("/api/schedule/weeks/1/lock", json={"blok": 2}).status_code == 200
    r = client.post("/api/schedule/weeks/1/generate")
    assert r.status_code == 409


def test_usulan_disetujui_jadi_jadwal_berlaku(client: TestClient) -> None:
    setup(client, n_trucks=40, packs=60_000)
    s = generate(client)
    jam = {"sekarang": "2026-11-01T12:00:00"}
    imp = client.get("/api/schedule/weeks/1/milk-impact", params=jam)
    assert imp.status_code == 200, imp.text
    assert imp.json()["status"] in ("aman", "mundur", "maju")

    r = client.post("/api/schedule/weeks/1/proposals", json={"alasan": "susu_telat"}, params=jam)
    assert r.status_code == 200, r.text
    usulan = r.json()
    assert usulan["status"] == "usulan" and usulan["ringkasan"].startswith("Usulan karena")
    berlaku = client.get("/api/schedule/weeks/1").json()
    assert berlaku["run_id"] == s["run_id"]  # belum berubah sebelum disetujui
    assert usulan["run_id"] in berlaku["usulan_menunggu"]

    ok = client.post(f"/api/schedule/proposals/{usulan['run_id']}/approve")
    assert ok.status_code == 200, ok.text
    assert ok.json()["run_id"] == usulan["run_id"] and ok.json()["status"] == "aktif"
    assert client.post(f"/api/schedule/proposals/{usulan['run_id']}/approve").status_code == 409


def test_usulan_ditolak_jadwal_lama_tetap(client: TestClient) -> None:
    setup(client, n_trucks=40, packs=60_000)
    s = generate(client)
    r = client.post("/api/schedule/weeks/1/proposals", json={"alasan": "manual"})
    tolak = client.post(f"/api/schedule/proposals/{r.json()['run_id']}/reject")
    assert tolak.status_code == 200 and tolak.json()["status"] == "ditolak"
    assert client.get("/api/schedule/weeks/1").json()["run_id"] == s["run_id"]


def test_lab_gagal_lalu_usulan_susu_kurang(client: TestClient) -> None:
    setup(client, n_trucks=8, packs=150_000)
    generate(client)
    for k, jenis in enumerate(["berangkat", "tiba", "timbang_masuk", "sampel_mulai"]):
        body = {"gross_weight_kg": 40_000} if jenis == "timbang_masuk" else {}
        event(client, 2, jenis, f"2026-11-01T02:0{k}:00Z", **body)
    event(client, 2, "sampel_selesai", "2026-11-01T02:10:00Z")
    event(client, 2, "lab_gagal", "2026-11-01T02:50:00Z")
    jam = {"sekarang": "2026-11-01T10:00:00"}
    imp = client.get("/api/schedule/weeks/1/milk-impact", params=jam).json()
    assert imp["status"] in ("aman", "mundur")
    r = client.post("/api/schedule/weeks/1/proposals", json={"alasan": "susu_kurang"}, params=jam)
    assert r.status_code == 200, r.text
    kpi = r.json()["kpi_baru"]
    assert kpi["susu_terendah_dari_sekarang_l"] >= 0  # dari jam usulan, susu tidak pernah minus
    assert "cek di lapangan" in r.json()["ringkasan"]  # kekurangan sebelum jam ini dilaporkan


def test_tanpa_jadwal_404(client: TestClient) -> None:
    setup(client, n_trucks=4, packs=10_000)
    assert client.get("/api/schedule/weeks/1").status_code == 404
    assert client.get("/api/schedule/weeks/1/milk-impact").status_code == 404
