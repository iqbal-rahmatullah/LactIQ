# Draf komentar progres issue (belum diposting, menunggu review owner)

Posting setelah review: `gh issue comment <nomor> --body-file <file>`.

## #27 Event tombol truk + prediksi ulang
Progres (rencana hari H, belum di-commit):
- 10 tombol berurutan: berangkat → tiba → timbang masuk → sampel mulai → sampel selesai → hasil lab → masuk bay → mulai degassing → selesai degassing → timbang keluar (+ tidak datang, majukan). Di luar urutan → 409.
- Jam = jam klik / jam demo (`sekarang`); field jam dihapus dari `TruckEventIn`.
- Volume resmi = timbang masuk − timbang keluar (timbang keluar ≥ masuk → 422).
- Bay dipesan saat Tiba (nomor terkecil yang kosong saat perkiraan lab lolos), dikonfirmasi di Masuk bay; bay baru bebas 10 mnt setelah degassing; DG dari bay.
- ML: hibrida "Lab lolos" berhenti setelah Masuk bay; perkiraan timbang keluar = selesai degassing + 12 mnt. Aturan bay simulasi → nomor terkecil (ketepatan bay riwayat 25,0% → 93,0%; jam tetap 93,4%).

## #28 Stepper truk
Stepper sekarang 11 titik (Terjadwal + 10 tombol), jam asli vs perkiraan (≈), status gagal lab / tidak datang.

## #29 Halaman Penerimaan pakai API
/penerimaan menampilkan seluruh proses: di jalan → gerbang & timbang → titik sampel (x/2) → lab QC → antre bay → UB-01..04 (kosong/dipesan/terisi/bersih-bersih) → DG-01/02 → tangki susu mentah / langsung thermizer → timbang keluar. Tab Di jalan / Di pabrik / Selesai / Bermasalah, KPI termasuk status kecukupan minggu ini. Dicek desktop + 390 px.

## #30 Terlambat + Tidak datang
Terlambat otomatis (aturan lama) → tombol berikutnya merah, PPIC cukup menekan Tiba (jam klik). "Ubah perkiraan tiba" dihapus (keputusan owner). Truk lebih awal + ada bay kosong → kartu Rekomendasi: majukan susu (Majukan / Abaikan), keputusan dicatat.

## #50 Kejadian receiving → cek susu
Tahap ini: cek **mingguan** (sisa minggu lalu + diterima + akan datang − kebutuhan, jendela Minggu 06.00) dihitung ulang setiap tombol, dengan daftar penyebab (rencana awal + Σ penyebab = selisih). Alert global + halaman Rencana › Kecukupan susu. Memajukan/memundurkan order produksi per kampanye masih menunggu tahap produksi.

## #69 Keputusan susu kurang
Halaman Kecukupan susu: 3 pilihan dengan angka dampak, tanpa "Disarankan": Minta pasokan susu (truk tambahan di jam ETA paling sepi), Mundurkan order ke minggu depan, Kurangi target (keduanya potong rata). Keputusan dicatat (`milk_decision`); hasil mundur disimpan terpisah (`carried_packs`) dan terlihat di minggu berikutnya (banner, chip oranye per SKU, kebutuhan terpecah). Riset SAA/peluang (N1) belum dikerjakan.
