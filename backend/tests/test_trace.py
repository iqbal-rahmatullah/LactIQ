import pytest

from app.services.trace import Source, allocate


def test_paling_lama_siap_dipakai_dulu() -> None:
    sources = [
        Source(None, None, 0, 100.0),  # sisa stok awal minggu
        Source("T-A", "FARM-01", 0, 100.0),
        Source("T-B", "FARM-02", 60, 100.0),
    ]
    alloc = allocate(sources, [(0, 60, 150.0), (60, 120, 100.0)], until=180)
    first, second = alloc.shares
    assert first == pytest.approx({0: 100.0, 1: 50.0})
    assert second == pytest.approx({1: 50.0, 2: 50.0})
    # susu truk A ditarik mulai menit 40 (stok awal habis) sampai menit 90
    assert alloc.windows[1] == (40, 90)


def test_dua_kampanye_bersamaan_berbagi_sesuai_laju_tarik() -> None:
    sources = [Source("T-A", "FARM-01", 0, 300.0)]
    a, b = allocate(sources, [(0, 60, 200.0), (0, 60, 100.0)], until=60).shares
    assert a[0] == pytest.approx(200.0) and b[0] == pytest.approx(100.0)


def test_berhenti_di_jam_sekarang() -> None:
    sources = [Source("T-A", "FARM-01", 0, 300.0)]
    (only,) = allocate(sources, [(0, 60, 120.0)], until=30).shares
    assert only[0] == pytest.approx(60.0)


def test_susu_dg02_langsung_ke_thermizer_sebelum_stok_tangki() -> None:
    sources = [
        Source(None, None, 0, 100.0),  # sisa stok awal minggu
        Source("T-A", "FARM-01", 0, 100.0, tank_id="RMT-01", recorded=True),
        Source("T-B", "FARM-02", 30, 60.0, direct=True, recorded=True),  # lewat DG-02
    ]
    (only,) = allocate(sources, [(0, 60, 120.0)], until=60).shares  # 2 L/menit
    # 0–30: stok awal; mulai 30 susu DG-02 dipakai dulu, tidak antre di belakang tangki
    assert only == pytest.approx({0: 60.0, 2: 60.0})


def test_susu_dg02_habis_lalu_lanjut_paling_lama_siap() -> None:
    sources = [
        Source("T-A", "FARM-01", 0, 100.0, tank_id="RMT-01", recorded=True),
        Source("T-B", "FARM-02", 0, 20.0, direct=True, recorded=True),
    ]
    alloc = allocate(sources, [(0, 60, 60.0)], until=60)
    assert alloc.shares[0] == pytest.approx({1: 20.0, 0: 40.0})
    assert alloc.windows == {1: (0, 20), 0: (20, 60)}
