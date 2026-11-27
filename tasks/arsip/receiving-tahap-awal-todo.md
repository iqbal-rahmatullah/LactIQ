# Todo: Tahap Awal Receiving

Rencana lengkap: [plan.md](plan.md). Jangan commit tanpa diminta.

## Fase 0: Fondasi
- [x] T1. Repo, dependensi, path data

## Fase 1: Riset ML vs median
- [x] T2. Modul tahap & fitur bebas bocor
- [x] T3. Simulasi antrean
- [x] T4. Harness benchmark
- [x] T5. Riset per tahap
- [x] T6. Riset ujung-ke-ujung, mode rencana
- [x] T7. Riset mode hari H
- [x] T8. Laporan & usulan juara
- [x] **Checkpoint A**: diputuskan otomatis dengan aturan pemilik (ML kecuali median menang nyata) → semua tahap ML; review pemilik di akhir

## Fase 2: Data sampel
- [x] T9. Jadwal November pola mitra
- [x] T10. Skenario padat pola riwayat
- [x] T11. Target SKU per minggu
- [ ] **Checkpoint B**: pemilik mengecek file sampel (ditunda ke review akhir atas permintaan pemilik)

## Fase 3: Fondasi DB
- [x] T12. Lapisan DB + migrasi

## Fase 4: Irisan A (import jadwal → prediksi → UI)
- [x] T13. Latih & muat model
- [x] T14. Service prediksi
- [x] T15. Import jadwal + API trip
- [x] T16. UI jadwal truk
- [x] **Checkpoint C**: dicek sendiri di aplikasi berjalan (upload November → 960 truk, perkiraan tampil, 390 px rapi)

## Fase 5: Irisan B (hari H)
- [x] T17. Event + prediksi ulang
- [x] T18. Langkah truk 8 tahap
- [x] T19. Halaman Penerimaan pakai API
- [x] **Checkpoint D**: dicek lewat API + tes (Berangkat → tiba dihitung ulang, tombol di luar urutan ditolak)

## Fase 6: Irisan C (target SKU + cek susu)
- [x] T20. Import target + cek susu
- [x] T21. Keputusan saat susu kurang
- [x] T22. UI Plan mingguan
- [x] **Checkpoint E**: minggu 1 = angka case1 (6.150.154 L, 221 truk, lebih 111.329 L); jalur kurang dites otomatis

## Fase 7
- [x] T23. Dokumen
