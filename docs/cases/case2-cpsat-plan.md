# Rencana CP-SAT penjadwalan (Case 2)

Dokumen rencana sebelum kode dibuat. Isinya: apa yang dibutuhkan CP-SAT untuk 3 kasus, urutan kerja, dan apa yang harus divalidasi dulu. Visual pendukung: [case2-cpsat-rekap.figcraft](case2-cpsat-rekap.figcraft) (halaman A–H).

## 0. Istilah

| Istilah | Arti |
|---|---|
| **Potongan** | bagian target 1 SKU yang muat di 1 isi tangki simpan (≤ 30.000 L). Satuan terkecil yang dijadwalkan. |
| **Kampanye** | 1 produk cair (mis. ESL Cokelat) jalan terus di 1 jalur. CIP sterilizer, aseptic tank, filler di akhir kampanye. |
| **Jalur** | sterilizer → aseptic tank → 2 filler: J1 ST-01·FL-01/02 · J2 ST-02·FL-03/04 · J3 ST-03·FL-05/06 · J4 ST-04·FL-07/08 · J5 ST-05·FL-09/10 |
| **Order** | yang dilihat PPIC: potongan berurutan dari SKU sama di filler sama, digabung. |
| **Tahap 1 / tahap 2** | tahap 1 = pack sebanyak mungkin. Tahap 2 = pack dikunci, lalu CIP sedikit + selesai secepatnya (+ perubahan sekecil mungkin saat susun ulang). Hasil = **satu** jadwal. |
| **Jadwal awal (greedy)** | jadwal "asal sah" yang disusun cepat dengan aturan; jadi titik mulai CP-SAT. Tanpa ini CP-SAT tidak menemukan apa-apa (terbukti di simulasi). |
| **Usulan** | hasil susun ulang. Jadwal yang berlaku tidak berubah sampai PPIC menyetujui. |
| **Freeze** | potongan yang sedang jalan atau mulai < 2 jam lagi tidak digeser. |

## 1. Keputusan

**Sudah diputuskan owner**

1. 3/7 **bukan batas**. Blok 1 masih ada waktu → order blok 2 langsung dimajukan.
2. **Tidak ada SKU prioritas.** Urutan diputuskan CP-SAT.
3. **Satu jadwal** (tidak ada 2 opsi).
4. Sabtu (H-1 blok 1): generate 7 hari, kunci Min–Rab. Selasa (H-1 blok 2): **wajib** generate ulang dengan keadaan nyata, kunci Rab–Min.
5. Kejadian truk (telat, lab gagal, tidak datang, lebih awal) → alert + rekomendasi perubahan jadwal **di halaman truk**.
6. Jadwal truk = input tetap; produksi yang menyesuaikan.

7. **Premix mengikuti riwayat** (bukan pembatas) — owner 28 Nov (jawaban 7b.2).
8. **Satu kampanye boleh beberapa batch sampai 12 jam** selama aturan dataset tidak dilanggar — owner 28 Nov (jawaban 7b.1). Syarat tambahan dari `CIP_EMPTY`: aseptic tank tidak boleh kosong di tengah kampanye, jadi jalur tidak boleh menganggur > 60 mnt di dalam kampanye (lebih lama = kampanye baru + CIP).
9. **Mesin/pipa berhenti (downtime)** ditangani: input aset + jam mulai + perkiraan selesai (median riwayat per penyebab) → usulan mundur / pindah mesin (bagian 5a).

**Dipakai di kode, menunggu konfirmasi owner**

- 3/7 sebagai **lantai lunak** (tiap SKU diusahakan 3/7 di blok 1 dulu, baru sisa waktu diisi order yang dimajukan).
- Hasil mundur dari minggu lalu: (a) semua wajib blok 1.

## 2. Input dan output (sama untuk 3 kasus)

```mermaid
flowchart LR
  T["Truk<br/>jam susu siap (ML)"] --> D["Degassing"] --> R["Tangki mentah<br/>(aturan hari H)"]
  D -. "bay 3–4" .-> TH
  R --> TH["Thermizer<br/>58.000 L/jam"] --> S["Tangki simpan<br/>15 tangki"] --> ST["Sterilizer<br/>kampanye"] --> AT["Aseptic tank"] --> F["Filler"]
```

| Input | Isi | Sudah ada di kode? |
|---|---|---|
| Target minggu | pack per SKU (44 SKU) + hasil mundur minggu lalu | ✅ `weekly_target`, `services/weekly.py` |
| **Jam susu siap per truk** | jam selesai degassing dari ML. Rencana: `planned_ready()`. Hari H: perkiraan hibrida setelah tombol. Volume: rencana, lalu volume resmi timbang keluar | ✅ `services/trucks.py`, `services/receiving.py` |
| Truk hilang / tambahan | lab gagal, tidak datang = 0 L; truk tambahan dari keputusan susu kurang | ✅ `apply_event()`, `add_trucks()` |
| Stok awal | isi tangki mentah & simpan saat jadwal disusun | ⚠️ ada di seed lama (`opening_stock`), belum di model baru |
| Master mesin | laju, kapasitas, batas diam, lama CIP, jalur pipa, SKU per filler | ⚠️ ada di DB lama (`asset`, `asset_connection`, `line_sku`), belum di model baru |
| Aturan CIP & ganti produk | `cip_rules.csv`, `changeover_rules.csv` mitra | ⚠️ belum dimuat |
| Jadwal yang berlaku | untuk susun ulang (titik mulai + freeze) | ❌ belum ada |

| Output | Isi |
|---|---|
| Jadwal per mesin | potongan → order: filler, jam mulai/selesai, pack |
| Kampanye | jalur, produk cair, jam, CIP di akhir |
| Tangki simpan | potongan diisi ke tangki mana, jam isi & kuras |
| Neraca susu | isi tangki mentah per jam (tidak boleh di bawah 0) |
| Ringkasan | pack terjadwal, % target, jumlah & jam CIP, SKU belum selesai, status solver (OPTIMAL / FEASIBLE) |

## 3. Case 1 — import target mingguan → generate jadwal 2 blok

**Kapan:** setelah target minggu diunggah dan cek susu seminggu selesai, sebelum kunci Sabtu. Boleh di-generate berkali-kali sampai dikunci.

```mermaid
flowchart TD
  U["Upload target SKU minggu"] --> C{"Cek susu seminggu<br/>(milk_check)"}
  C -- kurang --> K["Menu susu kurang<br/>(Case 2)"]
  C -- cukup --> P["Pemecahan<br/>SKU → jalur → potongan → kampanye"]
  P --> G["Jadwal awal (greedy)"] --> T1["Tahap 1: pack terbanyak"] --> T2["Tahap 2: kunci pack,<br/>CIP sedikit + selesai secepatnya"]
  T2 --> O["Jadwal 7 hari"]
  O --> B1["Min–Rab = blok 1<br/>dikunci Sabtu"]
  O --> B2["Rab–Min = rencana<br/>generate ulang Selasa"]
```

**Pemecahan per SKU** (detail: halaman B di FigCraft):

1. SKU ke jalur yang boleh. Kalau boleh di 2 jalur, dibagi sebanding kecepatan filler (ESL → J1/J2 rata, 320 ml hanya J1; UHT 1 L → J3; kemasan kecil → J4 38% / J5 62%; Skim/WC → J4). CP-SAT boleh memindah potongan antar jalur yang diizinkan.
2. Dipotong ≤ 30.000 L (1 isi tangki simpan).
3. Potongan dikelompokkan per (jalur, produk cair) = calon kampanye. Urutan SKU di dalam kampanye: kemasan besar → kecil, lokal → ekspor.
4. (Kalau lantai lunak disetujui) potongan diberi tanda wajib (3/7) atau boleh dimajukan (4/7).

**Contoh minggu 1** (simulasi prototipe, belum final): 44 SKU, 10.481.868 pack, stok awal 204.900 L, truk dari ML. Jadwal 7 hari 9.924.569 pack (94,7%), blok 1 4.132.974 pack, 44 kampanye.

**Yang harus dibuat**

| Bagian | Isi |
|---|---|
| `app/solver/split.py` | pemecahan SKU → jalur → potongan → kampanye |
| `app/solver/greedy.py` | jadwal awal yang sah |
| `app/solver/model.py` | model CP-SAT (bagian 6) |
| `app/solver/generate.py` | `generate_week_schedule(week)`: cek → split → greedy → tahap 1 → tahap 2 |
| Tabel | `schedule_run`, `schedule_item` (potongan/order), `schedule_campaign`, `schedule_tank_use` (Alembic) |
| Endpoint | `POST /api/schedule/generate {week}` · `GET /api/schedule/{week}` · `POST /api/schedule/{week}/lock {block}` |
| Frontend | tombol Generate di plan mingguan, peta aliran & kanvas jadwal membaca hasil, chip "dimajukan" |

## 4. Case 2 — susu kurang (selisih timbang, lab gagal, truk tidak datang)

**Pemicu:** tombol di halaman truk: timbang keluar dengan volume di bawah rencana, lab tidak lolos, atau tidak datang. Neraca susu dihitung ulang (`milk_check`). Kalau minggu itu kurang, muncul alert dan **menu susu kurang** (halaman Kecukupan susu yang sudah ada).

```mermaid
flowchart TD
  E["Tombol truk:<br/>selisih timbang · lab gagal · tidak datang"] --> N{"Neraca susu<br/>minggu ini"}
  N -- "masih tertutup stok" --> I["Info saja<br/>→ tetap cek dampak per jam (Case 3)"]
  N -- kurang --> M["Menu susu kurang:<br/>PPIC pilih 1"]
  M --> A["Tambah truk"] & B["Mundur ke minggu depan"] & C["Kurangi target"]
  A & B & C --> R["Susun ulang CP-SAT"] --> U["Usulan + ringkasan"] --> S{"PPIC"}
  S -- setujui --> J["Jadwal berlaku diganti"]
  S -- tolak --> L["Jadwal lama tetap"]
```

| Keputusan | Yang berubah di input CP-SAT | Yang disusun ulang |
|---|---|---|
| Truk hilang (lab gagal / tidak datang) | susu truk itu dihapus | sisa minggu berjalan |
| Selisih timbang | volume truk diganti volume resmi | sisa minggu berjalan |
| **Tambah truk** | susu baru masuk di jam siap truk tambahan (dari ETA yang dipilih + ML) | sisa minggu berjalan |
| **Mundur ke minggu depan** | target minggu ini dipotong rata; pack pindah ke target minggu depan (`carried_packs`) | sisa minggu ini; jadwal minggu depan dibuat saat generate minggu depan |
| **Kurangi target** | target minggu ini dipotong rata | sisa minggu berjalan |

Contoh: 1 truk lab gagal = −27.405 L ≈ 28.800 pack susu tawar 950 ml.

**Yang harus dibuat:** setelah `decide()` menyimpan keputusan, panggil `reschedule(reason)`. Hasilnya disimpan sebagai **usulan** (`schedule_proposal`), ditampilkan di halaman tempat kejadian dilaporkan, lalu disetujui atau ditolak.

## 5. Case 3 — susu siap lebih lambat atau lebih awal dari rencana

**Pemicu:** setiap tombol truk (Berangkat, Tiba, Sampel, Lab lolos, Masuk bay, Degassing). ML memperbarui jam susu siap. Contoh: potongan B-12 butuh susu jam 08:00, perkiraan baru susu siap jam 09:00.

```mermaid
flowchart TD
  K["Tombol truk → ML: jam susu siap baru"] --> D{"Cek dampak per potongan<br/>(susu FIFO, stok dihitung dulu)"}
  D -- "stok masih menutup" --> A["Aman: info saja"]
  D -- "susu lebih lambat dari jam pakai" --> R["Susun ulang: potongan terdampak mundur"]
  D -- "susu lebih awal & ada potongan menunggu susu" --> M["Susun ulang: potongan dimajukan"]
  R & M --> U["Usulan di halaman truk → PPIC setujui"]
```

Aturan susun ulang:

- **Freeze 2 jam:** yang sedang jalan / mulai < 2 jam tidak digeser.
- **Jadwal lama jadi titik mulai** (petunjuk lengkap) → CP-SAT cepat (target < 30 detik).
- **Perubahan sekecil mungkin:** di tahap 2 ada penalti untuk potongan yang pindah jam atau pindah mesin. Hanya potongan yang benar-benar terdampak yang bergeser.
- **Maju juga boleh:** kalau susu datang lebih awal, tujuan "selesai secepatnya" menarik potongan yang menunggu susu ke depan. Order blok 2 yang sudah ada di rencana boleh masuk blok 1.
- **Satu kejadian = satu usulan.** Usulan berikutnya dihitung ulang setelah usulan sebelumnya diputuskan.

**Yang harus dibuat:** `check_milk_impact(trip)` (cepat, tanpa solver) → kalau terdampak → `reschedule(reason)` → usulan.

## 5a. Downtime — mesin/pipa berhenti

**Pemicu:** PPIC menandai aset berhenti di peta aliran (filler, sterilizer, aseptic tank, thermizer, tangki simpan, atau pipa). Perkiraan selesai diisi otomatis dari **median riwayat per penyebab** (file 01 & 02, `Downtime - Equipment Fault`; mis. filler macet sensor 60 mnt, sterilizer 54 mnt) dan bisa dikoreksi.

| Aset | Yang dilakukan engine |
|---|---|
| Filler | potongan yang sedang jalan **dijeda** (mundur); yang belum mulai **pindah ke filler pasangan** atau mundur |
| Sterilizer / aseptic tank / pipa di antaranya | jalur berhenti + CIP sebelum jalan lagi; yang sedang jalan dijeda; yang belum mulai mundur atau **pindah jalur** yang boleh untuk SKU-nya (mis. ESL J1 → J2) |
| Thermizer | kapasitas thermizer berkurang sesuai mesin yang berhenti |
| Tangki simpan | satu tangki keluar dari pemakaian; produk yang sudah di dalamnya tetap |

Hasilnya usulan biasa (setujui/tolak). Saat mesin jalan lagi, jam aslinya dicatat; beda ≥ 15 mnt dari perkiraan → usulan baru. Hasil uji: [case2-cpsat-evaluasi.md](case2-cpsat-evaluasi.md).

## 6. Model CP-SAT (ringkas)

**Pilihan (variabel):** potongan masuk horizon atau tidak; filler mana; jam mulai; jam thermizer mengisi tangki simpan; potongan masuk kampanye ke berapa; urutan kampanye di tiap jalur.

**Aturan:**

| Aturan | Nilai | Sumber |
|---|---|---|
| Susu: stok + truk (jam siap) − yang ditarik thermizer ≥ 0 | — | ML receiving, stok awal |
| Thermizer | ≤ 58.000 L/jam | master mesin |
| Premix & mixing (produk berperisa) | PREMIX-01 12.000 L/jam (1 tangki 10.000 L), MIX-01/02 20.000 L/jam, cream CRT 2 × 6.000 L/jam; produk berperisa lewat sini sebelum kembali ke tangki simpan | master + `RECIPE_ROUTE` (tafsiran volume: bagian 7b.2) |
| Tangki simpan | 15 tangki, 1 potongan per tangki, diam ≤ 14–18 j, CIP 80 mnt setelah kosong | master + `cip_rules` |
| Utilisasi | jam tersedia mesin × % utilisasi (cadangan kerusakan, default 100%) | brief, slide *Batasan* |
| Kampanye | 1 produk cair, maks **12 jam** (owner 28 Nov), jalur tidak menganggur > 60 mnt di dalamnya (aseptic tank tidak kosong), CIP 100/110 mnt di akhir | master + `cip_rules` + keputusan owner |
| Pasangan filler | hanya produk cair sama (lewat kampanye) | `line_dedication` |
| Filler | SKU yang boleh, kecepatan pack/jam, ganti ukuran 60 / market 15 mnt, langkah awal 11 mnt | master |
| Urutan rasa | Full Cream → Cokelat/Stroberi tidak memicu CIP rasa (cukup ganti varian 45 mnt); Cokelat/Stroberi → Full Cream dan Cokelat ↔ Stroberi wajib CIP. Tetap kena CIP akhir run kalau kampanye berakhir | `cip_rules` (sudah jelas di dataset) |

**Tujuan:**

| Mode | Tahap 1 | Tahap 2 |
|---|---|---|
| Generate (Case 1) | pack terbanyak | kunci pack → min CIP + SKU tersebar + jam selesai |
| Susun ulang (Case 2, 3) | pack terbanyak di sisa horizon | kunci pack → min perubahan dari jadwal lama + CIP + jam selesai |

**Supaya cepat:** greedy + petunjuk penuh; dipecah per kelompok jalur kalau model terlalu besar (simulasi: 7 hari / ±300 potongan tidak bisa diperbaiki CP-SAT dalam 2 menit); potongan diperbesar mengikuti tangki.

## 7. Aturan dari dataset dan yang masih harus divalidasi

### 7a. Sudah jelas dari dataset (tidak perlu ditanyakan)

Sumber: folder `dataset/Dataset/` (CSV master lengkap tanpa sensor + PDF brief *PLAYIT PROTOTYPING BOOTCAMP*, 15 slide), `constraint_catalog.csv` (salinan lama), dan log riwayat `01`/`02` (dicek 28 Nov). File 01–06 di `dataset/Dataset/` isinya sama dengan `dataset/`.

| Aturan | Isi | Bukti di riwayat |
|---|---|---|
| CIP karena rasa | wajib hanya untuk Cokelat/Stroberi → Full Cream dan Cokelat ↔ Stroberi. **Full Cream → rasa tidak memicu CIP rasa** | — |
| CIP akhir run (`CIP_END_PRODUCTION`) | aset diblokir sampai CIP selesai di akhir "production run/campaign" | **±96% pergantian order di filler diikuti CIP**, termasuk Full Cream → Cokelat (731 dari 764). Artinya di riwayat setiap order = 1 run |
| CIP tangki kosong (`CIP_EMPTY`) | tangki mentah, simpan, cream, premix, mixing, **aseptic tank** wajib CIP sebelum diisi lagi, walau produknya sama | aseptic tank CIP 3.680× = jumlah batch → aseptic tank selalu dikosongkan per batch |
| Satu CIP menutup beberapa pemicu (`CIP_DEDUP`) | durasi tidak dijumlah | — |
| Ganti produk filler | rasa beda 45 mnt (menang atas ukuran/market) · rasa sama ukuran beda 60 · hanya market beda 15. CIP dihitung terpisah | Variant 45 selalu tepat 45 mnt; Paper 15; **Size Change tidak pernah muncul** (rasa selalu berganti) |
| Lama CIP | filler 60 · ST-01/02 & AT ESL 100 · ST-03/04/05 & AT UHT 110 · tangki simpan 80 mnt | sama persis di log |
| Langkah awal filler | 11 mnt tiap filler mulai jalan | 7.053 "Machine Stop" = 7.053 kali Running |
| Umur susu | refill tidak me-reset umur susu lama | sesuai aturan owner |
| Resep & rute berperisa | produk berperisa wajib lewat premix → mixing, Skim lewat separator (`RECIPE_ROUTE`, slide *Milk Processing Configuration*). Rute di master: tangki simpan → PREMIX-01 (10.000 L, **12.000 L/jam**) → MIX-01/02 (30.000 L, 20.000 L/jam) + cream dari CRT (keluar 6.000 L/jam per tangki) → kembali ke tangki simpan (33.000 L/jam) | di log, semua tangki simpan diisi dari "Prepared Product Release" ±32.000 L/jam; kerja premix/mixing tidak dicatat |
| Keluar aseptic tank | total aliran ke 2 filler ≤ keluar AT: AT-01/02 22.000 · AT-03 26.000 · AT-04 18.000 · AT-05 12.000 L/jam (master baru `dataset/Dataset/`) | cocok dengan kecepatan filler pasangannya |
| Kerusakan mesin | **tidak dimodelkan per kejadian**; diperhitungkan lewat **% utilisasi** di jendela waktu produksi (slide *Batasan*) | — |
| Lain-lain dari brief | densitas 1 kg/L · Full Cream 100% susu, perisa 90% · kemasan & gudang bukan pembatas · waktu maintenance sudah termasuk trial & kalibrasi · neraca harian 06:00–06:00 | — |

### 7b. Masih harus divalidasi

| # | Hal | Kenapa penting | Cara |
|---|---|---|---|
| 1 | **Apa itu satu "production run/campaign"?** Boleh beberapa batch (beberapa isi tangki simpan) dan beberapa SKU jalan terus tanpa CIP, selama aseptic tank tidak kosong? | dataset tidak memberi batas; riwayat selalu 1 batch per run (sterilizer maks **2,28 jam**, median 1,84, 3.680 kali). Penghematan CIP −50% di halaman H bergantung pada ini | **diputuskan owner 28 Nov**: boleh sampai 12 jam selama aturan tidak dilanggar (+ jalur tidak menganggur > 60 mnt) |
| 2 | **Volume apa yang lewat premix?** Seluruh produk berperisa, atau hanya bagian bahan (gula/kakao) yang dicampur di mixing? | rute & kapasitas jelas di master, tapi komposisinya tidak. Minggu 1 butuh **4.143.117 L produk berperisa**. Kalau seluruhnya lewat premix 12.000 L/jam → 345 jam (> 168 jam seminggu, mustahil). Kalau mixing diisi premix 12.000 + cream 12.000 L/jam → maks ±4,03 jt L/minggu (±97% terpakai). Di kedua tafsiran, **premix/mixing jadi pembatas utama produk berperisa**, lebih sempit dari thermizer | **diputuskan owner 28 Nov**: ikut riwayat (premix bukan pembatas); parameter `blend_lph` tetap ada untuk uji kepekaan |
| 3 | Label ganti produk tidak seragam | slide *Operational Constraint* menulis "size sama, flavour berbeda: Paper Change", padahal `changeover_rules.csv` menulis rasa berubah = Variant 45 mnt dan Paper = beda market. Di log: Skim → WC tercatat Paper, WC → WC beda market tercatat Variant | ikut `changeover_rules.csv` (paling rinci); catat sebagai anomali |
| 4 | Parameter yang ditulis "X" / "perlu finalisasi" | isi & tarik tangki bersamaan (`SIMULTANEOUS`), jumlah transfer paralel lewat pipa induk (`HEADER_RESOURCE`), **minimum level aseptic tank** (slide, tidak ada di master), **% utilisasi** untuk kerusakan, **jadwal maintenance** (slide *Planned Maintenance*; tidak ada file jadwalnya) | asumsi tertulis yang bisa diubah di Pengaturan: boleh isi & tarik bersamaan; pipa induk tidak dibatasi; minimum level 0; utilisasi 100% (bisa diturunkan); maintenance diinput PPIC sebagai blokir aset |
| 5 | **Jadwal riwayat lolos aturan model?** | kalau melanggar → aturan kita salah; kalau sangat longgar → ada aturan nyata yang belum dimodelkan | masukkan jadwal asli 25–31 Okt ke model sebagai jadwal tetap |
| 6 | **Backtest adil** | angka "lebih baik dari riwayat" baru sah kalau input sama | jalankan metode dengan input minggu 25–31 Okt, bandingkan dengan hasil asli |
| 7 | Seberapa dekat dengan yang terbaik | status FEASIBLE belum membuktikan apa-apa | hitung batas atas (mis. pack maksimal kalau semua susu terpakai) |
| 8 | Penyederhanaan model | thermizer 2 mesin, bay 3–4 langsung thermizer, stok tangki simpan per produk, ukuran tangki beda, SFP-13..15 bukan Skim, keadaan di batas blok | ditambahkan bertahap, dicek dampaknya |

## 8. Urutan kerja

| Langkah | Isi | Selesai kalau |
|---|---|---|
| 1 | Kirim pertanyaan 7b.1–7b.2 ke mentor ([pertanyaan-mentor.md](pertanyaan-mentor.md)) | jawaban masuk ke parameter |
| 2 | Muat master mesin, aturan CIP, stok awal ke model DB baru (Alembic) | data bisa dibaca solver |
| 3 | `split` + `greedy` + validasi 7.5 (jadwal riwayat vs aturan) | greedy sah; jadwal riwayat diperiksa |
| 4 | Model CP-SAT tahap 1–2, dipecah per kelompok jalur | blok 1 minggu 1 < 60 detik, lebih baik dari greedy |
| 5 | Case 1 end-to-end (endpoint + tabel + frontend) | PPIC bisa generate & kunci blok |
| 6 | Backtest 25–31 Okt + batas atas (7.6, 7.7) | angka pembanding riwayat siap dipakai |
| 7 | Case 3: `check_milk_impact` + susun ulang + usulan | tombol truk memunculkan usulan maju/mundur < 30 detik |
| 8 | Case 2: sambungkan `decide()` → susun ulang → usulan | 3 pilihan susu kurang mengubah jadwal |
| 9 | Ringkasan LLM untuk tiap usulan (angka dari solver, fallback template) | usulan selalu punya kalimat ringkas |

## 9. Catatan

- Prototipe simulasi (bukan kode produk) ada di scratchpad sesi; angka di dokumen ini dari situ dan dari data asli (`dataset/`, DB lokal).
- Kode solver lama sudah dihapus; rencana ini mulai dari nol di `app/solver/`.
