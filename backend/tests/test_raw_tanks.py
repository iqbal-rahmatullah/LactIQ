"""Selesai pompa → isi tangki susu mentah (masuk tercatat, keluar perkiraan) dan telusur."""

from collections.abc import Iterator
from datetime import UTC, datetime, timedelta
from pathlib import Path

import pytest
from fastapi.testclient import TestClient
from sqlalchemy.orm import Session

from app.db.session import get_session
from app.main import app
from app.ml.predictor import Predictor
from app.models.schedule import ScheduleCampaign, ScheduleItem, ScheduleRun
from app.services.raw_tanks import TankSpec, tank_view
from app.services.receiving import get_history, get_predictor
from app.services.trace import Source
from tests.test_trucks_api import event, row, seed_raw_tanks, upload

WEEK0 = datetime(2026, 10, 31, 23, 0, tzinfo=UTC)  # Minggu 1 Nov 06.00 WIB
TANKS = [
    TankSpec("RMT-01", "Raw Milk Tank 1", 80_000, 12, ["DG-01"]),
    TankSpec("RMT-02", "Raw Milk Tank 2", 70_000, 12, ["DG-01"]),
    TankSpec("RMT-03", "Raw Milk Tank 3", 60_000, 10, ["DG-01"]),
]


def at(minute: int) -> datetime:
    return WEEK0 + timedelta(minutes=minute)


def test_isi_tangki_dari_catatan_pompa_dikurangi_tarikan_thermizer() -> None:
    sources = [
        Source(None, None, 0, 10_000.0),  # sisa stok awal minggu
        Source("T-1", "FARM-01", 60, 27_500.0, tank_id="RMT-01", recorded=True),
        Source("T-2", "FARM-02", 120, 27_500.0, tank_id="RMT-02", recorded=True),
        Source("T-3", "FARM-03", 150, 27_500.0, direct=True, recorded=True),  # DG-02
        Source("T-4", "FARM-01", 180, 27_405.0),  # belum dicatat: tangki tidak diketahui
        Source("T-5", "FARM-02", 240, 30_000.0, tank_id="RMT-01", recorded=True),
        Source("T-6", "FARM-03", 400, 30_000.0, tank_id="RMT-02", recorded=True),  # nanti
    ]
    # thermizer menarik 500 L/menit mulai menit 200: s.d. menit 300 = 50.000 L
    out = {t.tank_id: t for t in tank_view(TANKS, sources, [(200, 320, 60_000.0)], WEEK0, at(300))}
    rmt1, rmt2, rmt3 = out["RMT-01"], out["RMT-02"], out["RMT-03"]
    # 27.500 L DG-02 langsung ke thermizer, sisanya stok awal 10.000 L lalu T-1 12.500 L
    assert [(t.delivery_id, t.volume_l, t.sisa_l) for t in rmt1.truk] == [
        ("T-1", 27_500, 15_000),
        ("T-5", 30_000, 30_000),
    ]
    assert (rmt1.masuk_l, rmt1.keluar_l, rmt1.isi_l) == (57_500, 12_500, 45_000)
    assert rmt1.persen == pytest.approx(45_000 / 80_000)
    assert rmt1.umur_tertua_jam == 4.0  # T-1 masuk menit 60
    assert rmt1.truk[0].masuk == at(60)
    assert rmt1.peringatan == []
    assert [t.delivery_id for t in rmt2.truk] == ["T-2"]  # T-6 baru dipompa menit 400
    assert (rmt2.isi_l, rmt2.umur_tertua_jam) == (27_500, 3.0)
    assert (rmt3.isi_l, rmt3.persen, rmt3.umur_tertua_jam, rmt3.truk) == (0, 0.0, None, [])
    assert (rmt3.kapasitas_l, rmt3.batas_diam_jam, rmt3.degasser) == (60_000, 10, ["DG-01"])


def test_peringatan_lewat_kapasitas_dan_batas_diam() -> None:
    sources = [
        Source("T-1", "FARM-01", 0, 40_000.0, tank_id="RMT-03", recorded=True),
        Source("T-2", "FARM-02", 30, 30_000.0, tank_id="RMT-03", recorded=True),
    ]
    (rmt3,) = tank_view(TANKS[2:], sources, [], WEEK0, at(660))
    assert (rmt3.isi_l, rmt3.umur_tertua_jam) == (70_000, 11.0)
    assert rmt3.peringatan == [
        "Isi ≈ 70.000 L melebihi kapasitas 60.000 L.",
        "Susu tertua sudah 11 jam di tangki, lewat batas diam 10 jam.",
    ]


@pytest.fixture
def client(db_session: Session, tmp_path: Path) -> Iterator[TestClient]:
    app.dependency_overrides[get_session] = lambda: db_session
    app.dependency_overrides[get_predictor] = lambda: Predictor(tmp_path)
    app.dependency_overrides[get_history] = lambda: None
    seed_raw_tanks(db_session)
    yield TestClient(app)
    app.dependency_overrides.clear()


def unload(client: TestClient, n: int, bay: str, pumped: int, tank: str | None) -> None:
    """10 tombol; Selesai degassing di menit `pumped` minggu 1, volume resmi 27.500 L."""
    steps: list[tuple[str, dict[str, object]]] = [
        ("berangkat", {}),
        ("tiba", {}),
        ("timbang_masuk", {"gross_weight_kg": 40_000}),
        ("sampel_mulai", {}),
        ("sampel_selesai", {}),
        ("lab_lolos", {}),
        ("masuk_bay", {"bay_id": bay}),
        ("degassing_mulai", {}),
        ("degassing_selesai", {"tank_id": tank} if tank else {}),
        ("timbang_keluar", {"tare_weight_kg": 12_500}),
    ]
    for k, (jenis, body) in enumerate(steps):
        jam = at(pumped + 5 * (k - 8)).isoformat()
        r = event(client, n, jenis, jam, **body)
        assert r.status_code == 200, (jenis, r.text)


def reject(client: TestClient, n: int) -> None:
    for k, jenis in enumerate(["berangkat", "tiba", "timbang_masuk", "sampel_mulai"]):
        body = {"gross_weight_kg": 40_000} if jenis == "timbang_masuk" else {}
        assert event(client, n, jenis, at(k).isoformat(), **body).status_code == 200
    assert event(client, n, "sampel_selesai", at(10).isoformat()).status_code == 200
    assert event(client, n, "lab_gagal", at(20).isoformat()).status_code == 200


def schedule(session: Session, supply: dict[str, int], stock: float) -> ScheduleRun:
    """Jadwal berlaku sintetis minggu 1: satu kampanye J1, thermizer menarik 60.000 L di menit
    200–320 (500 L/menit). `supply` = jam susu siap perkiraan saat jadwal disusun (menit)."""
    run = ScheduleRun(
        week=1,
        week_start=WEEK0,
        kind="generate",
        status="aktif",
        reason="",
        created_at=WEEK0,
        summary={"stok_awal_l": stock},
        supply=[{"at_min": m, "liters": 27_405.0, "ref": ref} for ref, m in supply.items()],
    )
    session.add(run)
    session.flush()
    session.add(
        ScheduleItem(
            run_id=run.id,
            chunk_key="J1-ESL-FC-0",
            seq=0,
            kind="wajib",
            block=1,
            sku_id="ESL-FC-1000-EXP",
            liquid_sku_id="ESL-FC",
            line_id="J1",
            sterilizer_id="ST-01",
            aseptic_tank_id="AT-01",
            filler_id="FL-01",
            sfp_tank_id="SFP-01",
            campaign_no=0,
            packs=60_000,
            liters=60_000.0,
            milk_l=60_000.0,
            start=at(380),
            end=at(680),
            thermizer_start=at(200),
            thermizer_end=at(320),
        )
    )
    session.add(
        ScheduleCampaign(
            run_id=run.id,
            campaign_no=0,
            block=1,
            line_id="J1",
            sterilizer_id="ST-01",
            aseptic_tank_id="AT-01",
            liquid_sku_id="ESL-FC",
            start=at(380),
            end=at(680),
            cip_end=at(780),
        )
    )
    session.flush()
    return run


def trucks(client: TestClient) -> None:
    """T1 → RMT-01 (menit 60), T2 → RMT-02 (120), T3 lewat DG-02 (150), T4 belum dicatat,
    T5 lab gagal. Jadwal disusun dengan jam perkiraan yang berbeda dari catatan pompa."""
    upload(client, [row(n) for n in range(1, 6)])
    unload(client, 1, "UB-01", 60, "RMT-01")
    unload(client, 2, "UB-02", 120, "RMT-02")
    unload(client, 3, "UB-03", 150, None)
    reject(client, 5)


SUPPLY = {f"FUT-RDLV-{n:05d}": m for n, m in ((1, 90), (2, 100), (3, 140), (4, 180), (5, 30))}


def test_api_isi_tangki_mentah(client: TestClient, db_session: Session) -> None:
    trucks(client)
    run = schedule(db_session, SUPPLY, stock=10_000)
    r = client.get("/api/tanks/raw", params={"sekarang": "2026-11-01T11:00:00"})  # menit 300
    assert r.status_code == 200, r.text
    body = r.json()
    assert (body["jadwal_id"], body["catatan"]) == (run.id, [])
    tanks = {t["tank_id"]: t for t in body["tangki"]}
    assert list(tanks) == ["RMT-01", "RMT-02", "RMT-03"]
    rmt1 = tanks["RMT-01"]
    # susu DG-02 (T3) dulu, lalu stok awal 10.000 L, lalu T1 12.500 L; T5 lab gagal tidak dihitung
    assert [(t["delivery_id"], t["volume_l"], t["sisa_l"]) for t in rmt1["truk"]] == [
        ("FUT-RDLV-00001", 27_500, 15_000)
    ]
    assert rmt1["truk"][0]["masuk"] == "2026-11-01T00:00:00Z"  # jam selesai pompa asli
    assert (rmt1["isi_l"], rmt1["kapasitas_l"], rmt1["umur_tertua_jam"]) == (15_000, 80_000, 4.0)
    assert tanks["RMT-02"]["isi_l"] == 27_500
    assert tanks["RMT-03"]["truk"] == []


def test_api_isi_tangki_tanpa_jadwal_berlaku(client: TestClient) -> None:
    trucks(client)
    body = client.get("/api/tanks/raw", params={"sekarang": "2026-11-01T11:00:00"}).json()
    assert body["jadwal_id"] is None
    assert body["catatan"] == [
        "Belum ada jadwal produksi berlaku minggu ini, jadi susu keluar belum diperkirakan: "
        "isi = semua susu yang tercatat masuk sejak Minggu 06.00."
    ]
    tanks = {t["tank_id"]: t for t in body["tangki"]}
    assert (tanks["RMT-01"]["isi_l"], tanks["RMT-02"]["isi_l"]) == (27_500, 27_500)


def test_telusur_kampanye_memakai_catatan_pompa_dan_tangki(
    client: TestClient, db_session: Session
) -> None:
    trucks(client)
    schedule(db_session, SUPPLY, stock=10_000)
    r = client.get("/api/schedule/trace/campaign", params={"minggu": 1, "kode": "J1-01"})
    assert r.status_code == 200, r.text
    rows = {s["delivery_id"]: s for s in r.json()["sumber"]}
    # 60.000 L: susu DG-02 (T3) langsung, lalu stok awal, lalu T1; T5 lab gagal tidak ikut
    assert {k: v["liter"] for k, v in rows.items()} == {
        None: 10_000,
        "FUT-RDLV-00001": 22_500,
        "FUT-RDLV-00003": 27_500,
    }
    t1, t3, awal = rows["FUT-RDLV-00001"], rows["FUT-RDLV-00003"], rows[None]
    assert (t1["tangki_id"], t1["langsung"], t1["tercatat"]) == ("RMT-01", False, True)
    assert t1["siap"] == "2026-11-01T00:00:00Z"  # jam selesai pompa asli, bukan perkiraan menit 90
    assert (t3["tangki_id"], t3["langsung"], t3["tercatat"]) == (None, True, True)
    assert (awal["tangki_id"], awal["langsung"], awal["tercatat"]) == (None, False, False)


def test_telusur_truk_sama_dengan_isi_tangki(client: TestClient, db_session: Session) -> None:
    trucks(client)
    schedule(db_session, SUPPLY, stock=10_000)

    def trace(n: int) -> object:
        params = {"minggu": 1, "delivery_id": f"FUT-RDLV-{n:05d}", "sekarang": "2026-11-01T11:00"}
        return client.get("/api/schedule/trace/truck", params=params)

    t1 = trace(1).json()  # type: ignore[attr-defined]
    assert (t1["tangki_id"], t1["langsung"], t1["tercatat"]) == ("RMT-01", False, True)
    assert t1["siap"] == "2026-11-01T00:00:00Z"
    assert t1["sisa_l"] == 15_000  # sama dengan isi RMT-01 di /api/tanks/raw
    t4 = trace(4).json()  # type: ignore[attr-defined]
    assert (t4["tangki_id"], t4["langsung"], t4["tercatat"]) == (None, False, False)
    assert t4["siap"] == "2026-11-01T02:00:00Z"  # belum dicatat: jam perkiraan saat jadwal disusun
    assert trace(5).status_code == 404  # type: ignore[attr-defined]  # lab gagal: tanpa susu
