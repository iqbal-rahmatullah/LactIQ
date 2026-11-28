"""API jadwal produksi (case 1–3) dengan DB uji. Solver dibatasi 2 detik per tahap."""

from collections.abc import Iterator
from datetime import datetime, timedelta
from pathlib import Path

import pytest
from fastapi.testclient import TestClient
from sqlalchemy.orm import Session

from app.db.session import get_session
from app.main import app
from app.ml.predictor import Predictor
from app.models.master import Asset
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
    # kekurangan yang sudah terjadi sebelum jam ini (kalau ada) dilaporkan untuk dicek di lapangan
    warned = "cek di lapangan" in r.json()["ringkasan"]
    assert warned == (kpi["susu_kurang_sebelum_sekarang_l"] > 0)


def test_tanpa_jadwal_404(client: TestClient) -> None:
    setup(client, n_trucks=4, packs=10_000)
    assert client.get("/api/schedule/weeks/1").status_code == 404
    assert client.get("/api/schedule/weeks/1/milk-impact").status_code == 404


def _utc(text: str) -> datetime:
    return datetime.fromisoformat(text.replace("Z", "+00:00"))


def _wib(dt: datetime) -> str:
    return (dt + timedelta(hours=7)).replace(tzinfo=None).isoformat()


def test_mesin_berhenti_usulan_lalu_jalan_lagi(client: TestClient) -> None:
    setup(client, n_trucks=40, packs=60_000)
    s = generate(client)
    items = s["potongan"]
    assert isinstance(items, list)
    it = sorted((i for i in items if i["blok"] == 1), key=lambda i: i["mulai"])[3]
    stop = _utc(it["mulai"]) + timedelta(minutes=10)  # filler ini sedang jalan
    reasons = client.get("/api/schedule/downtime/reasons", params={"aset": it["filler"]}).json()
    assert reasons["jenis"] == "Filler" and reasons["alasan"]
    first = reasons["alasan"][0]
    jam = {"sekarang": _wib(stop)}
    body = {"aset": it["filler"], "alasan": first["alasan"], "mulai": _wib(stop)}
    r = client.post("/api/schedule/weeks/1/downtime", json=body, params=jam)
    assert r.status_code == 200, r.text
    dt, usulan = r.json()["downtime"], r.json()["usulan"]
    assert dt["sumber_perkiraan"].startswith("median")  # perkiraan selesai dari riwayat
    assert dt["dijadwalkan"] is True
    assert _utc(dt["perkiraan_selesai"]) - stop == timedelta(minutes=first["median_menit"])
    assert usulan is not None and usulan["alasan"] == "mesin_berhenti"
    assert "dijeda" in {c["jenis"] for c in usulan["perubahan"]}

    ok = client.post(f"/api/schedule/proposals/{usulan['run_id']}/approve")
    assert ok.status_code == 200, ok.text
    end = _utc(dt["perkiraan_selesai"])
    for i in ok.json()["potongan"]:  # tidak ada potongan yang mulai di filler itu saat berhenti
        assert not (i["filler"] == it["filler"] and stop <= _utc(i["mulai"]) < end)

    back = stop + timedelta(minutes=15)  # jalan lagi jauh lebih cepat dari perkiraan
    done = client.post(
        f"/api/schedule/downtime/{dt['id']}/selesai",
        json={"selesai": _wib(back)},
        params={"sekarang": _wib(back)},
    )
    assert done.status_code == 200, done.text
    assert done.json()["downtime"]["selesai"] is not None
    assert done.json()["usulan"]["alasan"] == "mesin_jalan_lagi"
    assert len(client.get("/api/schedule/weeks/1/downtime").json()) == 1
    again = client.post(f"/api/schedule/downtime/{dt['id']}/selesai", json={})
    assert again.status_code == 409
    bad = client.post("/api/schedule/weeks/1/downtime", json={"aset": "XX-99", "alasan": "x"})
    assert bad.status_code == 422


def test_tampilan_jadwal_usulan_seret_dan_telusur(client: TestClient) -> None:
    setup(client, n_trucks=40, packs=60_000)
    r = client.post("/api/schedule/weeks/1/generate", params={"usulan": True})
    assert r.status_code == 200, r.text
    b = client.get("/api/schedule/bundle", params={"minggu": 1}).json()
    assert b["berlaku"] is None and b["usulan"]["status"] == "usulan"
    v = b["usulan"]
    assert v["kampanye"] and len(v["kurva"]) == 169 and v["sku"]
    assert 0 < v["metrik"]["cakupan_pack"] <= 1
    first = v["kampanye"][0]
    assert any(x["jenis"] == "isi" for x in first["slots"])
    assert first["cairan"] in v["nama_cairan"]

    ok = client.post(f"/api/schedule/proposals/{v['id']}/approve")
    assert ok.status_code == 200, ok.text
    b = client.get("/api/schedule/bundle", params={"minggu": 1}).json()
    assert b["berlaku"]["id"] == v["id"] and b["usulan"] is None

    body = {"dasar_id": v["id"], "geser": [{"kode": first["kode"], "menit": -10_000}]}
    cek = client.post("/api/schedule/check", json=body).json()
    assert cek["pelanggaran"]  # digeser jauh sebelum minggu mulai → pasti melanggar
    assert client.post("/api/schedule/draft", json=body).status_code == 409
    same = client.post("/api/schedule/draft", json={"dasar_id": v["id"], "geser": []})
    assert same.status_code == 200, same.text
    assert same.json()["sumber"] == "manual" and same.json()["status"] == "usulan"

    t = client.get("/api/schedule/trace/campaign", params={"minggu": 1, "kode": first["kode"]})
    assert t.status_code == 200, t.text
    assert sum(s["porsi"] for s in t.json()["sumber"]) == pytest.approx(1, abs=0.01)
    # stok awal 204.900 L menutup seluruh kebutuhan uji → susu truk belum terpakai
    assert all(x["delivery_id"] is None for x in t.json()["sumber"])
    tr = client.get(
        "/api/schedule/trace/truck", params={"minggu": 1, "delivery_id": "FUT-RDLV-00001"}
    )
    assert tr.status_code == 200, tr.text
    assert tr.json()["dipakai"] == [] and tr.json()["sisa_l"] == tr.json()["volume_l"]


def test_aset_di_luar_penjadwal_bisa_berhenti_tanpa_usulan(
    client: TestClient, db_session: Session
) -> None:
    """Degasser (receiving) tidak dijadwalkan CP-SAT: berhentinya dicatat, tanpa usulan jadwal."""
    db_session.add(
        Asset(
            asset_id="DG-01",
            asset_type="Degassing",
            asset_name="Degasser 1",
            compatible_product_family=[],
        )
    )
    db_session.flush()
    setup(client, n_trucks=40, packs=60_000)
    generate(client)
    jam = {"sekarang": "2026-11-01T10:00:00"}
    body = {
        "aset": "DG-01",
        "alasan": "Bocor",
        "mulai": "2026-11-01T10:00:00",
        "catatan": "Pipa UB-01>DG-01",
    }
    r = client.post("/api/schedule/weeks/1/downtime", json=body, params=jam)
    assert r.status_code == 200, r.text
    dt = r.json()["downtime"]
    assert r.json()["usulan"] is None
    assert dt["jenis"] == "Degassing" and dt["catatan"] == "Pipa UB-01>DG-01"
    assert dt["dijadwalkan"] is False
    assert [d["aset"] for d in client.get("/api/schedule/weeks/1/downtime").json()] == ["DG-01"]
    # penjadwal tetap jalan dengan downtime di luar jangkauannya
    assert client.post("/api/schedule/weeks/1/generate").status_code == 200
    done = client.post(
        f"/api/schedule/downtime/{dt['id']}/selesai",
        json={"selesai": "2026-11-01T12:00:00"},
        params={"sekarang": "2026-11-01T12:00:00"},
    )
    assert done.status_code == 200, done.text
    assert done.json()["usulan"] is None
    bad = client.post("/api/schedule/weeks/1/downtime", json={"aset": "XX-99", "alasan": "x"})
    assert bad.status_code == 422
    assert "XX-99" in bad.json()["detail"]
