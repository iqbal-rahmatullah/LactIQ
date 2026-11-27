from app.ml.simulate import Truck, simulate


def truck(arrival: float, sample: float = 10, lab: float = 30, degas: float = 30) -> Truck:
    return Truck(arrival=arrival, sample_min=sample, lab_min=lab, degas_min=degas)


def test_satu_timbangan_truk_kedua_menunggu_4_menit() -> None:
    hasil = simulate([truck(0), truck(0)])
    assert [r.weigh_in_time for r in hasil] == [4, 8]


def test_dua_titik_sampel_truk_ketiga_menunggu_titik_bebas() -> None:
    hasil = simulate([truck(0, sample=20), truck(0, sample=20), truck(0, sample=20)])
    # timbang 4, 8, 12 → mulai sampel 7, 11, lalu titik pertama baru bebas di 27
    assert [r.sampling_start_time for r in hasil] == [7, 11, 27]


def test_lab_tidak_antre() -> None:
    (r,) = simulate([truck(0, sample=10, lab=37)])
    assert r.lab_release_time == r.sampling_end_time + 37


def test_bay_kelima_menunggu_bay_bebas_10_menit_setelah_degassing() -> None:
    hasil = simulate([truck(0, sample=0, lab=0, degas=30) for _ in range(5)], bays=4)
    rilis = [r.lab_release_time for r in hasil]
    masuk = [r.bay_entry_time for r in hasil]
    assert masuk[:4] == rilis[:4]
    pertama_bebas = masuk[0] + 8 + 30 + 10
    assert masuk[4] == max(rilis[4], pertama_bebas)
    assert hasil[4].degassing_start_time == masuk[4] + 8


def test_bay_dipilih_yang_kosong_dengan_nomor_terkecil() -> None:
    hasil = simulate([truck(0, sample=0, lab=0, degas=5), truck(100, sample=0, lab=0)], bays=2)
    assert hasil[0].bay == 0
    assert hasil[1].bay == 0  # bay 0 sudah kosong lagi → nomor terkecil (99,1% riwayat)


def test_semua_bay_terisi_pilih_yang_paling_cepat_kosong() -> None:
    hasil = simulate(
        [
            truck(0, sample=0, lab=0, degas=50),
            truck(0, sample=0, lab=0, degas=10),
            truck(0, sample=0, lab=0),
        ],
        bays=2,
    )
    assert hasil[2].bay == 1
    assert hasil[2].bay_entry_time == hasil[1].degassing_end_time + 10


def test_jam_asli_menggantikan_perkiraan_dan_menggeser_truk_berikutnya() -> None:
    a = Truck(arrival=0, sample_min=10, lab_min=30, degas_min=30, actual={"weigh_in_time": 20})
    hasil = simulate([a, truck(0)])
    assert hasil[0].weigh_in_time == 20
    assert hasil[1].weigh_in_time == 24


def test_kejadian_yang_belum_terjadi_tidak_boleh_sebelum_sekarang() -> None:
    (r,) = simulate([truck(0)], now=50)
    assert r.weigh_in_time == 50
    assert r.sampling_start_time == 53


def test_truk_lab_gagal_tidak_memakai_bay() -> None:
    gagal = Truck(arrival=0, sample_min=0, lab_min=0, degas_min=30, rejected=True)
    hasil = simulate([gagal, truck(0, sample=0, lab=0)], bays=1)
    assert hasil[0].bay is None
    assert hasil[1].bay_entry_time == hasil[1].lab_release_time
