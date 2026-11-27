# Riset ML vs median: receiving (tahap awal)

Dibuat otomatis oleh `backend/research/report.py` dari `research/out/*.json` (jalankan ulang: `audit` → `run_stages` → `run_chain` → `run_live` → `report`).

## Cara uji

- Data: riwayat 9.200 truk Mei–Okt 2026 (file 03 + 04). Uji akhir hanya Sep+Okt; tuning di Jul+Agu; model dilatih ulang tiap bulan dengan semua data sebelumnya.
- Pembanding: median per farm (cara tim di case1). Pesaing: 8 algoritma ML (regresi kuantil linear, random forest, ExtraTrees, HistGB, LightGBM, XGBoost, CatBoost, gabungan boosting). Optuna TPE: LightGBM 40, XGBoost 30, HistGB 30, CatBoost 20 percobaan.
- Juara ML dipilih dari skor validasi (Jul+Agu), bukan dari hasil uji.
- Semua tebakan dibulatkan ke menit. Rentang 95% dari undi ulang per hari (3.000×). Uji utama per skenario dikoreksi Holm.
- Audit: simulasi antrean memutar ulang riwayat (timbang, sampel, lab 100% tepat; bay 93,4% tepat, sisanya 114 truk yang di riwayat menunggu bay tertentu ±16 menit tanpa aturan yang terbaca). Fitur bebas bocor: 0 salah dari ±900 cek per skenario.

## 1. Per tahap

| Tahap | Mode | Truk uji | Median | Juara ML (dari validasi) | ML | Selisih [95%] | p Holm | Hasil |
|---|---|---|---|---|---|---|---|---|
| ETA telat (tiba vs ETA surat jalan) | rencana (H-1) | 3.051 | 31,23 | XGBoost | 31,22 | −0,01 [−0,06; +0,04] | 1,000 | seri |
| Telat berangkat | rencana (H-1) | 3.051 | 29,21 | XGBoost | 29,23 | +0,02 [−0,04; +0,08] | 1,000 | seri |
| Lama perjalanan (ETA setelah berangkat) | hari H | 3.051 | 13,38 | ExtraTrees | 13,39 | +0,01 [−0,02; +0,04] | 1,000 | seri |
| Ambil sampel | rencana (H-1) | 3.051 | 1,74 | LightGBM | 1,74 | −0,00 [−0,00; 0,00] | 1,000 | seri |
| Ambil sampel | hari H | 3.051 | 1,74 | CatBoost | 1,74 | −0,00 [−0,00; 0,00] | 1,000 | seri |
| Uji lab | rencana (H-1) | 3.051 | 9,75 | XGBoost | 9,75 | −0,00 [−0,03; +0,03] | 1,000 | seri |
| Uji lab | hari H | 3.051 | 9,75 | XGBoost | 9,74 | −0,01 [−0,04; +0,01] | 1,000 | seri |
| Degassing | rencana (H-1) | 3.051 | 4,37 | Gabungan boosting | 3,27 | −1,09 [−1,19; −0,99] | 0,000 | **ML lebih baik** |
| Degassing | hari H | 3.051 | 4,37 | HistGB | 3,28 | −1,09 [−1,19; −0,99] | 0,000 | **ML lebih baik** |
| Tunggu timbang | hari H | 3.051 | 0,97 | CatBoost | 0,31 | −0,66 [−0,74; −0,57] | 0,000 | **ML lebih baik** |
| Jalan + antre titik sampel | hari H | 3.051 | 1,21 | CatBoost | 0,61 | −0,60 [−0,76; −0,44] | 0,000 | **ML lebih baik** |
| Antre bay | hari H | 3.051 | 21,83 | Gabungan boosting | 3,92 | −17,91 [−20,05; −15,77] | 0,000 | **ML lebih baik** |

Ukuran lain, juara ML vs median (uji Sep+Okt):

| Tahap | Mode | ≤15 mnt median / ML | P90 median / ML | Total meleset (jam) | Menang/kalah per truk | Fitur terpenting (kolom acak) |
|---|---|---|---|---|---|---|
| ETA telat (tiba vs ETA surat jalan) | rencana (H-1) | 27,2% / 27,1% | 60 / 60 | 1.588 / 1.587 | +0,3 poin | gap_next 0,03, farm_lag30 0,02, all_lag10 0,01, farm_03 0,00, farm_02 0,00 (-0,01) |
| Telat berangkat | rencana (H-1) | 26,6% / 26,8% | 53 / 52 | 1.485 / 1.487 | +0,1 poin | all_lag10 0,02, farm_lag30 0,01, gap_next 0,01, hour 0,00, all_lag30 0,00 (-0,01) |
| Lama perjalanan (ETA setelah berangkat) | hari H | 58,1% / 57,9% | 24 / 24 | 680 / 681 | +0,0 poin | farm_01 7,76, farm_lag10 5,11, farm_lag30 3,49, farm_03 1,01, farm_02 0,52 (-0,01) |
| Ambil sampel | rencana (H-1) | 100,0% / 100,0% | 3 / 3 | 88 / 88 | +0,1 poin | farm_lag10 0,00, farm_lag30 0,00, all_lag30 0,00, n_plan_2h 0,00 (0,00) |
| Ambil sampel | hari H | 100,0% / 100,0% | 3 / 3 | 88 / 88 | +0,1 poin | hour 0,00, vol_plan 0,00, all_lag10 0,00, all_lag30 0,00, dow 0,00 (0,00) |
| Uji lab | rencana (H-1) | 90,7% / 89,5% | 15 / 16 | 496 / 496 | +0,5 poin | hour 0,01, all_lag10 0,01, gap_next 0,00, farm_03 0,00, farm_lag10 0,00 (-0,00) |
| Uji lab | hari H | 90,7% / 89,4% | 15 / 16 | 496 / 495 | +0,9 poin | gap_prev 0,01, n_jalan 0,00, gap_next 0,00, n_bay 0,00, jam_batas 0,00 (-0,00) |
| Degassing | rencana (H-1) | 99,9% / 100,0% | 9 / 6 | 222 / 167 | +26,4 poin | vol_plan 1,86, all_lag30 0,00, hour 0,00, farm_lag30 0,00 (0,00) |
| Degassing | hari H | 99,9% / 100,0% | 9 / 6 | 222 / 167 | +27,6 poin | vol_plan 1,87, farm_lag10 0,00, n_bay 0,00, n_tiba_60 0,00, n_lab 0,00 (-0,00) |
| Tunggu timbang | hari H | 100,0% / 100,0% | 4 / 1 | 49 / 16 | +18,3 poin | n_antre_timbang 1,24, n_tiba_60 0,04, n_antre_sampel 0,02, n_lab 0,01, n_sampel 0,00 (0,00) |
| Jalan + antre titik sampel | hari H | 99,4% / 100,0% | 5 / 2 | 62 / 31 | +12,4 poin | n_antre_sampel 0,85, n_sampel 0,23, n_tiba_60 0,07, n_lab 0,01, all_lag10 0,01 (-0,00) |
| Antre bay | hari H | 60,7% / 94,4% | 69 / 12 | 1.110 / 199 | +56,4 poin | n_bay 10,71, n_antre_bay 10,66, n_plan_2h 0,40, all_lag10 0,24, jam_batas 0,09 (-0,01) |

Semua uji sekaligus (768 = skenario × model × 8 ukuran, Holm): ML nyata lebih baik di 268, nyata lebih buruk di 13.

## 2. Rantai ujung-ke-ujung, mode rencana (H-1)

Tiba = ETA surat jalan + tebakan telat; lama sampel, lab, degassing ditebak; antrean timbang, titik sampel, dan bay disimulasikan.

| Jam | Median + simulasi | ML + simulasi | Selisih [95%] | p Holm | Hasil | 25–31 Okt (median) | Cakupan P10–P90 Okt (ML) |
|---|---|---|---|---|---|---|---|
| Tiba | 31,23 | 31,22 | −0,01 [−0,06; +0,04] | 0,864 | seri | 29,8 | 81% |
| Timbang | 31,30 | 31,27 | −0,03 [−0,10; +0,04] | 0,864 | seri | 29,9 | 80% |
| Mulai sampel | 31,74 | 31,66 | −0,08 [−0,17; +0,01] | 0,381 | seri | 30,7 | 80% |
| Lab lolos | 33,23 | 33,17 | −0,06 [−0,15; +0,03] | 0,662 | seri | 32,5 | 79% |
| Masuk bay | 46,37 | 46,08 | −0,29 [−0,54; −0,06] | 0,112 | seri | 42,9 | 82% |
| Susu siap | 46,48 | 46,18 | −0,30 [−0,56; −0,04] | 0,117 | seri | 42,9 | 83% |

## 3. Hari H: tebakan sisa menit sampai susu siap

Pembanding = median + simulasi dari kondisi nyata saat tombol ditekan.

| Saat | Metode | Meleset rata-rata | ≤15 mnt | P90 | Selisih vs median + simulasi [95%] | p Holm | Hasil |
|---|---|---|---|---|---|---|---|
| Tombol Berangkat | Median + simulasi | 25,29 | 41,4% | 56 | — | — | pembanding |
| Tombol Berangkat | ML + simulasi | 24,97 | 42,3% | 55 | −0,32 [−0,53; −0,12] | 0,003 | **ML lebih baik** |
| Tombol Berangkat | Langsung: Gabungan boosting | 24,24 | 40,8% | 51 | −1,05 [−1,62; −0,48] | 0,000 | **ML lebih baik** |
| Tombol Berangkat | Hibrida: XGBoost | 23,61 | 42,0% | 49 | −1,69 [−2,11; −1,27] | 0,000 | **ML lebih baik** |
| Tombol Tiba | Median + simulasi | 15,44 | 65,9% | 36 | — | — | pembanding |
| Tombol Tiba | ML + simulasi | 15,00 | 67,8% | 36 | −0,44 [−0,61; −0,27] | 0,000 | **ML lebih baik** |
| Tombol Tiba | Langsung: CatBoost | 14,66 | 67,5% | 33 | −0,79 [−1,15; −0,43] | 0,000 | **ML lebih baik** |
| Tombol Tiba | Hibrida: XGBoost | 14,42 | 67,9% | 31 | −1,03 [−1,32; −0,72] | 0,000 | **ML lebih baik** |
| Tombol Tiba | Rencana 97 mnt | 30,98 | 48,4% | 80 | +15,54 [+13,42; +17,65] | — | info |
| Lab lolos | Median + simulasi | 6,48 | 92,8% | 13 | — | — | pembanding |
| Lab lolos | ML + simulasi | 5,34 | 94,0% | 10 | −1,14 [−1,27; −1,01] | 0,000 | **ML lebih baik** |
| Lab lolos | Langsung: CatBoost | 5,93 | 92,8% | 13 | −0,55 [−0,87; −0,26] | 0,000 | **ML lebih baik** |
| Lab lolos | Hibrida: XGBoost | 5,06 | 96,0% | 11 | −1,42 [−1,67; −1,18] | 0,000 | **ML lebih baik** |

## Yang dipakai produk (aturan pemilik diterapkan otomatis; menunggu review pemilik)

Aturan pemilik: ML dipakai, kecuali median menang nyata.

| Lama tahap | Mode | Pakai | Model | Hasil uji |
|---|---|---|---|---|
| ETA telat (tiba vs ETA surat jalan) | rencana (H-1) | ML | XGBoost | seri |
| Lama perjalanan (ETA setelah berangkat) | hari H | ML | ExtraTrees | seri |
| Ambil sampel | rencana (H-1) | ML | LightGBM | seri |
| Uji lab | rencana (H-1) | ML | XGBoost | seri |
| Degassing | rencana (H-1) | ML | Gabungan boosting | ML lebih baik |

Hari H: berangkat → Hibrida; tiba → Hibrida; lab_lolos → Hibrida. Antrean (timbang, titik sampel, bay) selalu dari simulasi.
