# Todo: Hari H receiving + Kecukupan susu mingguan

Rencana lengkap: [plan.md](plan.md). Desain: deck Pen HH 1–6. Rencana lama (T1–T23, selesai): [arsip/](arsip/). Jangan commit tanpa diminta.

## Fase 1: Receiving hari H
- [x] T1. Alur 10 tombol + bay pesanan saat Tiba (jam = klik, volume = masuk − keluar, degasser dari bay)
- [x] T2. Master data truk (tanker, farm, plat; tanpa berat) + Pengaturan › Truk
- [x] T3. Terlambat (Tiba merah) & lebih awal (rekomendasi Majukan susu)
- [x] T4. ML hari H ke 10 tombol + aturan bay nomor terkecil di simulasi
- [x] T5. Halaman Penerimaan menampilkan seluruh proses receiving
- [x] **Checkpoint 1**: demo receiving lengkap di /penerimaan

## Fase 2: Kecukupan susu mingguan
- [x] T6. Mesin kecukupan (sisa minggu lalu + diterima + akan datang − kebutuhan; batas Minggu 06.00; penyebab)
- [x] Peta aliran Produksi sesuai master: UB-01/02 → DG-01 → RMT-01/02/03; UB-03/04 → DG-02 → langsung TH-01/02
- [x] T7. Alert global + "Lihat & atasi"
- [x] T8. Halaman Kecukupan susu + hasil mundur terlihat di minggu berikutnya
- [x] **Checkpoint 2**: demo penuh (8 truk lab gagal → alert → Mundurkan → minggu 2 menampilkan hasil mundur)

## Fase 3
- [x] T9. Dokumen (case1-receiving, pertanyaan-mentor). Komentar issue #27–#30, #50, #69: draf di [draft-komentar-issue.md](draft-komentar-issue.md), diposting setelah review

## Fase 4: Jadwal berangkat bebas antre bay (saran mentor: truk yang belum berangkat boleh dimundurkan)
- [x] B1. Pengoptimal geser mundur (service murni) + kolom jadwal berangkat awal (migrasi)
- [x] B2. API usulan (`GET /api/truck-schedule/bay-plan`) + terapkan (`POST …/apply`, hanya mundur, truk belum berangkat)
- [x] B3. UI Jadwal truk: tanda antre bay per truk, dialog usulan setelah upload & per minggu, tanda "digeser"
- [x] B4. Dokumen case1-receiving (cara kerja + bukti)
