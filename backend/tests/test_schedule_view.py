"""Pesan pelanggaran kanvas seret: bahasa PPIC, tanpa kode potongan internal solver."""

from app.services.schedule_view import _violation


def test_kode_potongan_jadi_sku_dan_jalur() -> None:
    v = _violation(
        "thermizer bentrok: B2:UHT-ST-200-EXP|J5|wajib|1 & B1:UHT-ST-950-LOCAL|J3|opsional|3"
    )
    assert v.aturan == "Thermizer"
    assert v.pesan == "thermizer bentrok: UHT-ST-200-EXP (J5) & UHT-ST-950-LOCAL (J3)"
    assert v.aset == "J5"


def test_pesan_tanpa_kode_potongan_tetap() -> None:
    v = _violation("susu di tangki mentah minus")
    assert v.pesan == "susu di tangki mentah minus"
    assert v.aturan == "Susu di tangki mentah"
