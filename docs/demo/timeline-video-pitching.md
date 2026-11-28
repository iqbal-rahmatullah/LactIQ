# Timeline Video Demo LactIQ (pitching)

- **Aplikasi demo:** http://localhost:5175 (backend :8002, DB `lactiq_halaman`). Jam demo di header: **Rab, 11 Nov 2026 · 10.30**.
- **Durasi:** versi lengkap **6:51** (maks. 7 menit). Versi pendek **±5:00** sesuai slide *Final 05 · Demo* ("DEMO · ±5 MENIT").
- **Fokus video:** *melihat LactIQ bekerja*. Cerita Pak Suroto dari slide 02 dilanjutkan: satu hari kerja PPIC dari jadwal truk sampai produk jadi, termasuk *what-if* tiap kejadian.

## Video yang sudah dirender (4:57)

**File:**
- `demo-video/out/lactiq-demo.mp4`: narasi sementara (TTS Damayanti), efek suara, dan subtitle.
- `demo-video/out/lactiq-demo_tanpa_narasi.mp4`: efek suara dan subtitle saja, untuk dinarasikan langsung atau direkam ulang.

**Dibuat dari aplikasi asli.** Tangkapan layarnya diambil dari aplikasi asli di DB salinan `lactiq_video` (jam demo 10.30), lalu diberi:
- gerak kamera;
- kursor dengan riak klik;
- file Excel yang diseret;
- dialog yang muncul memantul;
- sorotan dan label angka dari layar;
- tag *what-if*;
- subtitle karaoke.

Cara merekam ulang atau mengganti suara ada di `demo-video/README.md`.

| # | Waktu | Adegan |
|---|---|---|
| 1 | 0:00–0:11 | Pembuka (motion graphic → Beranda) |
| 1b | 0:11–0:41 | Konfigurasi master data mesin & pipa: ikon Pengaturan → seret Filling line dari katalog ke kanvas (FL-11) → simpan ditolak "1 mesin belum tersambung" → tarik pipa AT-05 → FL-11, isi kecepatan isi & lama CIP, pilih AT-05 → "Mesin & pipa tersimpan" → kembali ke Beranda |
| 2 | 0:41–0:59 | Dashboard Eksekutif |
| 3 | 0:59–1:36 | ⭐ Upload jadwal truk → perkiraan tiap truk → rekomendasi maju/mundur ("Maju 1 jam" di kalender) |
| 4 | 1:36–2:09 | *What-if* permintaan naik → kurang 407.218 L → tambah 15 truk |
| 5 | 2:09–2:42 | Susun ulang CP-SAT (dipercepat) → geser manual → "thermizer bentrok" → setujui |
| 6 | 2:42–2:55 | Peta aliran mesin & pipa |
| 7 | 2:55–3:12 | Hari H: alur proses + jam asli vs perkiraan per tahap |
| 8 | 3:12–4:15 | ⭐ *What-if* hari H: truk telat, tidak datang, lab gagal, FL-03 berhenti (tiap kejadian → usulan → setujui) |
| 9 | 4:15–4:39 | Hilir: pilih tangki → isi RMT-01 → telusur mundur/maju → neraca |
| 10 | 4:39–4:57 | Penutup + logo |

Narasi adegan 1b:
> Sebelum mulai, mesin dan pipa pabrik cukup digambar sekali di LactIQ. Mesin baru tinggal diseret dari katalog ke kanvas. Saat disimpan, LactIQ langsung memvalidasi: mesin yang belum tersambung pipa ditolak. Sambungkan pipanya, lalu lengkapi parameter yang wajib diisi. Setelah lolos validasi, data mesin baru langsung dipakai penjadwal.

Dibanding rencana di bawah (6:51), video ini lebih padat karena tidak ada waktu tunggu rekam layar. Narasi adegan 8 ditambah dua kalimat pembuka yang sama dengan teks layar: "Setiap kejadian langsung menjadi usulan jadwal. Jadwal yang berlaku tidak berubah sampai disetujui."

## Yang tidak diulang di video (sudah ada di deck FINAL)

| Sudah di slide | Isi | Di video |
|---|---|---|
| 02 · Masalah | Kisah Pak Suroto, truk telat −15 s/d +100 mnt, jadwal Excel manual | tidak dijelaskan lagi; video langsung melanjutkan cerita |
| 03 · LactIQ satu gambar | Empat area: Penerimaan, Rencana, Produksi, Laporan | cukup ditunjukkan lewat menu, tanpa penjelasan arsitektur |
| 04 · Cara kerja AI | 9.200 truk, model per tahap, CP-SAT, pemeriksa aturan | tanpa nama model dan tanpa diagram |
| 06 · Bukti prediksi | Antre bay 22 → 6 mnt, 29% > 30 mnt, bay terpakai 45% | **tanpa angka evaluasi** |
| 07 · Bukti penjadwal | Plan terkejar 78% → 99,7%, CIP 139 → 55, filler +26% | **tanpa angka evaluasi** |

Angka yang muncul di video hanya **keluaran aplikasi saat itu**: isi dialog, toast, dan kartu. Angka itu dibiarkan tampil di layar dan tidak dibacakan sebagai bukti.

## Timeline ringkas

| # | Versi lengkap | Versi ±5 mnt | Adegan | Halaman |
|---|---|---|---|---|
| 1 | 0:00–0:11 (11 dtk) | 11 dtk | Pembuka (sudah dirender: `demo-video/out/scene1.mp4`) | motion graphic → Beranda |
| 2 | 0:11–0:31 (20 dtk) | 15 dtk | Dashboard Eksekutif | Beranda |
| 3 | 0:31–1:41 (70 dtk) | 55 dtk | ⭐ Upload jadwal truk → perkiraan tiap tahap → rekomendasi jam berangkat (maju/mundur) | Penerimaan › Jadwal truk |
| 4 | 1:41–2:31 (50 dtk) | 40 dtk | *What-if* permintaan naik → susu kurang → 3 pilihan | Rencana › Plan mingguan → Kecukupan susu |
| 5 | 2:31–3:26 (55 dtk) | 35 dtk | Jadwal produksi CP-SAT dan geser manual yang diperiksa aturan | Rencana › Jadwal blok |
| 6 | 3:26–3:46 (20 dtk) | — (dipotong) | Peta aliran mesin dan pipa | Produksi |
| 7 | 3:46–4:11 (25 dtk) | 20 dtk | Hari H: alur proses dan perkiraan tiap tahap | Penerimaan › Hari ini |
| 8 | 4:11–5:41 (90 dtk) | 75 dtk | ⭐ *What-if*: truk telat, tidak datang, lab gagal, mesin berhenti | Penerimaan, Produksi |
| 9 | 5:41–6:36 (55 dtk) | 40 dtk | Hilir: pilih tangki → isi tangki → telusur asal susu → neraca | Penerimaan, Tangki, Telusur, Neraca |
| 10 | 6:36–6:51 (15 dtk) | 10 dtk | Penutup | Beranda |

Pada versi ±5 menit:
- adegan 6 dibuang, karena peta tetap muncul di adegan 8d;
- di adegan 8, bagian "tidak datang" cukup ditampilkan cepat;
- di adegan 9, bagian Neraca dilewati.

---

## Detail per adegan

### 1 · Pembuka (11 dtk) · sudah dirender

**File:** `demo-video/out/scene1.mp4` (dengan narasi sementara) dan `demo-video/out/scene1_tanpa_narasi.mp4` (hanya efek suara).

**Visual (Remotion, gaya deck FINAL):**

| Waktu | Visual |
|---|---|
| 0–2,9 dtk | "Satu hari kerja **Pak Suroto.**" dengan jam 06.00 → 10.30 |
| 2,9–6,3 dtk | Deretan mesin dirangkai aliran susu dari truk sampai pack |
| 6,3–8,2 dtk | Logo LactIQ dan "Lihat LactIQ bekerja" |
| 8,2–11 dtk | Jendela aplikasi naik dengan efek 3D, cincin di jam 10.30, lalu Beranda penuh layar (menyambung ke adegan 2) |

**Narasi** (sementara memakai TTS Damayanti; ganti dengan rekaman suara sendiri):
> Kita ikuti satu hari kerja Pak Suroto. Dari jadwal truk, sampai susu menjadi produk. Bersama LactIQ.

### 2 · Dashboard Eksekutif (20 dtk)

**Aksi:** gulir pelan berurutan:
1. Target minggu ini.
2. Susu minggu ini.
3. Truk hari ini (7 diperkirakan telat).
4. Produksi sekarang (5 jalur, garis merah = sekarang).
5. Perlu perhatian ("Truk FUT-RDLV-00321 diperkirakan telat 266 menit").

**Narasi:**
> Pagi ini Pak Suroto tidak perlu membuka banyak file. Satu layar menunjukkan target minggu ini, cukup tidaknya susu, truk hari ini, dan produksi yang sedang jalan. Yang perlu perhatian langsung terlihat, misalnya truk yang belum juga tiba.

### 3 · ⭐ Jadwal truk dan rekomendasi jam berangkat (70 dtk)

**Aksi:**
1. Buka Penerimaan › tab **Jadwal truk**.
2. Seret `contoh-upload/skenario_bay_padat.xlsx` ke kotak upload.
3. Muncul toast "Jadwal truk tersimpan: 1.491 truk". Tunjuk satu kartu truk: **Tiba ≈ (rentang)**, **Susu siap ≈**, dan **Antre bay ≈** (kuning).
4. Dialog **"Atur jam berangkat supaya bay tidak bentrok"** terbuka otomatis. Angka di layar:
   - 847 truk antre bay;
   - 293 truk lebih awal · 373 truk lebih lambat;
   - susu siap −18,4 mnt.
5. Gulir tabel. Tunjuk satu baris **Maju** (hijau) dan satu baris **Mundur** (ungu), lalu kolom "Kalau tidak digeser" dibanding "Sesudah digeser".
6. Klik **Terapkan 666 jam baru**. Tunjuk kartu kalender, misalnya "Berangkat 03.37 (maju 1 jam)" dan "(mundur 16 mnt)".

**Narasi:**
> Pak Suroto mengunggah jadwal truk sebulan dari mitra, apa adanya. Untuk setiap truk, LactIQ langsung memperkirakan kapan tiba, kapan susunya siap, dan siapa yang akan antre di bay. Lalu LactIQ mengusulkan jam berangkat baru. Truk dimajukan ke jam yang bay-nya masih kosong, atau dimundurkan dari jam ramai, supaya tiba tepat saat bay kosong. Truk yang sudah berangkat tidak disentuh. Pak Suroto tinggal memeriksa, mengubah kalau perlu, lalu menerapkan.

**Catatan:**
- Jangan bacakan angka evaluasi; buktinya ada di slide 06.
- "316 truk tetap antre" adalah truk yang jam berangkatnya sudah lewat jam demo. Cukup sebut "yang sudah berangkat tidak diubah".
- **Di luar kamera:** setelah adegan ini, upload `contoh-upload/1_jadwal_truk_november.xlsx` untuk kembali ke jadwal November mitra.

### 4 · What-if: permintaan naik, susu kurang (50 dtk)

**Aksi:**
1. Buka Rencana › tab **Plan mingguan**, pilih **Minggu 3**.
2. Seret `contoh-upload/skenario_susu_kurang_minggu3.xlsx` (target naik 10%).
3. Di kartu "Cek susu cukup", klik **Lihat & atasi**.
4. Halaman Kecukupan susu menampilkan pill merah "Kurang ±407.218 L" dan bagian "Kenapa berubah sejak awal minggu".
5. Tunjuk tiga pilihan: **Minta pasokan susu**, **Mundurkan order ke minggu depan**, **Kurangi target**.
6. Pilih **Minta pasokan susu**. Tunjukkan daftar 15 truk (farm dan jam bisa diubah), lalu klik **Simpan keputusan**.
7. Muncul banner hijau "Keputusan tersimpan · susu minggu 3 sekarang cukup", dan truk tambahan masuk Jadwal truk.

**Narasi:**
> Bagaimana kalau target minggu depan naik? Begitu file target diunggah, LactIQ membandingkan kebutuhan susu dengan susu yang akan datang, dan susunya ternyata kurang. Pak Suroto diberi tiga pilihan beserta dampaknya: minta truk tambahan di jam paling sepi, mundurkan sebagian order, atau kurangi target secara rata. Ia memilih tambah truk. Susu kembali cukup, dan truk barunya langsung masuk jadwal.

**Teks layar:** `What-if: permintaan naik`

### 5 · Jadwal produksi (55 dtk)

**Aksi:**
1. Buka Rencana › **Jadwal blok 3 hari** (Minggu 2).
2. Klik **Susun ulang**. Proses ini ±45 detik, jadi **potong atau percepat** saat edit. Muncul toast "Usulan V2 tersusun …".
3. Tunjuk Gantt "Kampanye per jalur" (sterilizer → aseptic tank → filler; abu-abu = CIP) dan grafik "Susu siap vs dipakai".
4. Klik **Atur (seret)** dan seret satu kampanye. Muncul "Memeriksa aturan…", lalu "2 pelanggaran: thermizer bentrok …". Klik **Kembalikan semua**.
5. Klik **Lihat**, lalu **Setujui jadwal**. Muncul toast "Jadwal V2 berlaku untuk minggu 2".

**Narasi:**
> Dulu jadwal disusun sel demi sel di Excel. Sekarang Pak Suroto cukup menekan Susun. LactIQ menyusun kampanye produksi per jalur, dari sterilizer, aseptic tank, sampai filler, lengkap dengan CIP, dan hanya memakai susu yang sudah siap. Kalau ingin menggeser secara manual, setiap geseran langsung diperiksa aturan; di sini thermizer bentrok, jadi tidak bisa diusulkan. Jadwal baru berlaku setelah disetujui.

**Catatan:** jangan bacakan persen pack atau jumlah CIP; itu ada di slide 07.

### 6 · Peta aliran (20 dtk, dipotong di versi ±5 mnt)

**Aksi:**
1. Buka Produksi › **Peta aliran**. Tunjuk "Ringkasan sekarang".
2. Klik salah satu "Kampanye berjalan"; jalurnya tersorot di peta.
3. Pindah ke **Gantt** sebentar, lalu kembali ke Peta aliran.

**Narasi:**
> Jadwal yang berlaku langsung tampil sebagai peta mesin dan pipa: mesin mana yang jalan, kampanye apa yang diproses, dan jalurnya dari tangki sampai filler.

> **Di luar kamera:** siapkan adegan 7–9. Langkahnya ada di bagian [Urutan rekam](#urutan-rekam-beda-dengan-urutan-tayang).

### 7 · Hari H: perkiraan tiap tahap (25 dtk)

**Aksi:**
1. Buka Penerimaan › **Hari ini**.
2. Tunjuk "Alur proses hari ini": gerbang & timbang → titik sampel → lab QC → antre bay. Dari bay ada dua rute: UB-01/02 → DG-01 → tangki mentah, dan UB-03/04 → DG-02 → langsung thermizer. Setelah itu timbang keluar.
3. Buka satu kartu truk. Tunjuk langkah 10 tahap: jam tanpa tanda adalah jam asli dari tombol, jam bertanda ≈ adalah perkiraan.

**Narasi:**
> Pada hari H, setiap truk punya perkiraan jam di sepuluh tahap, dari berangkat sampai timbang keluar. Begitu petugas menekan tombol, jam asli menggantikan perkiraan, dan truk lain di belakangnya ikut dihitung ulang.

### 8 · ⭐ What-if hari H (90 dtk)

**Teks layar di awal adegan:** `Setiap kejadian → usulan jadwal · jadwal berlaku tetap sampai disetujui`

**8a · Truk terlambat (25 dtk)**
1. Buka tab **Bermasalah**, cari **FUT-RDLV-00322** (Terlambat).
2. Klik **Berangkat** → Simpan. Muncul toast "berangkat 10.30. Perkiraan tiba …".
3. Dialog **"Usulan jadwal V… · Susu kurang/terlambat (FUT-RDLV-00322)"** muncul. Tunjuk "Potongan berubah" dan "Susu terendah dari sekarang".
4. Klik **Setujui jadwal**.

> Truk ini baru berangkat, terlambat berjam-jam. LactIQ menghitung ulang jam tiba dan jam susu siap, mengecek dampaknya ke produksi, lalu menyusun usulan. Hanya bagian jadwal yang belum berjalan yang digeser.

**8b · Truk tidak datang (15 dtk)**
1. Klik **Tidak datang** pada **FUT-RDLV-00321** → Simpan. Muncul toast "… 27.629 L dihapus dari hitungan susu."
2. Kalau usulan muncul, klik Setujui atau Tutup.

> Kalau truk tidak datang, susunya langsung keluar dari hitungan minggu ini, dan jadwal ikut disesuaikan.

**8c · Lab tidak lolos (20 dtk)**
1. Pada **FUT-RDLV-00323** (posisinya di Lab QC), klik **Lab lolos**.
2. Pilih **Tidak lolos** → **Simpan: hasil lab**. Muncul toast "tidak lolos lab … tidak dibongkar".
3. Truk pindah ke tab Bermasalah.

> Hasil lab tidak lolos? Susunya tidak dibongkar, pasokan dihitung ulang, dan usulan jadwal muncul di halaman yang sama.

**8d · Mesin berhenti (30 dtk)**
1. Buka Produksi › Peta aliran, klik **FL-03** → **Tandai berhenti**.
2. Pilih alasan "Conveyor macet / kemasan numpuk". Perkiraan selesai diambil dari riwayat kerusakan.
3. Klik **Simpan & susun ulang**. Muncul "Usulan jadwal V… · FL-03 berhenti 10.30–11.18" dengan perubahan "Dijeda sampai mesin jalan lagi" dan "Pindah filler".
4. Klik **Setujui jadwal**. FL-03 berubah merah di peta.

> Mesin filler berhenti. Pak Suroto tidak perlu merevisi Excel lagi. Ia cukup memilih alasannya; LactIQ memperkirakan lama berhenti dari riwayat, lalu menyusun ulang. Potongan yang sedang jalan dijeda, yang belum mulai dipindah ke filler lain. Pipa juga bisa ditandai berhenti.

### 9 · Sampai hilir (55 dtk)

1. **Pilih tangki (15 dtk).** Di Penerimaan, buka **FUT-RDLV-00324** (degassing di UB-01) → **Selesai degassing**.
   - Muncul pilihan RMT-01/02/03 dengan isi dan sisa ruangnya. Pilih **RMT-01** → Simpan.
2. **Tangki (10 dtk).** Buka Produksi › **Tangki**. Kartu RMT-01 menampilkan isi, persen kapasitas, umur susu tertua dibanding batas diam, dan truk di dalamnya.
3. **Telusur (20 dtk).** Buka Laporan › **Telusur asal susu**, pilih kampanye yang sedang berjalan.
   - Tabel "Asal susu" menampilkan truk, farm, liter, dan tangki.
   - Klik **Telusur maju** pada satu truk. Muncul "Laporan penarikan (perkiraan)": kampanye dan jam pemakaian susu truk itu.
4. **Neraca (10 dtk; dilewati di versi ±5 mnt).** Buka Laporan › **Neraca volume** → **Rencana (jadwal produksi)**.
   - Per hari: susu masuk → thermizer → tangki simpan → filler.

**Narasi:**
> Susu yang selesai dipompa dicatat ke tangki tujuannya, jadi isi dan umur susu tiap tangki selalu terlihat. Kalau ada masalah mutu, LactIQ menelusuri ke dua arah: produk ini berasal dari truk mana, dan susu dari truk ini terpakai di kampanye mana. Neraca menunjukkan aliran susu dari truk sampai filler.

### 10 · Penutup (15 dtk)

**Layar:** kembali ke Beranda.

**Narasi:**
> Dari jadwal truk, perkiraan setiap tahap, jadwal produksi, sampai usulan untuk setiap kejadian: Pak Suroto yang memutuskan, LactIQ yang menghitung, dan semuanya berjalan di server pabrik sendiri.

---

## Persiapan sebelum rekam

- [ ] Pastikan aplikasi jalan di http://localhost:5175. Cek Beranda: "0 dari 32 tiba" dan jadwal minggu 2 "V1 berlaku".
- [ ] Mulai dari keadaan bersih dengan memulihkan snapshot (dari folder `lactiq/`, butuh kurang dari 1 detik):
  ```bash
  docker exec -i lactiq-test-db pg_restore -U lactiq --clean --if-exists -d lactiq_halaman < dataset/demo/halaman_awal.dump
  ```
  Setelah itu buka **tab baru**. Jam demo disimpan per tab, jadi tab baru kembali ke 10.30.
- [ ] Siapkan Chrome:
  - hanya **satu tab**;
  - jendela 1440×900 atau 1920×1080, zoom 100%;
  - bookmark bar disembunyikan, notifikasi dimatikan.
- [ ] Buka file `contoh-upload/` di jendela Finder kecil supaya mudah diseret: `skenario_bay_padat.xlsx`, `1_jadwal_truk_november.xlsx`, `skenario_susu_kurang_minggu3.xlsx`.
- [ ] **Jangan tekan "15 mnt" (majukan jam) sebelum adegan 8 selesai.** Setelah sekitar pukul 11.00, truk 00321 dan 00322 dianggap "sesuai rencana" dan tombolnya hilang.
- [ ] Rekam layar 30 fps. Narasi direkam terpisah lalu disatukan saat edit.

## Urutan rekam (beda dengan urutan tayang)

1. **Take A: adegan 1–6, berurutan.** Selama take ini belum boleh ada tombol truk yang ditekan, karena upload jadwal truk ditolak kalau sudah ada truk dengan jam asli.
   - Setelah adegan 3, di luar kamera, upload `1_jadwal_truk_november.xlsx`.
2. **Persiapan di luar kamera** sebelum take B.
   - Semua langkah dilakukan di jam 10.30; jangan majukan jam.
   - Kalau dialog usulan muncul setelah tombol ditekan, klik "Tutup".
   - **FUT-RDLV-00323:** Berangkat → Tiba → Timbang masuk (isi 40000 kg) → Sampel mulai → Sampel selesai. Truk ini siap untuk adegan 8c.
   - **FUT-RDLV-00324:** Berangkat → Tiba → Timbang masuk (40000) → Sampel mulai → Sampel selesai → Lab lolos (pilih Lolos) → Masuk bay (pilih **UB-01**) → Mulai degassing. Truk ini siap untuk adegan 9.
3. **Take B: adegan 7–10.**
4. **Kalau gagal di tengah:**
   - pulihkan snapshot;
   - buka tab baru;
   - ulangi dari take yang gagal (untuk take B, ulangi juga langkah 2).

## Cadangan (versi panjang)

- **Truk tiba lebih awal:** muncul kartu "Rekomendasi: majukan susu", yaitu memesan bay yang kosong saat itu juga. Ini menyambung kalimat slide 06: "yang tiba lebih awal dimajukan".
- **Pipa bocor ke separator:** tercatat berhenti tanpa usulan, dengan pesan "di luar jadwal produksi".
- **FL-03 jalan lagi** (tekan "15 mnt" dulu): usulan baru muncul kalau jam jalan lagi beda ≥ 15 menit dari perkiraan.
- **Pengaturan › Aturan & batas:** "Batas truk dimajukan" ditentukan oleh PPIC.
- **Pengaturan › Mesin & pipa:** kanvas mesin dan pipa (menyambung slide 08 Skalabilitas).

## Risiko saat rekam

| Gejala | Penyebab | Cara atasi |
|---|---|---|
| Dialog usulan muncul hampir di setiap tombol truk | LactIQ mengecek dampak susu di setiap kejadian | Tampilkan 1–2 secara detail, sisanya klik "Tutup" (usulan tetap tersimpan) |
| Upload jadwal truk ditolak: "Trip yang sudah punya jam asli tidak boleh ditimpa" | Sudah ada tombol truk yang ditekan | Pulihkan snapshot |
| Jam demo kembali ke 10.30 | Membuka tab baru | Rekam dalam satu tab |
| "Susun ulang" butuh ±45 detik | Waktu hitung CP-SAT | Potong atau percepat saat edit |
| Angka di layar berbeda dari naskah | Data berubah dari take sebelumnya | Pulihkan snapshot sebelum setiap take |
