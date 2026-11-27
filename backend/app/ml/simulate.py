"""Simulasi antrean penerimaan susu: 1 timbangan, 2 titik sampel, 4 bay.

Semua waktu dalam menit sejak titik nol yang sama. Fungsi murni: tanpa DB, tanpa pandas.
Aturan dibaca dari riwayat 9.200 truk dan cocok 100% saat riwayat diputar ulang
(`research/audit.py`):
- timbang      = maks(tiba + 4, timbang truk sebelumnya + 4)
- mulai sampel = maks(timbang + 3, titik sampel bebas); titik bebas saat sampel selesai
- lab lolos    = selesai sampel + lama uji lab (lab tidak antre)
- masuk bay    = maks(lab lolos, bay bebas); bay bebas = selesai degassing + 10
- mulai degassing = masuk bay + 8
Lolos lab duluan, masuk bay duluan. Bay yang dipilih: kosong dengan nomor terkecil (cocok 99,1%
riwayat); kalau semua terisi, yang paling cepat kosong.
"""

from dataclasses import dataclass, field

KE_TIMBANGAN = 4.0
TIMBANG_PER_TRUK = 4.0
KE_TITIK_SAMPEL = 3.0
TITIK_SAMPEL = 2
BAY_KE_DEGASSING = 8.0
BAY_DIBERESKAN = 10.0


@dataclass
class Truck:
    arrival: float  # jam tiba (asli atau perkiraan)
    sample_min: float  # lama ambil sampel
    lab_min: float  # lama uji lab
    degas_min: float  # lama degassing
    # Jam asli yang sudah terjadi, kunci = nama kolom file 03 (mis. "weigh_in_time").
    actual: dict[str, float] = field(default_factory=dict)
    actual_bay: int | None = None
    rejected: bool = False  # lab tidak lolos → tidak ke bay


@dataclass
class Result:
    weigh_in_time: float
    sampling_start_time: float
    sampling_end_time: float
    lab_release_time: float
    bay: int | None = None
    bay_entry_time: float | None = None
    degassing_start_time: float | None = None
    degassing_end_time: float | None = None


def simulate(trucks: list[Truck], now: float | None = None, bays: int = 4) -> list[Result]:
    """Jam tiap tahap per truk, urutan hasil = urutan masukan."""

    def at(t: Truck, key: str, computed: float) -> float:
        if key in t.actual:
            return t.actual[key]
        return computed if now is None else max(computed, now)

    out: list[Result | None] = [None] * len(trucks)
    scale_free = float("-inf")
    points = [float("-inf")] * TITIK_SAMPEL
    for i in sorted(range(len(trucks)), key=lambda k: trucks[k].arrival):
        t = trucks[i]
        weigh = at(t, "weigh_in_time", max(t.arrival + KE_TIMBANGAN, scale_free))
        scale_free = weigh + TIMBANG_PER_TRUK
        p = points.index(min(points))
        start = at(t, "sampling_start_time", max(weigh + KE_TITIK_SAMPEL, points[p]))
        end = at(t, "sampling_end_time", start + t.sample_min)
        points[p] = end
        release = at(t, "lab_release_time", end + t.lab_min)
        out[i] = Result(weigh, start, end, release)

    results = [r for r in out if r is not None]
    free = [float("-inf")] * bays
    queue = [i for i in range(len(trucks)) if not trucks[i].rejected]
    for i in sorted(queue, key=lambda k: results[k].lab_release_time):
        t, r = trucks[i], results[i]
        ready = [k for k in range(bays) if free[k] <= r.lab_release_time]
        b = (
            t.actual_bay
            if t.actual_bay is not None
            else ready[0]
            if ready
            else free.index(min(free))
        )
        entry = at(t, "bay_entry_time", max(r.lab_release_time, free[b]))
        degas_start = at(t, "degassing_start_time", entry + BAY_KE_DEGASSING)
        degas_end = at(t, "degassing_end_time", degas_start + t.degas_min)
        free[b] = degas_end + BAY_DIBERESKAN
        r.bay, r.bay_entry_time = b, entry
        r.degassing_start_time, r.degassing_end_time = degas_start, degas_end
    return results
