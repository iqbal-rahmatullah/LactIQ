import numpy as np
import pytest

from research.metrics import compare, head_to_head, holm, summary


def test_summary_ukuran_dasar() -> None:
    s = summary(np.array([-5.0, 10.0, 20.0]))
    assert s["mae"] == pytest.approx(35 / 3)
    assert s["bias"] == pytest.approx(25 / 3)
    assert s["le5"] == pytest.approx(100 / 3)
    assert s["le10"] == pytest.approx(200 / 3)
    assert s["le30"] == 100
    assert s["maks"] == 20
    assert s["total_jam"] == pytest.approx(35 / 60)


def test_head_to_head_seri_bila_selisih_paling_banyak_setengah_menit() -> None:
    win, lose, tie = head_to_head(np.array([1.0, 5.0, 3.0]), np.array([2.0, 5.4, 10.0]))
    assert (win, lose, tie) == pytest.approx((200 / 3, 0, 100 / 3))


def test_holm_menyesuaikan_dan_menjaga_urutan() -> None:
    assert holm([0.01, 0.04, 0.03]) == pytest.approx([0.03, 0.06, 0.06])


def test_compare_model_lebih_baik_nyata_saat_jauh_lebih_dekat() -> None:
    rng = np.random.default_rng(0)
    days = np.repeat(np.arange(40), 25)
    y = rng.normal(0, 10, size=days.size)
    good = y + rng.normal(0, 1, size=y.size)
    base = y + rng.normal(0, 10, size=y.size)
    r = compare(y, good, base, days, B=500)
    assert r["mae"]["diff"] < 0
    assert r["mae"]["p"] < 0.01
    assert r["mae"]["ci"][1] < 0
