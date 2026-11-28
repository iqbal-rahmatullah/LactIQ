# Atur jam berangkat: mundur saja vs dua arah (maju ke bay kosong)

Pertanyaan: kalau truk yang belum berangkat juga boleh **dimajukan** ke jam yang bay-nya kosong (disetujui mentor, 28 Nov 2026), apakah hasilnya lebih baik daripada versi lama yang hanya **memundurkan** truk dari jam ramai?

## Cara uji

- Data: riwayat Mei–Okt, 9.200 truk (antre bay asli rata-rata 22 menit, 29% truk antre > 30 menit).
- Rencana disusun oleh pengoptimal yang sama dengan aplikasi (`backend/app/services/bay_plan.py`, `backend/app/solver/bays.py`) di atas perkiraan ML mode rencana. Jam asli disembunyikan.
- Rencana lalu diwujudkan: tiap truk tiba = jam tiba asli + geser (telat sopir tetap seperti aslinya), dan antrean disimulasikan dengan lama sampel, uji lab, dan degassing **asli** truk itu.
- Pembanding: simulasi yang sama tanpa geser, versi mundur saja, dan dua arah dengan batas maju 30/60/90/120 menit.
- Rentang 95%: bootstrap per hari (3.000×).
- Skrip uji ada di scratchpad sesi (`mo_bidir.py`) dan tidak di-commit karena membaca data mitra.

## Hasil

| Ukuran | Tanpa geser | Mundur saja | Dua arah ≤ 30 | **Dua arah ≤ 60** | Dua arah ≤ 90 | Dua arah ≤ 120 |
|---|---|---|---|---|---|---|
| Antre bay rata-rata (mnt) | 22,0 | 5,4 | 5,4 | **5,6** | 5,8 | 5,8 |
| Truk antre > 30 mnt | 29% | 4,7% | 4,7% | **4,9%** | 5,4% | 5,4% |
| Susu siap vs tanpa geser, rata-rata (mnt) | 0 | +20,1 | +1,2 | **−11,0** | −15,3 | −15,4 |
| Susu siap, p90 (mnt) | 0 | +71 | +44 | **+26** | +21 | +22 |
| Truk dimajukan | — | 0% | 22% | **30%** (rata-rata 30 mnt) | 33% | 33% |
| Truk dimundurkan | — | 57% (rata-rata 67 mnt) | 48% | **40%** (rata-rata 40 mnt) | 37% | 37% |
| Total geser jadwal (jam) | — | 5.867 | 4.385 | **3.848** | 3.719 | 3.708 |

Selisih dua arah ≤ 60 dibanding mundur saja (rentang 95%):
- susu siap −31,1 mnt [−32,2; −30,0];
- antre bay +0,2 mnt [0,0; +0,4];
- geser per truk −13,2 mnt [−13,8; −12,5].

## Kesimpulan

1. Antre bay **tetap sama rendahnya** (5,6 vs 5,4 mnt; selisih 0,2 mnt di batas bermakna).
2. **Susu siap jauh lebih awal.** Mundur saja justru membuat susu rata-rata 20 menit lebih lambat dari tanpa geser, karena truk yang dimundurkan kadang tiba setelah bay sudah kosong menunggu. Dua arah memakai bay yang kosong sebelum jam ramai, sehingga susu rata-rata 11 menit lebih awal dari tanpa geser.
3. **Jadwal lebih sedikit diubah:** total geser 34% lebih kecil, dan truk yang dimundurkan turun dari 57% ke 40%.
4. **Batas maju 60 menit dipilih sebagai bawaan.** Lewat 60 menit tambahan manfaatnya kecil (±4 mnt susu), sedangkan antre bay mulai naik.

## Batas yang perlu diketahui

- 30% truk berangkat rata-rata 30 menit lebih awal: farm harus siap (susu sudah diperah dan didinginkan, sopir siap). Batas maju bisa diatur atau dimatikan (0) di Pengaturan › Aturan & batas.
- Susu yang siap lebih awal diam lebih lama di tangki mentah kalau jadwal produksi tidak ikut maju. Di riwayat susu bukan pembatas produksi, jadi produksi tidak bertambah. Batas diam tangki mentah 10–12 jam.
- Truk yang dimajukan sebelum 06.00 pindah ke hari produksi sebelumnya; susunya terhitung di hari itu.
- Model memakai giliran bay (urutan masuk bay tetap, truk ke-k+4 masuk setelah truk ke-k selesai), bukan kapasitas bebas urutan. Di 30 kelompok riwayat total geser hanya 2,6% lebih banyak, tetapi sekitar 400× lebih cepat: 9.200 truk direncanakan dalam ±10 detik.
