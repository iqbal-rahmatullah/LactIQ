from collections.abc import Iterator
from datetime import datetime
from io import BytesIO
from pathlib import Path

import pandas as pd
import pytest
from fastapi.testclient import TestClient
from sqlalchemy.orm import Session

from app.db.session import get_session
from app.main import app
from app.ml.predictor import Predictor
from app.services.receiving import get_history, get_predictor

DAY = {"mulai": "2026-11-01", "sampai": "2026-11-01"}


@pytest.fixture
def client(db_session: Session, tmp_path: Path) -> Iterator[TestClient]:
    app.dependency_overrides[get_session] = lambda: db_session
    app.dependency_overrides[get_predictor] = lambda: Predictor(tmp_path)  # median farm
    app.dependency_overrides[get_history] = lambda: None
    yield TestClient(app)
    app.dependency_overrides.clear()


def excel(rows: list[dict[str, object]]) -> bytes:
    buf = BytesIO()
    pd.DataFrame(rows).to_excel(buf, sheet_name="Future Supply", index=False)
    return buf.getvalue()


def row(n: int, farm: str = "FARM-01", jam: str = "06:04") -> dict[str, object]:
    eta = pd.Timestamp(f"2026-11-01 {jam}")
    travel = {"FARM-01": 90, "FARM-02": 150, "FARM-03": 190}.get(farm, 90)
    return {
        "delivery_id": f"FUT-RDLV-{n:05d}",
        "delivery_note_no": f"SJ-{farm[-2:]}-20261101-F{n:05d}",
        "farm_id": farm,
        "planned_departure_time": eta - pd.Timedelta(minutes=travel),
        "planned_volume_l": 27405,
        "eta_delivery_note": eta,
    }


def upload(client: TestClient, rows: list[dict[str, object]]) -> object:
    files = {"file": ("jadwal.xlsx", excel(rows), "application/octet-stream")}
    return client.post("/api/truck-schedule/import", files=files)


def test_import_jadwal_lalu_prediksi_tiap_truk(client: TestClient) -> None:
    r = upload(client, [row(1), row(2, "FARM-02", "06:49"), row(3, "FARM-03", "07:34")])
    assert r.status_code == 200, r.text
    assert r.json()["jumlah"] == 3
    trips = client.get("/api/truck-trips", params=DAY).json()
    assert [t["delivery_id"] for t in trips] == [
        "FUT-RDLV-00001",
        "FUT-RDLV-00002",
        "FUT-RDLV-00003",
    ]
    t = trips[0]
    # 06.04 WIB + median telat FARM-01 62 menit = 07.06 WIB = 00.06 UTC
    assert t["tiba"] == {"jam": "2026-11-01T00:06:00Z", "asli": False}
    assert t["susu_siap"]["jam"] is not None
    assert t["status"] == "terjadwal"


def test_satu_baris_salah_tidak_ada_yang_disimpan(client: TestClient) -> None:
    bad = row(2)
    bad["farm_id"] = "Farm 2"
    r = upload(client, [row(1), bad])
    assert r.status_code == 422
    errs = r.json()["baris"]
    assert errs[0]["baris"] == 3 and errs[0]["kolom"] == "farm_id"
    assert client.get("/api/truck-trips", params=DAY).json() == []


def test_kolom_kurang_ditolak(client: TestClient) -> None:
    r0 = row(1)
    del r0["eta_delivery_note"]
    r = upload(client, [r0])
    assert r.status_code == 422
    assert "eta_delivery_note" in r.json()["detail"]


def test_import_ulang_mengganti_jadwal_hari_yang_sama(client: TestClient) -> None:
    upload(client, [row(1), row(2, "FARM-02", "06:49")])
    upload(client, [row(5, "FARM-03", "07:34")])
    ids = [t["delivery_id"] for t in client.get("/api/truck-trips", params=DAY).json()]
    assert ids == ["FUT-RDLV-00005"]


def event(client: TestClient, n: int, jenis: str, sekarang: str, **body: object) -> object:
    """Tombol hari H: jam kejadian = `sekarang` (jam klik / jam demo), bukan isian."""
    return client.post(
        f"/api/truck-trips/FUT-RDLV-{n:05d}/events",
        json={"jenis": jenis, **body},
        params={"sekarang": sekarang},
    )


def test_tombol_harus_berurutan(client: TestClient) -> None:
    upload(client, [row(1)])
    r = event(client, 1, "timbang_masuk", "2026-11-01T00:10:00Z", gross_weight_kg=40000)
    assert r.status_code == 409


def run_until_bay(client: TestClient, n: int, start: int) -> None:
    """Berangkat s.d. lab lolos; jam UTC 2026-10-31 `start`:00 + menit langkah."""
    steps = [
        ("berangkat", {}),
        ("tiba", {}),
        ("timbang_masuk", {"gross_weight_kg": 40000}),
        ("sampel_mulai", {}),
        ("sampel_selesai", {}),
        ("lab_lolos", {}),
    ]
    for k, (jenis, body) in enumerate(steps):
        r = event(client, n, jenis, f"2026-10-31T{start + k:02d}:00:00Z", **body)
        assert r.status_code == 200, (jenis, r.text)


def test_sepuluh_tombol_sampai_volume_resmi(client: TestClient) -> None:
    upload(client, [row(1)])
    run_until_bay(client, 1, 10)
    r = event(client, 1, "masuk_bay", "2026-10-31T16:00:00Z")
    assert r.json()["bay_id"] == "UB-01"  # bay pesanan saat Tiba, tanpa isian
    assert (
        event(client, 1, "degassing_mulai", "2026-10-31T16:08:00Z").json()["degassing_id"]
        == "DG-01"
    )
    event(client, 1, "degassing_selesai", "2026-10-31T16:42:00Z")
    t = event(client, 1, "timbang_keluar", "2026-10-31T16:54:00Z", tare_weight_kg=12500).json()
    assert t["received_volume_l"] == 27500  # 40.000 − 12.500 kg, 1 kg = 1 L
    assert t["timbang_keluar"] == {"jam": "2026-10-31T16:54:00Z", "asli": True}
    assert t["berangkat"]["jam"] == "2026-10-31T10:00:00Z"  # jam = jam klik


def test_berat_keluar_tidak_boleh_melebihi_berat_masuk(client: TestClient) -> None:
    upload(client, [row(1)])
    run_until_bay(client, 1, 10)
    for jenis, jam in (
        ("masuk_bay", "16:00"),
        ("degassing_mulai", "16:08"),
        ("degassing_selesai", "16:42"),
    ):
        event(client, 1, jenis, f"2026-10-31T{jam}:00Z")
    r = event(client, 1, "timbang_keluar", "2026-10-31T16:54:00Z", tare_weight_kg=40000)
    assert r.status_code == 422


def test_bay_pesanan_nomor_terkecil_yang_kosong(client: TestClient) -> None:
    upload(client, [row(1), row(2, "FARM-02", "06:49")])
    for n in (1, 2):
        event(client, n, "berangkat", "2026-10-31T15:00:00Z")
    first = event(client, 1, "tiba", "2026-10-31T16:00:00Z").json()
    second = event(client, 2, "tiba", "2026-10-31T16:00:00Z").json()
    assert first["bay_pesanan"] == "UB-01"
    # Truk 2 tiba bersamaan, lolos lab ±4 mnt setelah truk 1: UB-01 masih terpakai
    assert second["bay_pesanan"] == "UB-02"


def test_degasser_mengikuti_bay(client: TestClient) -> None:
    upload(client, [row(1)])
    run_until_bay(client, 1, 10)
    event(client, 1, "masuk_bay", "2026-10-31T16:00:00Z", bay_id="UB-03")
    assert (
        event(client, 1, "degassing_mulai", "2026-10-31T16:08:00Z").json()["degassing_id"]
        == "DG-02"
    )


def test_bay_baru_bisa_dipakai_10_menit_setelah_degassing(client: TestClient) -> None:
    upload(client, [row(1), row(2, "FARM-02", "06:49")])
    run_until_bay(client, 1, 0)
    for jenis, jam in (
        ("masuk_bay", "06:00"),
        ("degassing_mulai", "06:08"),
        ("degassing_selesai", "06:40"),
    ):
        event(
            client,
            1,
            jenis,
            f"2026-10-31T{jam}:00Z",
            **({"bay_id": "UB-01"} if jenis == "masuk_bay" else {}),
        )
    run_until_bay(client, 2, 0)
    early = event(client, 2, "masuk_bay", "2026-10-31T06:45:00Z", bay_id="UB-01")
    assert early.status_code == 409
    ok = event(client, 2, "masuk_bay", "2026-10-31T06:50:00Z", bay_id="UB-01")
    assert ok.status_code == 200, ok.text


def test_setelah_berangkat_tiba_dihitung_dari_jam_berangkat(client: TestClient) -> None:
    upload(client, [row(1)])
    r = event(client, 1, "berangkat", "2026-10-31T22:03:00Z")  # 05.03 WIB
    assert r.status_code == 200, r.text
    t = r.json()
    assert t["status"] == "perjalanan"
    assert t["berangkat"] == {"jam": "2026-10-31T22:03:00Z", "asli": True}
    # 05.03 + median tempuh FARM-01 109 menit = 06.52 WIB = 23.52 UTC
    assert t["tiba"]["jam"] == "2026-10-31T23:52:00Z"


def test_tidak_datang_menghapus_perkiraan(client: TestClient) -> None:
    upload(client, [row(1)])
    r = event(client, 1, "tidak_datang", datetime(2026, 11, 1, 1, 0).isoformat() + "Z")
    assert r.status_code == 200, r.text
    assert r.json()["status"] == "tidak_datang"
    assert r.json()["susu_siap"]["jam"] is None


def test_truk_lama_tanpa_catatan_berstatus_sesuai_rencana(client: TestClient) -> None:
    upload(client, [row(1, jam="06:04")])
    # jam demo 17.00 WIB (10.00 UTC): perkiraan susu siap 08.43 sudah lewat
    params = {**DAY, "sekarang": "2026-11-01T10:00:00Z"}
    t = client.get("/api/truck-trips", params=params).json()[0]
    assert t["status"] == "selesai"
    assert t["tiba"]["jam"] == "2026-11-01T00:06:00Z"


def test_truk_lebih_awal_dari_perkiraan_bisa_dimajukan(client: TestClient) -> None:
    upload(client, [row(1)])  # ETA surat jalan 06.04 WIB
    event(client, 1, "berangkat", "2026-10-31T21:30:00Z")  # 04.30 WIB → perkiraan tiba 06.19
    t = event(client, 1, "tiba", "2026-10-31T23:00:00Z").json()  # tiba 06.00 WIB
    assert t["lebih_awal_mnt"] == 19
    assert t["dimajukan"] is False
    r = event(client, 1, "majukan", "2026-10-31T23:01:00Z", bay_id="UB-02")
    assert r.status_code == 200, r.text
    assert r.json()["dimajukan"] is True
    assert r.json()["bay_pesanan"] == "UB-02"  # bay kosong sekarang jadi pesanan truk ini


def test_truk_tepat_atau_telat_tidak_bisa_dimajukan(client: TestClient) -> None:
    upload(client, [row(1)])
    event(client, 1, "berangkat", "2026-10-31T21:30:00Z")
    t = event(client, 1, "tiba", "2026-11-01T01:00:00Z").json()  # 08.00 WIB, lewat perkiraan
    assert t["lebih_awal_mnt"] is None
    assert event(client, 1, "majukan", "2026-11-01T01:01:00Z").status_code == 409


def test_bay_tidak_terhalang_truk_yang_masuk_bay_sesudahnya(client: TestClient) -> None:
    upload(client, [row(1), row(2, "FARM-02", "06:49")])
    run_until_bay(client, 2, 10)
    assert event(client, 2, "masuk_bay", "2026-10-31T16:00:00Z", bay_id="UB-01").status_code == 200
    run_until_bay(client, 1, 0)  # dicatat belakangan, tapi terjadi lebih dulu
    r = event(client, 1, "masuk_bay", "2026-10-31T06:00:00Z", bay_id="UB-01")
    assert r.status_code == 200, r.text


PLAN = "/api/truck-schedule/bay-plan"


def gelombang(n: int = 8) -> list[dict[str, object]]:
    """n truk FARM-01 ber-ETA 06.00, 06.02, …: 4 bay terisi truk 1–4, truk 5–8 antre."""
    return [row(i + 1, jam=f"06:{2 * i:02d}") for i in range(n)]


def gelombang_besok() -> list[dict[str, object]]:
    """Gelombang yang sama, sehari kemudian (2 Nov)."""
    rows = gelombang()
    for r in rows:
        r["eta_delivery_note"] += pd.Timedelta(days=1)  # type: ignore[operator]
        r["planned_departure_time"] += pd.Timedelta(days=1)  # type: ignore[operator]
    return rows


def apply(
    client: TestClient, changes: list[tuple[str, str]], sekarang: str | None = None
) -> object:
    body = [{"delivery_id": i, "planned_departure_time": jam} for i, jam in changes]
    params = {"sekarang": sekarang} if sekarang else None
    return client.post(PLAN + "/apply", json={"perubahan": body}, params=params)


def test_usulan_jam_berangkat_supaya_bay_tidak_bentrok(client: TestClient) -> None:
    upload(client, gelombang())
    plan = client.get(PLAN, params=DAY).json()
    assert (plan["truk"], plan["bentrok"], plan["sisa_bentrok"]) == (8, 4, 0)
    ids = [g["delivery_id"] for g in plan["geser"]]
    assert ids == [f"FUT-RDLV-{n:05d}" for n in (5, 6, 7, 8)]
    g = plan["geser"][0]
    assert g["geser_mnt"] > 0 and g["antre_lama_mnt"] > 0
    assert g["berangkat_baru"] > g["berangkat_lama"]
    assert g["susu_siap_baru"] == g["susu_siap_lama"]  # truk hanya menunggu di farm
    assert plan["susu_siap_geser_mnt"] == 0


def test_terapkan_usulan_lalu_tidak_ada_yang_antre(client: TestClient) -> None:
    upload(client, gelombang())
    geser = client.get(PLAN, params=DAY).json()["geser"]
    r = apply(client, [(g["delivery_id"], g["berangkat_baru"]) for g in geser])
    assert r.status_code == 200, r.text
    assert r.json() == {"jumlah": 4}
    trips = {t["delivery_id"]: t for t in client.get("/api/truck-trips", params=DAY).json()}
    t5, g5 = trips["FUT-RDLV-00005"], geser[0]
    assert t5["planned_departure_time"] == g5["berangkat_baru"]
    assert t5["eta_delivery_note"] == g5["eta_baru"]  # ETA surat jalan ikut mundur
    assert t5["berangkat_awal"] == g5["berangkat_lama"]
    assert trips["FUT-RDLV-00001"]["berangkat_awal"] is None
    assert client.get(PLAN, params=DAY).json()["bentrok"] == 0


def test_kembali_ke_jadwal_awal_membatalkan_geser(client: TestClient) -> None:
    upload(client, gelombang())
    g = client.get(PLAN, params=DAY).json()["geser"][0]
    assert apply(client, [(g["delivery_id"], g["berangkat_baru"])]).status_code == 200
    assert apply(client, [(g["delivery_id"], g["berangkat_lama"])]).status_code == 200
    trips = {t["delivery_id"]: t for t in client.get("/api/truck-trips", params=DAY).json()}
    assert trips[g["delivery_id"]]["planned_departure_time"] == g["berangkat_lama"]
    assert trips[g["delivery_id"]]["berangkat_awal"] is None


def test_jam_berangkat_tidak_boleh_lebih_awal_dari_jadwal_awal(client: TestClient) -> None:
    upload(client, [row(1)])  # berangkat 04.34 WIB = 21.34 UTC
    r = apply(client, [("FUT-RDLV-00001", "2026-10-31T21:00:00Z")])
    assert r.status_code == 422
    assert "mundur" in r.json()["detail"]


def test_truk_yang_sudah_berangkat_tidak_digeser(client: TestClient) -> None:
    upload(client, gelombang())
    # Berangkat 05.21 WIB + tempuh 109 mnt = tiba 07.10, tetap urutan ke-5: antre, jam tetap.
    event(client, 5, "berangkat", "2026-10-31T22:21:00Z")
    plan = client.get(PLAN, params=DAY).json()
    assert "FUT-RDLV-00005" not in [g["delivery_id"] for g in plan["geser"]]
    assert plan["tidak_bisa_digeser"] == ["FUT-RDLV-00005"]
    assert apply(client, [("FUT-RDLV-00005", "2026-11-01T01:00:00Z")]).status_code == 409


def test_jadwal_berangkat_yang_sudah_lewat_tidak_digeser(client: TestClient) -> None:
    upload(client, gelombang())  # jadwal berangkat 04.30–04.44 WIB
    plan = client.get(PLAN, params={**DAY, "sekarang": "2026-10-31T22:00:00Z"}).json()  # 05.00
    assert plan["geser"] == []
    assert plan["sisa_bentrok"] == 4


def trips_of(client: TestClient, params: dict[str, str] = DAY) -> dict[str, dict[str, object]]:
    return {t["delivery_id"]: t for t in client.get("/api/truck-trips", params=params).json()}


def test_satu_perubahan_salah_tidak_ada_yang_disimpan(client: TestClient) -> None:
    upload(client, gelombang())
    g = client.get(PLAN, params=DAY).json()["geser"][0]
    # truk 1 dijadwalkan 04.30 WIB; 03.00 WIB lebih awal dari jadwal awal → ditolak
    bad = ("FUT-RDLV-00001", "2026-10-31T20:00:00Z")
    r = apply(client, [(g["delivery_id"], g["berangkat_baru"]), bad])
    assert r.status_code == 422
    t = trips_of(client)[g["delivery_id"]]
    assert (t["planned_departure_time"], t["berangkat_awal"]) == (g["berangkat_lama"], None)


def test_truk_tidak_dikenal_ditolak(client: TestClient) -> None:
    upload(client, [row(1)])
    assert apply(client, [("FUT-RDLV-09999", "2026-11-01T00:00:00Z")]).status_code == 404


def test_delivery_id_ganda_ditolak(client: TestClient) -> None:
    upload(client, [row(1)])
    twice = [("FUT-RDLV-00001", "2026-10-31T22:00:00Z"), ("FUT-RDLV-00001", "2026-10-31T23:00:00Z")]
    assert apply(client, twice).status_code == 422


def test_daftar_perubahan_kosong_ditolak(client: TestClient) -> None:
    assert client.post(PLAN + "/apply", json={"perubahan": []}).status_code == 422


def test_jam_tanpa_zona_dianggap_wib(client: TestClient) -> None:
    upload(client, [row(1)])  # berangkat 04.34, ETA surat jalan 06.04 WIB
    assert apply(client, [("FUT-RDLV-00001", "2026-11-01T05:00:00")]).status_code == 200
    t = trips_of(client)["FUT-RDLV-00001"]
    assert t["planned_departure_time"] == "2026-10-31T22:00:00Z"  # 05.00 WIB
    assert t["eta_delivery_note"] == "2026-10-31T23:30:00Z"  # 06.04 + 26 mnt = 06.30 WIB


def test_isian_jam_tanpa_detik_kembali_ke_jadwal_awal(client: TestClient) -> None:
    r0 = row(1)
    r0["planned_departure_time"] = pd.Timestamp("2026-11-01 04:34:12")  # file mitra berdetik
    upload(client, [r0])
    awal = trips_of(client)["FUT-RDLV-00001"]
    assert apply(client, [("FUT-RDLV-00001", "2026-11-01T05:00:00+07:00")]).status_code == 200
    # PPIC mengetik 04.34 lagi lewat isian jam (tanpa detik) = batal geser
    assert apply(client, [("FUT-RDLV-00001", "2026-11-01T04:34:00+07:00")]).status_code == 200
    t = trips_of(client)["FUT-RDLV-00001"]
    assert t["berangkat_awal"] is None
    assert t["planned_departure_time"] == awal["planned_departure_time"]
    assert t["eta_delivery_note"] == awal["eta_delivery_note"]


def test_geser_berkali_kali_jadwal_awal_tetap_yang_pertama(client: TestClient) -> None:
    upload(client, [row(1)])  # 04.34 WIB
    # mundur, mundur lagi, lalu maju sedikit (masih setelah jadwal awal)
    for jam in ("05:30", "06:00", "05:10"):
        r = apply(client, [("FUT-RDLV-00001", f"2026-11-01T{jam}:00+07:00")])
        assert r.status_code == 200, r.text
    t = trips_of(client)["FUT-RDLV-00001"]
    assert t["berangkat_awal"] == "2026-10-31T21:34:00Z"
    assert t["planned_departure_time"] == "2026-10-31T22:10:00Z"


def test_truk_tidak_datang_tidak_bisa_digeser(client: TestClient) -> None:
    upload(client, [row(1)])
    event(client, 1, "tidak_datang", "2026-11-01T01:00:00Z")
    assert apply(client, [("FUT-RDLV-00001", "2026-11-01T00:00:00Z")]).status_code == 409


def test_usulan_untuk_hari_tanpa_truk(client: TestClient) -> None:
    plan = client.get(PLAN, params=DAY).json()
    assert (plan["truk"], plan["bentrok"], plan["sisa_bentrok"], plan["geser"]) == (0, 0, 0, [])


def test_hari_kosong_di_sebelah_hari_bertruk(client: TestClient) -> None:
    upload(client, gelombang_besok())  # 1 Nov kosong; truk 2 Nov hanya konteks
    r = client.get(PLAN, params=DAY)
    assert r.status_code == 200, r.text
    assert (r.json()["truk"], r.json()["susu_siap_geser_mnt"], r.json()["geser"]) == (0, 0, [])


def test_rentang_terbalik_ditolak(client: TestClient) -> None:
    r = client.get(PLAN, params={"mulai": "2026-11-02", "sampai": "2026-11-01"})
    assert r.status_code == 422


def test_jadwal_yang_sudah_lewat_jam_sekarang_tidak_bisa_diterapkan(client: TestClient) -> None:
    upload(client, gelombang())  # jadwal berangkat truk 5: 04.38 WIB
    g = client.get(PLAN, params=DAY).json()["geser"][0]
    change = [(g["delivery_id"], g["berangkat_baru"])]
    assert apply(client, change, sekarang="2026-11-01T05:00:00+07:00").status_code == 409
    assert trips_of(client)[g["delivery_id"]]["berangkat_awal"] is None  # tidak tersimpan
    assert apply(client, change, sekarang="2026-11-01T04:00:00+07:00").status_code == 200


def test_truk_di_luar_rentang_tidak_digeser(client: TestClient) -> None:
    upload(client, [row(20), *gelombang_besok()])
    plan = client.get(PLAN, params=DAY).json()  # hanya 1 Nov
    assert (plan["truk"], plan["bentrok"], plan["geser"]) == (1, 0, [])
    assert (
        client.get(PLAN, params={"mulai": "2026-11-02", "sampai": "2026-11-02"}).json()["bentrok"]
        == 4
    )


def test_upload_ulang_mengembalikan_jadwal_mitra(client: TestClient) -> None:
    upload(client, gelombang())
    geser = client.get(PLAN, params=DAY).json()["geser"]
    apply(client, [(g["delivery_id"], g["berangkat_baru"]) for g in geser])
    upload(client, gelombang())
    assert client.get(PLAN, params=DAY).json()["bentrok"] == 4
    assert all(t["berangkat_awal"] is None for t in trips_of(client).values())


def test_sekarang_tanpa_zona_dianggap_wib(client: TestClient) -> None:
    upload(client, gelombang())  # jadwal berangkat truk 5–8: 04.38, 04.40, 04.42, 04.44 WIB
    plan = client.get(PLAN, params={**DAY, "sekarang": "2026-11-01T04:40:00"}).json()
    assert [g["delivery_id"] for g in plan["geser"]] == [f"FUT-RDLV-{n:05d}" for n in (6, 7, 8)]
    assert plan["tidak_bisa_digeser"] == ["FUT-RDLV-00005"]
