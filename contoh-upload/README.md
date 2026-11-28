# Contoh file upload

File Excel di folder ini **siap diupload**: sudah berisi nilai, tidak perlu diisi, dan lolos pemeriksaan impor LactIQ.
Dibuat oleh `backend/scripts/make_contoh_upload.py` dari keluaran generator di `dataset/import/` (dibaca dari data mitra), bukan diketik tangan.

> File `.xlsx` tidak masuk git karena berisi baris data mitra (truk 1–14 Nov dan target minggu 1–2 adalah baris asli). Yang di-commit hanya README ini. Cara membuat ulang ada di bawah.

## Urutan upload (alur normal)

| Urutan | File | Upload di | Hasil yang diharapkan |
|---|---|---|---|
| 1 | `1_jadwal_truk_november.xlsx` | Penerimaan › Jadwal truk | 960 truk, 1–30 Nov (32 truk per hari) |
| 2–5 | `2_target_minggu1.xlsx` … `5_target_minggu4.xlsx` | Rencana › Plan mingguan (satu file = satu minggu) | 44 SKU per minggu; susu keempat minggu **cukup** |
| 6 | (tanpa file) | Rencana › Jadwal blok › Minggu 2 › **Susun jadwal**, lalu **Setujui jadwal** | ±45 detik, ±56 kampanye, ±97% pack terjadwal |

Setelah langkah 6, halaman Produksi, Tangki, Penerimaan (tombol truk hari H), Neraca, dan Telusur terisi.
Jam demo = Rabu 11 Nov 10.30 (minggu 2). Angka "cukup" atau "kurang" bergeser setelah tombol truk ditekan, karena pasokan susu dihitung ulang.

## Skenario demo (opsional)

| File | Upload di | Untuk menunjukkan | Kembalikan dengan |
|---|---|---|---|
| `skenario_bay_padat.xlsx` | Penerimaan › Jadwal truk | 1.491 truk pola riwayat (±50 per hari): truk antre bay, lalu muncul dialog **Atur jam berangkat supaya bay tidak bentrok** | upload ulang file 1 |
| `skenario_susu_kurang_minggu3.xlsx` | Rencana › Plan mingguan | target minggu 3 naik 10%: susu **kurang ±407 rb L**. Di Kecukupan susu pilih *Minta pasokan susu*, *Mundurkan order ke minggu depan*, atau *Kurangi target* | upload ulang file 4 |

Coba skenario bay padat **sebelum menekan tombol truk**. Truk yang sudah punya jam asli tidak boleh ditimpa, jadi upload jadwal truk berikutnya akan ditolak sampai DB dikosongkan. Skenario susu kurang bisa dicoba kapan saja.

## Membuat ulang

Butuh dataset mitra (`DATA_DIR` di `backend/.env`):

```bash
cd backend
uv run python scripts/make_truck_schedule_nov.py
uv run python scripts/make_truck_schedule_padat.py
uv run python scripts/make_weekly_targets_nov.py
uv run python -m scripts.make_contoh_upload
```
