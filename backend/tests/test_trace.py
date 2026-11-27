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
