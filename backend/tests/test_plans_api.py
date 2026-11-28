from collections.abc import Iterator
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
from app.services.weekly import proportional_cut


@pytest.fixture
def client(db_session: Session, tmp_path: Path) -> Iterator[TestClient]:
    app.dependency_overrides[get_session] = lambda: db_session
    app.dependency_overrides[get_predictor] = lambda: Predictor(tmp_path)
    app.dependency_overrides[get_history] = lambda: None
    yield TestClient(app)
    app.dependency_overrides.clear()


def xlsx(rows: list[dict[str, object]], sheet: str) -> bytes:
    buf = BytesIO()
    pd.DataFrame(rows).to_excel(buf, sheet_name=sheet, index=False)
    return buf.getvalue()


def trucks(n: int) -> list[dict[str, object]]:
    out = []
    for i in range(n):
        eta = pd.Timestamp("2026-11-01 06:04") + pd.Timedelta(minutes=45 * i)
        out.append(
            {
                "delivery_id": f"FUT-RDLV-{i + 1:05d}",
                "delivery_note_no": f"SJ-01-20261101-F{i + 1:05d}",
                "farm_id": "FARM-01",
                "planned_departure_time": eta - pd.Timedelta(minutes=90),
                "planned_volume_l": 27_500,
                "eta_delivery_note": eta,
            }
        )
    return out


def targets(week: int, packs: int) -> list[dict[str, object]]:
    start = pd.Timestamp("2026-11-01") + pd.Timedelta(days=7 * (week - 1))
    skus = [("ESL-FC-1000-EXP", "ESL Full Cream", 1000), ("ESL-CH-1000-EXP", "ESL Chocolate", 1000)]
    return [
        {
            "proposal_id": f"WPP-{week}{i:03d}",
            "week": week,
            "week_start_sunday": start,
            "sku_id": sku,
            "product_name": name,
            "pack_size_ml": ml,
            "market": "EXP",
            "target_packs": packs,
            "target_volume_l": packs * ml / 1000,
        }
        for i, (sku, name, ml) in enumerate(skus)
    ]


def setup(
    client: TestClient,
    n_trucks: int,
    packs: int,
    week: int = 1,
    extra: list[dict[str, object]] | None = None,
) -> None:
    rows = trucks(n_trucks) + (extra or [])
    files = {"file": ("t.xlsx", xlsx(rows, "Future Supply"), "application/octet-stream")}
    assert client.post("/api/truck-schedule/import", files=files).status_code == 200
    files = {"file": ("p.xlsx", xlsx(targets(week, packs), "Proposed Planning"), "x")}
    r = client.post("/api/weekly-targets/import", files=files)
    assert r.status_code == 200, r.text


def test_neraca_minggu_1_tanpa_kejadian(client: TestClient) -> None:
    setup(client, n_trucks=4, packs=50_000)
    c = client.get("/api/weekly-targets/1/milk-check").json()
    assert c["kebutuhan_susu_l"] == 50_000 + 45_000  # Full Cream 100%, cokelat 90%
    assert c["sisa_minggu_lalu_l"] == 204_900  # Opening Inventory 1 Nov 06.00
    assert c["sisa_perkiraan"] is False
    assert (c["diterima_l"], c["diterima_truk"]) == (0, 0)
    assert (c["akan_datang_l"], c["akan_datang_truk"]) == (4 * 27_500, 4)
    assert c["selisih_l"] == 204_900 + 4 * 27_500 - 95_000
    assert c["status"] == "cukup"
    assert c["penyebab"] == []
    assert c["rencana_awal_selisih_l"] == c["selisih_l"]
    assert c["kurang_pack"] == 0


def event(client: TestClient, n: int, jenis: str, jam: str, **body: object) -> None:
    r = client.post(
        f"/api/truck-trips/FUT-RDLV-{n:05d}/events",
        json={"jenis": jenis, **body},
        params={"sekarang": jam},
    )
    assert r.status_code == 200, (jenis, r.text)


def unload(client: TestClient, n: int, gross: float, tare: float) -> None:
    """10 tombol Nov 1 (UTC 2026-11-01 00:00 + menit), volume resmi = gross − tare."""
    steps = [
        ("berangkat", {}),
        ("tiba", {}),
        ("timbang_masuk", {"gross_weight_kg": gross}),
        ("sampel_mulai", {}),
        ("sampel_selesai", {}),
        ("lab_lolos", {}),
        ("masuk_bay", {}),
        ("degassing_mulai", {}),
        ("degassing_selesai", {}),
        ("timbang_keluar", {"tare_weight_kg": tare}),
    ]
    for k, (jenis, body) in enumerate(steps):
        event(client, n, jenis, f"2026-11-01T{n:02d}:{k * 5:02d}:00Z", **body)


def test_timbang_dan_lab_gagal_jadi_penyebab(client: TestClient) -> None:
    setup(client, n_trucks=4, packs=50_000)
    unload(client, 1, gross=40_800, tare=12_500)  # 28.300 L, rencana 27.500 → +800
    for k, jenis in enumerate(["berangkat", "tiba", "timbang_masuk", "sampel_mulai"]):
        body = {"gross_weight_kg": 40_000} if jenis == "timbang_masuk" else {}
        event(client, 2, jenis, f"2026-11-01T02:0{k}:00Z", **body)
    event(client, 2, "sampel_selesai", "2026-11-01T02:10:00Z")
    event(client, 2, "lab_gagal", "2026-11-01T02:50:00Z")
    c = client.get("/api/weekly-targets/1/milk-check").json()
    assert (c["diterima_l"], c["diterima_truk"]) == (28_300, 1)
    assert (c["akan_datang_l"], c["akan_datang_truk"]) == (2 * 27_500, 2)
    sebab = {p["jenis"]: p for p in c["penyebab"]}
    assert sebab["lab_gagal"]["liter"] == -27_500
    assert sebab["lab_gagal"]["truk"] == ["FUT-RDLV-00002"]
    assert sebab["selisih_timbang"]["liter"] == 800
    assert c["penyebab"][0]["jenis"] == "lab_gagal"  # terbesar dulu
    assert c["rencana_awal_selisih_l"] + sum(p["liter"] for p in c["penyebab"]) == c["selisih_l"]


def test_susu_siap_lewat_minggu_06_pindah_ke_minggu_depan(client: TestClient) -> None:
    # ETA surat jalan Minggu 8 Nov 03.00 → menurut rencana susu siap ±05.40 (masih minggu 1)
    late = trucks(1)[0] | {
        "delivery_id": "FUT-RDLV-00009",
        "delivery_note_no": "SJ-01-20261107-F00009",
        "planned_departure_time": pd.Timestamp("2026-11-08 01:30"),
        "eta_delivery_note": pd.Timestamp("2026-11-08 03:00"),
    }
    setup(client, n_trucks=1, packs=50_000, extra=[late])
    before = client.get("/api/weekly-targets/1/milk-check").json()
    assert before["akan_datang_truk"] == 2
    event(client, 9, "berangkat", "2026-11-07T20:00:00Z")  # 03.00 WIB
    event(client, 9, "tiba", "2026-11-07T22:30:00Z")  # 05.30 WIB → susu siap ±07.00
    c = client.get("/api/weekly-targets/1/milk-check").json()
    assert c["akan_datang_truk"] == 1
    sebab = {p["jenis"]: p for p in c["penyebab"]}
    assert sebab["pindah_minggu"]["liter"] == -27_500
    assert sebab["pindah_minggu"]["truk"] == ["FUT-RDLV-00009"]


def test_mundur_masuk_kebutuhan_minggu_depan_terpisah(client: TestClient) -> None:
    setup(client, n_trucks=2, packs=200_000)
    files = {"file": ("p.xlsx", xlsx(targets(2, 10_000), "Proposed Planning"), "x")}
    assert client.post("/api/weekly-targets/import", files=files).status_code == 200
    short = client.get("/api/weekly-targets/1/milk-check").json()
    assert short["status"] == "tidak_cukup"
    r = client.post("/api/weekly-targets/1/shortage-decision", json={"pilihan": "mundur"})
    assert r.status_code == 200, r.text
    moved = {x["sku_id"]: x["kurang"] for x in r.json()["pengurangan"]}
    assert r.json()["cek"]["status"] == "cukup"

    w2 = {t["sku_id"]: t for t in client.get("/api/weekly-targets/2").json()}
    for sku, packs in moved.items():
        assert w2[sku]["target_packs"] == 10_000  # target asli tetap terbaca
        assert w2[sku]["mundur_packs"] == packs
        assert w2[sku]["mundur_dari_minggu"] == 1
    c2 = client.get("/api/weekly-targets/2/milk-check").json()
    assert c2["kebutuhan_plan_l"] == 10_000 + 9_000
    mpp = {"ESL-FC-1000-EXP": 1.0, "ESL-CH-1000-EXP": 0.9}
    assert c2["kebutuhan_mundur_l"] == pytest.approx(sum(moved[k] * mpp[k] for k in moved), abs=0.1)
    assert c2["mundur_dari"]["minggu"] == 1
    assert c2["mundur_dari"]["packs"] == sum(moved.values())
    assert c2["mundur_dari"]["penyebab"]
    assert c2["sisa_perkiraan"] is True
    assert c2["sisa_minggu_lalu_l"] == max(0, r.json()["cek"]["selisih_l"])


def upload_targets(client: TestClient, week: int, packs: int) -> None:
    files = {"file": ("p.xlsx", xlsx(targets(week, packs), "Proposed Planning"), "x")}
    r = client.post("/api/weekly-targets/import", files=files)
    assert r.status_code == 200, r.text


def test_unggah_ulang_minggu_asal_membatalkan_hasil_mundur(client: TestClient) -> None:
    """Target minggu 1 diunggah ulang = keputusan lama batal; minggu 2 tidak menanggung pack
    ganda."""
    setup(client, n_trucks=2, packs=200_000)
    upload_targets(client, 2, 10_000)
    r = client.post("/api/weekly-targets/1/shortage-decision", json={"pilihan": "mundur"})
    assert r.status_code == 200, r.text
    upload_targets(client, 1, 200_000)
    assert all(t["mundur_packs"] == 0 for t in client.get("/api/weekly-targets/2").json())
    c2 = client.get("/api/weekly-targets/2/milk-check").json()
    assert c2["kebutuhan_mundur_l"] == 0
    assert c2["mundur_dari"] is None


def test_unggah_ulang_minggu_tujuan_mempertahankan_hasil_mundur(client: TestClient) -> None:
    """Target minggu 2 diunggah ulang: pack hasil mundur dari minggu 1 tidak hilang."""
    setup(client, n_trucks=2, packs=200_000)
    upload_targets(client, 2, 10_000)
    r = client.post("/api/weekly-targets/1/shortage-decision", json={"pilihan": "mundur"})
    moved = {x["sku_id"]: x["kurang"] for x in r.json()["pengurangan"]}
    upload_targets(client, 2, 12_000)
    after = {t["sku_id"]: t for t in client.get("/api/weekly-targets/2").json()}
    for sku, packs in moved.items():
        assert after[sku]["target_packs"] == 12_000
        assert after[sku]["mundur_packs"] == packs
        assert after[sku]["mundur_dari_minggu"] == 1
    assert client.get("/api/weekly-targets/2/milk-check").json()["mundur_dari"]["minggu"] == 1


def test_kurang_lalu_kurangi_rata_jadi_cukup(client: TestClient) -> None:
    setup(client, n_trucks=2, packs=200_000)
    c = client.get("/api/weekly-targets/1/milk-check").json()
    assert c["cukup"] is False and c["saran_truk"] >= 1
    # kebutuhan 380.000 L untuk 400.000 pack → 0,95 L/pack
    assert c["kurang_pack"] == -(-(380_000 - c["tersedia_l"]) // 0.95)
    r = client.post("/api/weekly-targets/1/shortage-decision", json={"pilihan": "kurangi"})
    assert r.status_code == 200, r.text
    assert r.json()["cek"]["cukup"] is True
    cuts = [x["kurang"] / x["dari"] for x in r.json()["pengurangan"]]
    assert max(cuts) - min(cuts) < 1e-4  # semua SKU turun dengan persen yang sama


def test_mundur_butuh_target_minggu_depan(client: TestClient) -> None:
    setup(client, n_trucks=2, packs=200_000)
    r = client.post("/api/weekly-targets/1/shortage-decision", json={"pilihan": "mundur"})
    assert r.status_code == 409


def test_tambah_truk_usulan_lalu_simpan_jadi_cukup(client: TestClient) -> None:
    setup(client, n_trucks=2, packs=200_000)
    usul = client.get("/api/weekly-targets/1/truck-proposal").json()
    assert len(usul) >= 1
    r = client.post(
        "/api/weekly-targets/1/shortage-decision", json={"pilihan": "tambah_truk", "truk": usul}
    )
    assert r.status_code == 200, r.text
    assert len(r.json()["truk_baru"]) == len(usul)
    assert r.json()["cek"]["cukup"] is True


def test_potong_rata_total_menutup_kekurangan() -> None:
    cut = proportional_cut({"A": 100_000, "B": 50_000}, {"A": 1.0, "B": 0.5}, deficit=12_500)
    milk = 100_000 * 1.0 + 50_000 * 0.5
    assert cut["A"] * 1.0 + cut["B"] * 0.5 >= 12_500
    assert abs(cut["A"] / 100_000 - cut["B"] / 50_000) < 1e-4
    assert cut["A"] / 100_000 == pytest.approx(12_500 / milk, abs=1e-4)
