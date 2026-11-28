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

## Fase 5: Neraca volume (realisasi yang terjelaskan + rencana dari jadwal CP-SAT)
- [x] N1. Realisasi: kolom `sfp_milk_l` (isi tangki simpan setara susu segar; fraksi dari master per produk, tanpa master: Blending 0,9 / lainnya 1,0) + migrasi `b3f9c1d2e4a6`; impor ulang `scripts.import_neraca` di `lactiq_dev` & `lactiq_fresh`
- [x] N2. Rencana: `GET /api/neraca/rencana?minggu=N` dari jadwal produksi berlaku (susu masuk, ditarik thermizer, tangki simpan, filler + pack dibagi menurut jam, isi tangki mentah awal/akhir/terendah/tertinggi, jam di atas 210.000 L, selisih pasokan); 404 kalau jadwal belum disusun
- [x] N3. Halaman Neraca: pilihan Realisasi (log pabrik) / Rencana (jadwal produksi); selisih truk → tangki simpan dipecah "masuk proses" vs "tidak masuk proses (kelebihan pasokan, tujuan belum tercatat)"; rencana minggu jam demo + tombol "Susun jadwal produksi"
- [x] N4. Tes: `daily_balance` & `plan_days` (data sintetis), API rencana (cocok dengan ringkasan penjadwal), komponen kedua tampilan + kosong/error
- [x] N5. Uji manual terisolasi (DB `lactiq_neraca_demo`, :8002 + Vite :5175): minggu 1 lewat API, minggu 2 lewat tombol, desktop & 390 px tanpa error/overflow

## Fase 6: Selesai pompa & isi tangki (masuk tercatat, keluar perkiraan)
- [x] P1. Catat tangki tujuan: kolom `truck_trip.tank_id` (migrasi `c5e8a1f4d7b2`, setelah `b3f9c1d2e4a6`). Tombol Selesai degassing (`degassing_selesai`) menerima `tank_id`: wajib & harus RMT yang dialiri degasser truk menurut pipa master (DG-01 → RMT-01/02/03); kosong untuk degasser tanpa tangki (DG-02 → langsung thermizer); salah = 422 berbahasa Indonesia
- [x] P2. Isi tangki susu mentah `GET /api/tanks/raw?sekarang=`: per RMT isi, % kapasitas, umur susu tertua vs batas diam (master), truk + sisa liter, peringatan lewat kapasitas/batas diam. Masuk = catatan pompa; keluar = perkiraan dari tarikan thermizer jadwal berlaku minggu itu, paling lama siap dipakai dulu lintas tangki (`services/raw_tanks.py`); tanpa jadwal berlaku: keluar belum diperkirakan (diberi catatan)
- [x] P3. Telusur memakai catatan: `schedule_view.milk_sources` (dipakai telusur & isi tangki) memakai jam pompa + tangki asli, susu DG-02 dipakai thermizer lebih dulu (`trace.allocate`), truk lab gagal/tidak datang tidak dihitung, truk tanpa catatan tetap perkiraan; field `tangki_id`/`langsung`/`tercatat` di telusur kampanye & truk
- [x] P4. Penerimaan: dialog Selesai degassing memilih RMT (isi & kapasitas terkini, "tidak muat" ditandai) untuk truk DG-01; DG-02 "Langsung ke thermizer (DG-02)"; simpan terkunci sampai tangki dipilih
- [x] P5. Halaman Tangki: kartu per RMT + keterangan masuk tercatat/keluar perkiraan (grup tangki lain tetap dari master). Telusur: kolom Tangki, jam perkiraan bertanda ≈, teks tercatat vs perkiraan, truk DG-02 = "Belum ditarik thermizer"
- [x] P6. Tes: API tombol (3), `allocate` DG-02 (2), `tank_view` (2), API tangki (2), API telusur (2); komponen dialog (3), Tangki (3), Telusur (3). Migrasi dijalankan di `lactiq_dev`, `lactiq_fresh`, `lactiq_halaman`
- [x] P7. Uji manual terisolasi (DB `lactiq_pompa_demo`, :8003 + Vite :5176): jadwal truk November + target minggu 2, CP-SAT minggu 2 (48 dtk), 7 truk 11 Nov lewat API (RMT-01 ×2, RMT-02, RMT-03, DG-02, 2 truk menunggu Selesai degassing). Tangki 10.30 & 14.00, dialog DG-01/DG-02, Telusur mundur/maju, simpan lewat UI; desktop 1440 & HP 390 tanpa error/overflow. DB demo dihapus setelahnya
