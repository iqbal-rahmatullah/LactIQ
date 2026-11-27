# Eksplorasi model AI per case

Dibuat 26 Nov 2026 dari paket data final (`bootcamp2/greenfields_data/final/`). Definisi mengikuti `docs/kamus-dataset.md`.

**Cara uji.** Model belajar dari riwayat Mei–September, lalu diuji ke Oktober (1.547 truk, 1.116 order), yaitu bulan yang tidak pernah dilihatnya. Setiap model dibandingkan dengan **pembanding sederhana** (median riwayat, aturan, atau asumsi tim). Model hanya layak dipakai kalau mengalahkan pembandingnya.

**Istilah.**

| Istilah | Arti |
|---|---|
| Meleset rata-rata | rata-rata selisih mutlak tebakan vs nyata (MAE) |
| Rentang 80% | rentang yang semestinya memuat 8 dari 10 kejadian; "cakupan" = berapa yang benar-benar masuk |
| AUC | kemampuan membedakan "kena" vs "tidak": 0,5 = tebak acak, 1 = sempurna |
| GBM | *gradient boosting*: ratusan pohon keputusan kecil; tiap pohon memperbaiki kesalahan pohon sebelumnya |

**Putusan:** **Pakai** · **Opsional** · **Jangan** · **Siap metode** (metodenya jalan, tetapi butuh data mitra).

---

## Ringkasan

| # | Case | Yang diperkirakan / diputuskan | Algoritma | Hasil (uji Oktober) | Putusan |
|---|---|---|---|---|---|
| E1 | Penerimaan | jam tiba truk | median riwayat per farm | meleset 62,5 → **31,4 mnt**; batas teoretis 30,8; GBM 33,0 | **Pakai median** |
| E2 | Penerimaan | jam susu siap | simulasi antrean + GBM + conformal | meleset 27,2 → **14,3 mnt (−47%)**; meleset > 30 mnt 27% → 11% | **Pakai (AI)** |
| E3 | Penerimaan | volume masuk tangki | median faktor (+2,9%) | 729 → **168 L/truk**; GBM 176 | **Pakai median** |
| E4 | Penerimaan | susu November cukup? | Monte Carlo | aman sampai gagal lab 1%; **gagal lab 3% → peluang cukup minggu 2 tinggal 63%** | **Pakai** |
| E5 | Penerimaan | antre bay & what-if | simulasi kejadian diskrit | meniru Oktober persis (20,4 vs 20,4 mnt); **antre hilang kalau kedatangan merata** | **Pakai** |
| E6 | Penerimaan | truk aneh | aturan z-robust vs Isolation Forest | anomali sisipan: aturan menangkap 97%, Isolation Forest 69% | Opsional (aturan) |
| E7 | Produksi | plan muat? alokasi SKU → filler | MILP (optimasi bilangan bulat) | pola riwayat **129% kapasitas**; kampanye ≥ 4 jam **95%** | **Pakai (AI)** |
| E8 | Produksi | urutan FC → rasa | aturan CIP + pasangan kampanye | hemat 31 CIP/minggu bila kampanye 4 jam; **0** bila kampanye sampai batas AT 8 jam (E16) | Opsional |
| E12 | Produksi | peluang plan selesai seminggu | Monte Carlo atas hasil E7 | pola riwayat **0%**; kampanye 4 jam **89–100%** | **Pakai** |
| E9 | Produksi | jam filler mulai jalan | GBM bertahap (pakai sinyal hulu) | meleset 16 mnt (rencana) → **7 mnt (87 mnt sebelumnya)** → 5 mnt (40 mnt sebelumnya) | **Pakai (hari H)** |
| E10 | Produksi | order selesai lewat tenggat | aturan slack vs GBM | H-1: aturan 86% = GBM 86%; saat filler mulai: GBM **91%** | Opsional |
| E11 | Produksi | kerusakan mesin | survival analysis (Weibull) | laju ≈ acak (shape 1,13); prediksi AUC 0,46–0,64 | **Jangan** prediksi; pakai laju |
| E13 | Produksi | ke mana waktu filler hilang | process mining | jalan 33%; tunggu hulu **36% (63 jam/filler/minggu)** | **Pakai** (diagnosis) |
| E16 | Produksi | jadwal jam per jam (kampanye, order, CIP) | CP-SAT + greedy (titik awal) + Monte Carlo | plan minggu 1: pola riwayat **78%** → kampanye sampai batas AT **98%**; CIP ST & AT 139 → **55**/minggu; greedy = CP-SAT (selisih ke optimum ≤ 0,8–4,4%) | **Pakai (inti)** |
| E17 | Produksi | susun ulang saat sterilizer rusak | greedy susun ulang + CP-SAT (freeze, batas tangki, perubahan minimum) | rusak ≤ 12 jam: **tunggu**, 0 perubahan; rusak 48 jam: **pindah ke P2**, susu terbuang 117 ribu → **0 L** | **Pakai** |
| E14 | Kerak | kapan CIP sterilizer | fisika Kern–Seaton + ML sisa umur | *sintetis*: CIP per 100 jam 32 → **9** dengan keamanan setara | **Siap metode** |
| E15 | Neraca | di mana selisih susu | rekonsiliasi data (WLS) + uji gross error | selisih **100% di truk → SFP** (4,25 juta L/minggu); hilir rapat | **Pakai** |
| — | Semua | penjelasan & what-if | LLM Ollama + tool-calling | tidak diuji (angka selalu dari model di atas) | Penjelas |

**Nilai tertinggi untuk produk:** E16 + E17 (jadwal jam per jam yang mematuhi aturan data, ditarik susu, dan bisa disusun ulang saat ada kejadian), E7 + E12 (jawab "plan November +25% bisa muat atau tidak, dan syaratnya"), E2 (satu-satunya prediksi yang jelas menang dari median), E5 dan E4 (simulasi yang tervalidasi untuk what-if dan risiko), E9 (pantauan hari H), E15 (lokalisasi selisih neraca).

---

## Case 1 · Penerimaan

### E1 · Jam tiba truk

**Keputusan yang dibantu:** kapan menyiapkan timbangan, lab, dan bay; kapan truk dianggap telat.

**Algoritma:** median riwayat per farm, ditambah rentang dari kuantil 10%–90% riwayat. Pembanding: GBM dan ETA surat jalan apa adanya.

**Cara kerja:**

- Input: x1 = farm, x2 = jam berangkat rencana, x3 = ETA surat jalan (berangkat + waktu tempuh tetap 90/150/190 mnt).
- Output: perkiraan tiba = ETA surat jalan + median telat farm itu (±62 mnt), rentang ±50 mnt.
- Setelah truk berangkat: perkiraan = jam berangkat aktual + median waktu tempuh farm, rentang menyempit jadi ±22 mnt.

**Hasil:**

| Metode | Meleset rata-rata |
|---|---|
| ETA surat jalan apa adanya | 62,5 mnt |
| `eta_historical` (kolom mitra) | 47,2 mnt |
| **Median riwayat per farm** | **31,4 mnt** |
| GBM | 33,0 mnt |
| Batas teoretis (telat acak murni) | 30,8 mnt |
| Setelah berangkat: median / GBM / batas teoretis | 13,4 / 14,0 / 13,3 mnt |

**Kenapa median sudah optimal:** telat berangkat tersebar rata −15…+100 mnt dan simpangan tempuh −8…+45 mnt, keduanya acak murni. Simulasi 2 juta truk dengan sebaran itu memberi batas bawah 30,8 mnt. Median per farm (31,4) sudah 98% mendekati batas itu, jadi tidak ada model yang bisa lebih baik tanpa informasi baru (misalnya GPS).

**Dampak:** separuh galat ETA hilang (62,5 → 31,4) tanpa ML. Rentang ±50 → ±22 mnt setelah truk berangkat yang memicu keputusan "alert atau susun ulang".

### E2 · Jam susu siap (lolos lab + selesai dibongkar ke tangki susu mentah)

**Keputusan yang dibantu:** kapan susu boleh dipakai jadwal (thermizer, separator, SFP).

**Algoritma (tiga yang diuji):**

1. **GBM dengan status antrean.** Belajar dari riwayat hubungan antara kondisi saat truk tiba dan lama sampai siap.
2. **Simulasi antrean (tanpa ML).** Memutar ke depan antrean yang sedang terjadi memakai aturan pabrik.
3. **Hibrida:** GBM yang juga diberi hasil simulasi. Rentangnya dari GBM kuantil 10%/90% yang dikalibrasi *conformal* (dikoreksi memakai bulan September supaya cakupannya benar 80%).

**Cara kerja simulasi antrean (saat truk tiba):**

- x1 = jam tiba truk ini;
- x2 = truk yang masih di lab dan kapan sampelnya selesai;
- x3 = truk yang sudah lolos lab tetapi menunggu bay;
- x4 = truk yang sedang di bay dan kapan degassing-nya mulai;
- aturan: 4 bay; bay bebas 10 mnt setelah degassing selesai; antre urut jam rilis lab;
- durasi yang belum terjadi diisi median riwayat: tiba → rilis lab 57 mnt, masuk bay → siap 42 mnt.

Hasilnya jam masuk bay truk ini, ditambah 42 mnt, menjadi **jam susu siap**.

**Cara kerja hibrida:** input x1 farm, x2 jam tiba, x3 jumlah truk tiba 2 jam terakhir, x4–x6 jumlah truk di lab / menunggu bay / di bay, x7 hasil simulasi. Output: titik perkiraan + rentang 80%.

**Hasil:**

| Metode | Meleset rata-rata | Meleset > 30 mnt |
|---|---|---|
| Asumsi tetap 97 mnt | 29,9 mnt | — |
| Median riwayat per farm | 27,2 mnt | 27% |
| GBM dasar (farm, jam tiba, truk 2 jam) | 15,9 mnt | 14% |
| GBM + status antrean | 14,7 mnt | 12% |
| Simulasi antrean (tanpa ML) | 14,4 mnt | 12% |
| **Hibrida** | **14,3 mnt** | **11%** |

Rentang 80% hibrida: cakupan **82%**, lebar rata-rata **48 mnt** (median riwayat 91 mnt).

**Temuan:** simulasi yang hanya memakai aturan pabrik dan median sudah setepat ML. Artinya penyebabnya mekanis (antre bay), bukan pola tersembunyi. Untuk produk, simulasi lebih mudah dijelaskan ke PPIC ("ada 3 truk di depan, bay penuh sampai 10.40"). ML hibrida menambah sedikit ketepatan dan memberi rentang yang terkalibrasi.

**Dampak:** truk yang perkiraannya meleset > 30 mnt turun dari 27% ke 11%. Rentang yang lebih sempit (91 → 48 mnt) memberi waktu aman di tangki susu mentah (batas 10–12 jam) ±40 mnt lebih banyak per truk.

### E3 · Volume masuk tangki

**Algoritma:** median faktor nyata/rencana (×1,029). Pembanding: volume rencana apa adanya dan GBM.

**Cara kerja:** x1 = volume rencana → output = x1 × 1,029, rentang ×1,018…×1,039.

**Hasil:** meleset per truk 729 L (rencana apa adanya) → **168 L** (median faktor); GBM 176 L. Faktornya stabil tiap bulan (1,028–1,030) dan tidak berhubungan dengan besar muatan (korelasi −0,03), jadi tidak ada pola yang bisa dipelajari ML.

**Dampak:** selisih total per minggu 225.600 L → 4.600 L. Cek "susu cukup?" tidak lagi terlalu pesimis.

### E4 · Cek susu cukup untuk November (Monte Carlo)

**Keputusan yang dibantu:** perlu minta truk tambahan atau mengurangi plan, sebelum minggu berjalan.

**Algoritma:** simulasi Monte Carlo, yaitu mengundi ketidakpastian ribuan kali lalu menghitung peluangnya.

**Cara kerja:**

- Input:
  - x1 = 448 truk *Future Supply* (volume rencana, ETA);
  - x2 = sebaran riwayat telat tiba, lama sampai siap, dan faktor volume;
  - x3 = stok awal 204.900 L setara susu segar;
  - x4 = kebutuhan susu segar plan `06` (rasa × 0,9): minggu 1 6,150 juta L, minggu 2 6,145 juta L;
  - x5 = skenario peluang truk gagal lab (riwayat tidak punya kegagalan, jadi ini asumsi).
- Diulang 4.000 kali: tiap truk diundi telat, faktor volume, dan lolos/gagal lab. Susunya dihitung masuk minggu menurut jam siapnya (06.00–06.00).
- Output: peluang susu cukup per minggu dan sebaran selisihnya.

**Hasil:**

| Peluang gagal lab per truk | Peluang cukup minggu 1 | Minggu 2 | Selisih median minggu 1 / 2 |
|---|---|---|---|
| 0% | 100% | 100% | +260 rb / +221 rb L |
| 1% | 100% | 99,5% | +203 rb / +163 rb L |
| 2% | 98% | 90% | +145 rb / +104 rb L |
| 3% (±1 truk/hari) | 87% | **63%** | +87 rb / +26 rb L |
| 5% | 37% | 14% | −45 rb / −93 rb L |

Minggu 1 sudah termasuk stok awal. Selain itu, pada rata-rata 3–4 dari 14 hari pasokan harian di bawah kebutuhan rata-rata, walaupun tidak ada yang gagal lab. Jadi jadwal produksi perlu mengikuti jam datang susu, bukan dibagi rata per hari.

**Dampak:** November dirancang pas-pasan (kamus §2.6). Kalau angka gagal lab nyata mitra ≥ 3%, peringatan "kurang susu" sebaiknya keluar sejak H-3, bukan saat kejadian. Angka gagal lab ini perlu ditanyakan ke mentor.

### E5 · Antre bay & what-if (simulasi kejadian diskrit)

**Algoritma:** *discrete-event simulation*, yaitu memutar ulang setiap truk satu per satu dengan aturan pabrik.

**Cara kerja:** x1 = jam rilis lab tiap truk, x2 = lama truk di bay, x3 = jumlah bay, aturan bay bebas +10 mnt dan antre urut rilis lab. Output: jam masuk bay dan lama antre tiap truk.

**Validasi:** dengan data Oktober asli, simulasi menghasilkan antre rata-rata 20,4 mnt, P90 67 mnt, dan 27% truk antre > 30 mnt. Semuanya **sama persis** dengan data nyata. Simulasi ini menangkap aturan antre pabrik dengan benar.

**Hasil what-if:**

| Skenario | Antre rata-rata | P90 | Antre > 30 mnt |
|---|---|---|---|
| Oktober nyata | 20,4 mnt | 67 | 27% |
| Tambah 1 bay (5 bay) | 9,5 mnt | 36 | 13% |
| 1 bay rusak (3 bay) | 45,0 mnt | 126 | 47% |
| November (32 truk/hari) | 0 | 0 | 0% |
| Oktober, kedatangan diratakan per hari | **0** | 0 | 0% |

**Temuan:** antre bay **sepenuhnya disebabkan truk datang bergerombol** (puncak 16 truk per 2 jam), bukan kapasitas bay. Volume harian yang sama tanpa antre kalau kedatangan merata. November tidak akan antre karena hanya 32 truk/hari.

**Dampak:** what-if investasi (bay ke-5 memotong antre setengahnya) dan kejadian (bay rusak menggandakan antre) bisa dijawab dengan angka. Mengubah jadwal truk farm di luar kendali LactIQ (mentor: jadwal truk adalah input tetap), tetapi temuan ini bisa jadi bahan negosiasi mitra dengan logistik.

### E6 · Truk aneh (deteksi anomali)

**Algoritma:** aturan z-robust per kolom vs Isolation Forest. Isolation Forest memotong data secara acak berkali-kali; titik yang paling cepat terpisah dari yang lain dianggap aneh.

**Cara kerja:** x1 selisih volume vs rencana (%), x2 tara vs median tanker yang sama, x3 lama lab, x4 lama degassing, x5 sisa waktu tempuh. Output: tanda "periksa".

**Hasil:**

- Data nyata tidak punya anomali: tara selalu sama per tanker dan semua truk lolos.
- Uji dengan 2% anomali sisipan (volume +4…8%, tara +300…700 kg, lab +60…120 mnt):
  - aturan (|z| > 4 di salah satu kolom) menangkap **97%**, tetapi presisinya 56% karena ekor lama lab yang wajar ikut tertandai;
  - Isolation Forest menangkap 69% dengan presisi 69%.

**Putusan:** cukup aturan yang ambangnya diatur di Pengaturan. ML tidak memberi nilai tambah di data ini.

---

## Case 2 · Jadwal produksi

### E7 · Plan November muat atau tidak? (MILP)

**Keputusan yang dibantu:** cek kapasitas sebelum menjadwal, membagi 44 SKU ke 10 filler, dan menentukan panjang kampanye.

**Algoritma:** *mixed-integer linear programming* (MILP), yaitu optimasi dengan batasan linear dan sebagian variabel bilangan bulat. Untuk eksplorasi dipakai solver HiGHS (sudah ada di scipy). Rumusan yang sama bisa ditulis di CP-SAT untuk produk.

**Cara kerja:**

- Variabel:
  - x = pack SKU *s* di filler *l*;
  - h = jam kampanye cairan *q* di jalur *p* (ST → AT → filler);
  - n = jumlah kampanye (bilangan bulat);
  - z = utilisasi jalur terberat.
- Batasan:
  - permintaan tiap SKU terpenuhi, hanya di filler yang kompatibel;
  - dua filler satu jalur jalan bersamaan dengan cairan yang sama (FL-07/08 bergantian);
  - liter ≤ kapasitas ST/AT × jam;
  - tiap kampanye ≤ **L** jam;
  - jam jalan + **S** × jumlah kampanye ≤ z × 164,6 jam (168 jam − 2% kerusakan dari E11).
- Tujuan: z sekecil mungkin.
- Input: plan `06`, kecepatan filler, tabel kompatibilitas, kecepatan ST/AT, **S** = overhead per kampanye, **L** = batas jam jalan per kampanye.
- Output: alokasi SKU → filler, jam dan jumlah kampanye per jalur, utilisasi tiap jalur.

**Validasi:** dengan permintaan rata-rata riwayat dan pola riwayat (kampanye ±2,2 jam, overhead 3,76 jam), model menghitung utilisasi 106%. Riwayat aslinya memang penuh (4 slot per hari), jadi model sedikit konservatif (±5%).

**Hasil minggu 1** (minggu 2 hampir sama). Isi tabel = utilisasi jalur terberat; > 100% berarti tidak muat.

| Overhead per kampanye **S** ↓ · batas kampanye **L** → | 2,2 jam (riwayat) | 3 jam | 4 jam | 6 jam | 8 jam | 12 jam |
|---|---|---|---|---|---|---|
| 3,76 jam (median riwayat) | **129%** | 109% | **95%** | 81% | 74% | 67% |
| 3,13 jam (5% terbaik riwayat) | 116% | 99% | **87%** | 75% | 70% | 64% |
| 2,25 jam (batas fisik: CIP ST 110 + isi awal AT + 11) | 96% | 84% | 75% | 67% | 63% | 59% |
| Jumlah kampanye per minggu | 176 | 131 | 99 | 67 | 54 | 38 |

(riwayat: 141 kampanye per minggu)

**Temuan:** dengan pola riwayat, plan November butuh **129%** kapasitas, sejalan dengan kamus (+25%). Ada dua jalan supaya muat:

- memperpanjang kampanye ke **≥ 4 jam** jalan; atau
- memangkas overhead ke batas fisik ±2,25 jam.

Batas jam jalan sterilizer sebelum CIP belum diketahui dan perlu dikonfirmasi mentor (slide RK 8 no. 1). Tabel ini memberi angka yang dibutuhkan untuk pertanyaan itu.

**Dampak:** cek kapasitas H-3 dengan jawaban "muat / tidak, jalur mana yang penuh, syaratnya apa", sebelum CP-SAT menyusun jam per jam.

### E8 · Urutan FC → rasa

**Algoritma:** optimasi berbasis aturan. `cip_rules` hanya mewajibkan CIP untuk rasa → FC dan cokelat ↔ stroberi, jadi **FC → rasa boleh tanpa CIP**. Kampanye FC dipasangkan dengan kampanye rasa di jalur yang sama.

**Cara kerja:** input = jumlah kampanye per cairan per jalur (hasil E7). CIP yang dihemat = min(kampanye FC, kampanye rasa) per jalur. Jam yang dihemat = CIP yang dihemat × (S − 0,75 jam ganti rasa).

**Hasil minggu 1:**

| Skenario | CIP dihemat per minggu | Jam jalur dihemat |
|---|---|---|
| Pola riwayat (L 2,2 jam) | 54 | ±163 jam |
| L 4 jam, S 3,13 jam | 31 | ±74 jam |
| L 6 jam, S 3,13 jam | 20 | ±48 jam |

**Dampak:** tambahan kapasitas tanpa investasi. Syaratnya, mentor mengonfirmasi bahwa FC → rasa memang boleh dalam satu run tanpa CIP.

**Pembaruan (E16):** penghematan ini hanya ada kalau kampanye dipaksa pendek. Dengan kampanye sampai batas AT 8 jam, hampir semua kampanye sudah penuh 7,4–7,6 jam, sehingga gabungan FC + rasa melewati batas dan penghematannya 0.

### E12 · Peluang plan selesai dalam seminggu (Monte Carlo)

**Algoritma:** Monte Carlo di atas hasil E7. Hasil E7 hanya rencana "di atas kertas"; di sini variasinya ikut diundi.

**Cara kerja:** per jalur, total waktu dihitung dari tiga bagian lalu diulang 4.000 kali:

- jam jalan hasil E7;
- overhead tiap kampanye, diundi dari sebaran riwayat lalu digeser ke skenario S;
- kerusakan: jumlahnya diundi (Poisson dengan laju dari E11), durasinya diundi dari riwayat.

Output: peluang total ≤ 168 jam per jalur dan untuk semua jalur.

**Hasil minggu 1:**

| Skenario | Utilisasi (E7) | Peluang semua jalur selesai |
|---|---|---|
| Pola riwayat (L 2,2 · S 3,76) | 129% | **0%** |
| L 3 · S 3,76 | 109% | 0% |
| L 4 · S 3,76 | 95% | **89%** |
| L 3 · S 3,13 | 99% | **12%** |
| L 2,2 · S 2,25 | 96% | 43% |
| L 4 · S 3,13 | 87% | **100%** |
| L 6 · S 3,13 | 75% | 100% |

**Temuan:** utilisasi 95–99% terlihat "muat" di atas kertas, tetapi peluang selesainya hanya 12–89%. Ini alasan LactIQ perlu simulasi, bukan hanya optimasi: untuk aman, utilisasi perlu ≤ ±90%.

**Dampak:** usulan jadwal bisa ditampilkan sebagai "Opsi A: peluang selesai 89% vs Opsi B: 100%", bukan klaim "paling optimal".

### E9 · Jam filler mulai jalan (perkiraan bertahap)

**Keputusan yang dibantu:** janji jam selesai ke gudang, deteksi dini order telat, kapan petugas filler siap.

**Algoritma:** GBM yang dilatih ulang di setiap tahap. Tiap kali ada kejadian hulu baru, model memakai informasi itu.

**Cara kerja:**

- Input dasar (H-1): x1 filler, x2 jam slot, x3 rasa & rasa sebelumnya (perlu CIP?), x4 ukuran order, x5 jeda rencana.
- Ditambah sinyal hulu yang sudah terjadi: x6 jam SFP mulai/selesai diisi, x7 jam sterilizer mulai, x8 jam AT terisi.
- Output: jam filler mulai jalan.

**Hasil:**

| Saat perkiraan dibuat | Waktu sebelum filler jalan (median) | Meleset (GBM) | Pembanding (kejadian + median jarak) |
|---|---|---|---|
| Rencana (H-1) | — | 15,7 mnt | 16,2 (median per filler) |
| SFP mulai diisi | 122 mnt | **7,9 mnt** | 11,6 |
| SFP selesai diisi | 87 mnt | **7,2 mnt** | 9,9 |
| Sterilizer mulai | 40 mnt | 4,6 mnt | 4,7 |
| AT terisi | 26 mnt | 4,5 mnt | 4,1 |

**Temuan:** dari rencana saja, model hampir tidak lebih baik dari median (selisih 87 mnt dari rencana hampir tetap; kamus §2.5B). Begitu SFP mulai diisi, galat turun separuh dengan waktu 2 jam sebelum filler jalan. GBM unggul di tahap awal; di tahap akhir aturan "kejadian + median" sudah cukup.

**Dampak:** di hari H, jam mulai dan selesai tiap order diperbarui otomatis. Order yang akan telat terlihat ±2 jam lebih awal.

### E10 · Order selesai lewat tenggat

**Algoritma:** aturan satu ambang vs GBM klasifikasi.

**Cara kerja:**

- x1 = slack (tenggat − selesai rencana), ditambah fitur rencana lain. Setelah filler mulai jalan, ditambah x telat mulai aktual.
- Output: peluang telat.

**Hasil:**

- Basis: 70% order selesai packing setelah tenggat (median +16,5 mnt).
- Aturan "telat bila slack < 1,3 jam": akurasi 86% (AUC 0,91).
- GBM di H-1: AUC 0,93, akurasi 86%, sama dengan aturan.
- GBM saat filler mulai: AUC 0,96, **akurasi 91%**, median 2,4 jam sebelum tenggat.

**Putusan:** opsional. Order telat terjadi karena rencana `05` tidak menghitung tunggu dan setup. Obat yang benar adalah jadwal realistis (E7, E9), bukan menebak telat dari jadwal yang tidak realistis.

### E11 · Kerusakan mesin (survival analysis)

**Algoritma:**

- Distribusi Weibull untuk jarak antar kerusakan. Parameter *shape* k: k ≈ 1 berarti acak murni (laju tetap); k > 1 berarti makin lama makin rawan (aus).
- Sebaran durasi kerusakan dipilih dari lognormal / gamma / Weibull yang paling cocok.
- Klasifikasi GBM untuk uji "bisa ditebak?".

**Cara kerja:** input = log kerusakan per aset (jam jalan kumulatif saat rusak, durasi). Output: laju per aset dan sebaran durasi, sebagai input simulasi (E12) dan buffer kapasitas.

**Hasil:**

| Aset | Laju | Shape k | Durasi median / P90 |
|---|---|---|---|
| Filler (383) | ±1,5 per filler per minggu (skala 40 jam jalan) | 1,13 | 51 / 104 mnt |
| Sterilizer (207) | 1,6 per aset per minggu | 1,15 | 54 / 101 mnt |
| Thermizer (92) | 1,7 per aset per minggu | 1,13 | 52 / 101 mnt |
| SFP / AT / RMT / CRT / MIX | 0,4–0,5 per aset per minggu | 1,25–1,53 | 28–34 / 52–56 mnt |

- Prediksi "order mana yang akan kena kerusakan": AUC **0,46** (jam sejak kerusakan terakhir) dan 0,64 (GBM semua fitur), praktis tebak acak.
- **Pelajaran kebocoran data:** percobaan pertama memberi AUC 0,83 yang ternyata palsu. 65% kerusakan filler terjadi sebelum *Running* di order yang sama (saat tunggu/ganti rasa), sehingga fitur "jam sejak rusak" yang dihitung dari mulai *Running* ikut melihat jawabannya. Setelah dihitung dari awal order, AUC jatuh ke 0,46.

**Putusan:** jangan bangun prediksi kerusakan. Pakai laju dan sebaran durasi untuk simulasi dan buffer ±2% (sesuai *Batasan* PDF: kerusakan sebagai % utilisasi).

### E13 · Ke mana waktu filler hilang (process mining)

**Algoritma:** *process mining*, yaitu menyusun peta alur dari log aktivitas: porsi waktu, urutan antar aktivitas (*directly-follows graph*), dan varian urutan per order.

**Cara kerja:** input = log `01` (stage *Filling*): mesin, order, aktivitas, mulai, selesai. Output: porsi waktu, menit per order, transisi tersering, varian urutan.

**Hasil:**

| Aktivitas | Porsi waktu filler | Menit per order (rata-rata) |
|---|---|---|
| Running | **32,9%** | 131 |
| CIP filler | 15,0% | 60 |
| Tunggu CIP hulu (AT/ST) | 14,8% | 59 |
| Tunggu bahan (SFP → ST) | 13,3% | 53 |
| Ganti rasa | 10,9% | 44 |
| Tunggu transfer (AT) | 9,4% | 38 |
| Machine stop | 2,9% | 11 |
| Kerusakan | 0,8% | 3 |

- Ada 181 varian urutan. Tiga varian teratas mencakup 70%, contohnya tunggu CIP hulu → tunggu bahan → tunggu transfer → ganti rasa → tunggu transfer → stop → jalan → CIP.
- **Tunggu hulu total ±63 jam per filler per minggu (36%)**, lebih besar dari CIP + ganti rasa.
- Sterilizer: CIP 37,5%, sterilisasi 34,6%, tunggu AT kosong 26,6%.

**Dampak:** tuas terbesar adalah **sinkronisasi hulu–hilir** (mulai isi SFP dan sterilisasi lebih awal, CIP paralel), lalu kampanye yang lebih panjang (E7). Inilah yang dioptimasi CP-SAT.

---

## Case 2 · Jadwal jam per jam (CP-SAT)

### CP-SAT termasuk AI?

Ya, tetapi jenisnya berbeda dari kebanyakan model di atas.

| Jenis AI | Cara kerjanya | Menjawab | Di laporan ini |
|---|---|---|---|
| Belajar dari data (ML) | mencari pola di riwayat | apa yang akan terjadi? | E2, E9, E10, E11, E14 |
| Bernalar dari aturan (optimasi) | mencari kombinasi terbaik yang mematuhi semua aturan | apa yang sebaiknya dilakukan? | E7, **E16, E17** |
| Simulasi | menjalankan aturan pabrik ribuan kali | apa jadinya kalau…? | E4, E5, E12 |
| Bahasa (LLM) | merangkum | kenapa begitu? | penjelas |

*Constraint satisfaction* dan penjadwalan adalah bab tersendiri di buku teks AI (Russell & Norvig). CP-SAT tidak butuh data latih. Ia "belajar" selama mencari: setiap jalan buntu disimpan sebagai larangan baru (*clause learning*), sehingga cabang yang sama tidak dicoba lagi.

Produk LactIQ adalah jadwal, jadi CP-SAT yang mengambil keputusan. Model lain memperbaiki inputnya (E2 jam susu siap), mengujinya (E12, Monte Carlo di bawah), atau menjelaskannya (LLM).

### E16 · Jadwal minggu 1 November, jam per jam

**Keputusan yang dibantu:** order mana jalan di filler mana, mulai jam berapa, kapan CIP, dan berapa pack tiap SKU yang terpenuhi minggu ini.

**Algoritma:** CP-SAT (Google OR-Tools 9.15). Solver ini menggabungkan propagasi batasan, SAT solver yang belajar dari jalan buntu, dan relaksasi LP. Jadwal greedy dipakai sebagai titik awal (*warm start*). CP-SAT lalu memperbaikinya dan memberi **batas atas**, yaitu bukti seberapa jauh jadwalnya dari yang terbaik.

**Aturan dari data yang belum ada di desain `case2-model-cpsat.md`:**

| Aturan | Sumber | Dampak ke jadwal |
|---|---|---|
| CIP sterilizer & AT di **setiap akhir kampanye** (100–110 mnt) | `cip_rules` (CIP_END_PRODUCTION, CIP_EMPTY), durasi di `asset_configuration` | tiap kampanye "membayar" ±2,2 jam; kampanye pendek = banyak CIP |
| AT terisi → CIP **≤ 8 jam** | `asset_configuration` (`holding_time_limit_hours`) | kampanye paling lama ±7,5 jam jalan, bukan 12 jam |
| 26 mnt sebelum filler jalan | isi awal AT (log `02`, ±15 mnt) + langkah awal filler 11 mnt (log `01`) | |
| Susu baru bisa dipakai setelah siap di SFP | `04` Future Supply + telat tiba median (E1) + lama siap median (E2) + asumsi 120 mnt ke filler | jadwal harus mengikuti laju datangnya susu |

**Cara kerja:**

- **Input:**
  - x1 = target pack per SKU minggu 1 (`06`, 44 SKU, 6,56 juta L);
  - x2 = filler yang boleh untuk tiap SKU dan kecepatannya;
  - x3 = aturan CIP dan ganti produk (tabel di atas);
  - x4 = jam susu siap di SFP untuk 448 truk (`04` Future Supply: ETA + 62 + 111 + 94 mnt), ditambah stok awal 204.900 L.
- **Variabel**, per jalur (ST → AT → 2 filler):
  - deretan slot kampanye: aktif atau tidak, cairan apa, jam mulai, jam selesai;
  - per filler per kampanye: menit jalan tiap SKU.
- **Batasan:**
  1. satu kampanye = satu cairan di satu jalur. Dua filler sejalur jalan bersamaan; FL-07/08 bergantian karena cairannya berbeda;
  2. antar kampanye ada jeda CIP sterilizer & AT (100–110 mnt). CIP filler 60 + ganti rasa 45 berjalan di dalam jeda itu;
  3. awal kampanye sampai CIP ≤ 8 jam, dan filler baru jalan 26 mnt setelah kampanye mulai;
  4. di dalam kampanye, SKU dikelompokkan per ukuran lalu market: ganti ukuran 60 mnt, ganti market 15 mnt;
  5. SKU hanya ke filler yang boleh, produksi ≤ target, dan satu run minimal 30 mnt;
  6. susu terpakai sampai jam τ ≤ susu yang sudah siap di SFP. Pemakaian dihitung dengan batas atas min(volume kampanye, laju sterilizer × lama berjalan), dicek tiap 2 jam.
- **Tujuan bertingkat:**
  1. liter terbanyak (porsi terpenuhi per SKU sebagai pemecah seri);
  2. angka itu dikunci, lalu jumlah kampanye (= CIP) dan menit ganti produk dibuat sesedikit mungkin.
- **Output:** daftar kampanye per jalur dan order per filler (SKU, jam mulai–selesai, pack), jam CIP, serta mutu solusi (status dan batas atas).
- **Cara mencari:** greedy menyusun jadwal awal dalam < 1 detik (jalur yang paling cepat kosong mengambil cairan dengan sisa kerja terbesar; jam mulai paling awal yang aman susu dicari dengan pencarian biner). CP-SAT memakai jadwal itu sebagai titik awal, lalu mencari yang lebih baik.
- Model dipecah per kelompok mesin, dengan susu dibagi menurut porsi kebutuhan (perbaikan no. 6 di dokumen CP-SAT). Model gabungan 5 jalur juga diuji.

**Validasi ke riwayat.** Model dijalankan dengan permintaan rata-rata riwayat (5,26 juta L/minggu):

| | Kampanye/minggu | Jam jalan filler | Cakupan |
|---|---|---|---|
| Riwayat nyata | 140,8 | 555 | 100% |
| Model, pola riwayat (1 SKU per filler per kampanye, jalan ±2,2 jam, overhead 3,7 jam) | 139 | 531 | 96,1% (konservatif ±4%, sama seperti E7) |
| Model, kampanye sampai batas AT | 45 | 546 | 100%, selesai di jam ke-70–91 dari 168 |

**Hasil minggu 1** (1 Nov 06.00 – 8 Nov 06.00, plan 6,56 juta L):

| Cara menyusun | Kampanye (= CIP ST & AT) | Jam jalan filler | Cakupan plan (liter) | Catatan |
|---|---|---|---|---|
| Pola riwayat | 139 | 539 | **78,1%** | susu yang tak terolah menumpuk; RMT + SFP (810 ribu L) penuh Kamis 11.30 |
| Desain `case2-model-cpsat.md` (order ≤ 12 jam, tanpa CIP akhir kampanye) | 42 | 675 | 99,2% di atas kertas | **34 dari 42 kampanye > 8 jam** dan CIP akhir tidak dihitung. Dijalankan dengan aturan nyata: 97,3%, jam mulai meleset rata-rata 0,6 jam (maks. 5,7 jam) |
| **Greedy, aturan nyata** | **55** | **669** | **97,8%** (pack 98,6%) | < 1 detik, 0 pelanggaran |
| **CP-SAT, aturan nyata** (titik awal greedy, 3 × 90 detik) | 55 | 669 | 97,8% | sama dengan greedy; batas atas: paling banyak 0,8–4,4% lebih baik |
| CP-SAT 5 jalur sekaligus (susu tidak dibagi, 330 detik) | 55 | 667 | 97,6% | sama |
| Pembanding: tanpa batas susu | 58 | 680 | 99,9% | tidak bisa jalan: memakai susu yang belum datang |

Riwayat untuk pembanding: 141 kampanye/minggu, 555 jam jalan filler, 5,26 juta L/minggu.

**Contoh keluaran** (P1, awal minggu):

```
Min 06.22–14.22  ESL-FC   FL-01 ESL-FC-320-EXP 58.400 + 320-LOCAL 29.400 pack · FL-02 ESL-FC-1000-EXP 75.667 pack
                 CIP ST-01 & AT-01 s.d. 16.07, lalu menunggu susu siap
Min 20.28–Sen 04.28  ESL-CH   FL-01 ESL-CH-320-EXP 24.200 + 320-LOCAL 48.400 pack · FL-02 ESL-CH-1000-EXP 75.667 pack
Sen 10.31–18.31  ESL-FC   FL-01 ESL-FC-1000-EXP 51.000 + 320-LOCAL 27.800 pack · FL-02 ESL-FC-1000-EXP 75.667 pack
```

**Temuan:**

1. **Pengungkit terbesar adalah satuan jadwalnya, bukan solvernya.** Satu kampanye per jalur dibuat sepanjang batas AT (±7,5 jam jalan), dan SKU sejenis dikelompokkan di dalamnya. Hasilnya, dibanding pola riwayat:
   - cakupan November naik dari 78% ke 98%;
   - CIP sterilizer & AT turun dari 139 ke 55 per minggu (−60%, ±150 jam CIP sterilizer dibebaskan);
   - jam jalan filler naik dari 539 ke 669 jam (+24%).
2. **Minggu 1 dibatasi susu, bukan mesin.**
   - Tanpa batas susu cakupannya 99,9%, tapi jadwal itu memakai susu yang belum datang. Uji awal tanpa batas susu kekurangan ±620 ribu L di jam ke-47.
   - Jadwal harus ditarik susu: kampanye mulai saat susunya siap. Di contoh P1, ada jeda ±4 jam menunggu susu.
   - Sisa ±2% berasal dari susu truk terakhir minggu itu (terbawa ke minggu 2) dan sisa SKU yang butuh < 30 menit.
3. **Greedy yang aturannya benar setara CP-SAT di minggu normal.**
   - CP-SAT (1 thread) tidak menemukan jadwal yang lebih baik.
   - Batas atasnya membuktikan jadwal greedy paling jauh 0,8–4,4% dari optimum.
   - Nilai CP-SAT ada di bukti mutu, tujuan bertingkat, dan susun ulang saat ada kejadian (E17).
4. **Desain dokumen perlu aturan hulu.** Hasilnya tampak 99%, tetapi 34 kampanye melanggar batas AT dan jamnya meleset sampai 5,7 jam. PPIC akan menerima jam yang tidak bisa dipegang.

**Sensitivitas batas kampanye** (batas jam AT/sterilizer sebelum CIP; pertanyaan untuk mentor):

| Batas | Kampanye/minggu | Cakupan |
|---|---|---|
| 4 jam | 111 | 98,8% |
| 6 jam | 73 | 98,5% |
| 8 jam (batas AT di master) | 55 | 97,8% |

Di minggu 1 cakupannya hampir sama, karena yang membatasi adalah susu. Yang berubah adalah jumlah CIP (air, kimia, energi, waktu). Kampanye pendek malah sedikit lebih tinggi cakupannya karena porsi susunya kecil, sehingga lebih mudah mengikuti truk.

**FC → rasa tanpa CIP (memperbarui E8).** Dengan kampanye sampai batas AT, hampir semua kampanye sudah penuh 7,4–7,6 jam, sehingga gabungan FC + rasa pasti melewati batas 8 jam. Penghematannya **0 CIP**, dan CP-SAT juga tidak memakainya. Penghematan E8 hanya berlaku kalau kampanye dipaksa pendek oleh aturan lain.

**Uji tahan gangguan** (Monte Carlo 1.500 kali, cakupan dalam pack; kerusakan dari E11, overhead dari riwayat):

| Jadwal | Nominal | + kerusakan acak | + variasi overhead | + tunggu hulu seburuk riwayat |
|---|---|---|---|---|
| Kampanye sampai batas AT | 98,6% | 98,5% | 98,5% | 97,9% (10% terburuk: 97,6%) |
| Pola riwayat | 80,9% | 80,9% | 80,9% | 79,0% |

Karena dibatasi susu, jadwal kampanye panjang punya cadangan waktu ±40%. Gangguan memakan cadangan itu, bukan output.

**Putusan:** **Pakai, ini inti produk.** Urutannya: greedy (instan) → CP-SAT (perbaiki + bukti batas atas) → Monte Carlo (uji gangguan) → PPIC menyetujui.

**Dampak:** plan November +25% bisa ±98% terpenuhi tanpa investasi, dengan CIP sterilizer & AT −60%. Ini jawaban langsung untuk pertanyaan "plan bisa jalan atau tidak, dan syaratnya apa".

### E17 · Susun ulang saat sterilizer rusak

**Keputusan yang dibantu:** ST-01 berhenti (contoh di `case2-model-cpsat.md` §5). Pilihannya: tunggu P1 pulih, atau pindahkan order ke jalur penolong P2?

**Algoritma:** greedy susun ulang mulai jam kejadian, lalu CP-SAT dengan tiga aturan tambahan:

- *freeze* 2 jam: kampanye yang sudah atau akan mulai dalam 2 jam tidak digeser;
- batas tangki susu;
- tujuan tahap 2 "perubahan sekecil mungkin", yaitu selisih pack per SKU per jalur dari rencana lama.

**Cara kerja:**

- **Input:**
  - jadwal minggu 1 kelompok ESL (E16);
  - kejadian: ST-01 berhenti Senin 08.00 selama 4, 12, atau 48 jam, ditambah CIP 100 mnt;
  - batas tangki susu ESL ±394 ribu L, yaitu porsi kelompok ini dari RMT 210 ribu + SFP 600 ribu L.
- Kampanye P1 yang sedang jalan dipotong di jam kejadian. Sisanya kembali ke target.
- **Dua usulan dibandingkan:**
  - **Tunggu:** P1 mundur, P2 tetap;
  - **Pindah:** greedy mulai dari jam kejadian (jalur yang kosong mengambil order), lalu CP-SAT.
- **Output:** cakupan, stok susu tertinggi, susu yang harus dibuang atau dialihkan, pack yang pindah ke P2, kampanye P2 yang berubah.

**Hasil** (kelompok ESL; rencana awal 99,3%, stok susu tertinggi 100 ribu L):

| ST-01 berhenti | Usulan | Cakupan | Stok susu tertinggi | Susu dibuang/dialihkan | Perubahan di P2 |
|---|---|---|---|---|---|
| 4 jam | **Tunggu** | 99,3% | 103 ribu L | 0 | **0** |
| 4 jam | Pindah | 99,3% | 100 ribu L | 0 | 9 kampanye (507 ribu pack) |
| 12 jam | **Tunggu** | 99,3% | 180 ribu L | 0 | **0** |
| 12 jam | Pindah | 99,3% | 100 ribu L | 0 | 9 kampanye |
| 48 jam | Tunggu | 99,3% | **498 ribu L** (> 394) | **117 ribu L** | 0 |
| 48 jam | **Pindah** | 99,3% | 151 ribu L | **0** | 11 kampanye (611 ribu pack) |

**Temuan:**

1. Dengan kampanye panjang, P1 punya cadangan waktu. Rusak 4–48 jam tidak menurunkan pack minggu itu.
2. Yang menentukan pilihan adalah **susu**, karena susu terus datang selama P1 berhenti:
   - rusak ≤ 12 jam: stok masih muat, jadi **Tunggu** paling baik (P2 tidak diubah);
   - rusak 48 jam: tanpa pindah, stok melewati kapasitas dan 117 ribu L susu harus dibuang atau dialihkan. **Pindah** ke P2 membuatnya 0.
3. Desain dokumen baru menjaga stok susu ≥ 0. Tanpa batas atas (kapasitas tangki dan umur susu), model akan selalu memilih "tunggu".
4. CP-SAT (1 thread) memastikan kelayakan dan menghitung susu terbuang, tetapi belum bisa memperkecil jumlah perubahan dalam 30 detik. Usulan "Pindah" berasal dari greedy susun ulang.

**Putusan:** **Pakai.** Tampilkan dua usulan (Tunggu vs Pindah) lengkap dengan pack, stok susu, susu terbuang, dan jumlah perubahan, lalu PPIC memilih.

**Dampak:** keputusan saat ada kejadian jadi berbasis angka. Gangguan pendek: tunggu, tanpa perubahan. Gangguan panjang: pindah, dan ±117 ribu L susu terselamatkan.

### Yang perlu diubah di desain CP-SAT (`case2-model-cpsat.md`)

| # | Ubah | Alasan (E16/E17) |
|---|---|---|
| 1 | Satuan jadwal = **kampanye per jalur** (ST → AT → 2 filler), SKU sejenis dikelompokkan di dalamnya | cakupan November 78% → 98%, CIP −60% |
| 2 | **CIP sterilizer & AT di setiap akhir kampanye** (100–110 mnt) + 26 mnt sebelum filler jalan | `CIP_END_PRODUCTION`; tanpa ini jam meleset sampai 5,7 jam |
| 3 | Batas kampanye = **batas simpan AT 8 jam**, bukan order 12 jam | 34 kampanye dokumen melanggar |
| 4 | Batas susu **dua arah**: tidak kurang (sudah ada) dan **tidak melebihi kapasitas tangki/umur susu** (belum ada) | tanpa batas atas, usulan "pindah" tidak pernah muncul (E17) |
| 5 | Pemakaian susu dihitung dengan **laju sterilizer**, bukan sekaligus di awal order | konsumsi sekaligus menunda kampanye tanpa alasan |
| 6 | Greedy tidak boleh membuat run < batas minimal CP-SAT, dan **hint harus lengkap** | tanpa itu CP-SAT mengabaikan jadwal greedy (terjadi di eksplorasi ini) |
| 7 | Tujuan tahap 1 = liter (atau pack), tahap 2 = CIP + ganti produk; untuk susun ulang, tahap 2 = perubahan minimum | sesuai rencana perbaikan no. 1 di dokumen |
| 8 | Uji CP-SAT multi-thread di server | di Mac ini OR-Tools 9.15 macet dengan > 1 worker, di dalam maupun di luar sandbox |

**Pertanyaan untuk mentor (urut dampak):**

1. Apakah batas simpan AT 8 jam dihitung dari AT terisi sampai CIP? Jawaban ini menentukan panjang kampanye maksimum.
2. Apakah setiap akhir kampanye wajib CIP sterilizer & AT, termasuk bila cairan berikutnya sama?
3. Berapa kapasitas efektif tangki susu (RMT + SFP) dan umur maksimum susu sebelum wajib dipakai?
4. Berapa menit dari susu siap sampai bisa disterilkan? Eksplorasi ini memakai 94 menit (asumsi dokumen 120 menit sampai filler).

---

## Case 2 · Deteksi kerak (FoulCast)

### E14 · Kapan CIP sterilizer (data sintetis)

> Dataset final **tidak punya data sensor**. Eksperimen ini memakai data buatan dari model fisika, jadi yang diuji adalah **metodenya**, bukan angka pabrik.

**Algoritma:**

- Model kerak Kern–Seaton: hambatan kerak Rf(t) = Rf∞ · (1 − e^(−t/τ)), sehingga efisiensi perpindahan panas = 1 / (1 + Rf(t)). CIP wajib saat efisiensi ≤ 80%.
- Empat kebijakan dibandingkan:
  1. **tetap**: batas jam diatur aman untuk produk terburuk;
  2. **ambang reaktif**: berhenti saat efisiensi terukur ≤ 81,5%;
  3. **prediksi fisika**: tiap 15 mnt kurva Kern–Seaton dicocokkan ke data sensor, lalu CIP dijadwalkan saat sisa waktu ≤ 30 mnt;
  4. **ML sisa umur**: GBM dari 90 menit pertama menebak berapa jam run bisa jalan.

**Cara kerja:**

- Input: x1 = produk (cokelat lebih cepat berkerak), x2 = efisiensi terukur tiap 5 mnt (berderau ±0,8%), x3 = jam sejak run mulai.
- Output: jam CIP yang disarankan dan peringatan sebelum batas.
- Data uji: 1.500 run sintetis; batas 80% tercapai antara 3,9 jam (P10) dan 8,8 jam (median).

**Hasil:**

| Kebijakan | Jam per run | CIP per 100 jam | Run yang lewat batas | Peringatan sebelum batas |
|---|---|---|---|---|
| Tetap (3,1 jam) | 3,1 | 32 | 4,2% | — |
| Ambang reaktif | 9,9 | 10 | 3,8% | tidak ada |
| **Prediksi fisika** | 11,1 | **9** | 5,0% | ±25 mnt |
| ML sisa umur (diputuskan di jam ke-1,5) | 10,8 | 9 | **28%** | — |

Di jam ke-1,5, ML lebih tepat menebak sisa umur (meleset 2,1 jam) daripada fisika (5,8 jam), tetapi tidak aman kalau dipakai sendirian.

**Putusan:** siap metode. Susunannya: ML untuk **merencanakan** slot CIP sejak awal run, fisika/ambang untuk **pengaman** saat run berjalan. Klaim "CIP turun ±70%" baru boleh dipakai setelah diuji ke sensor mitra (suhu, flow, kaustik). Dampaknya langsung ke E7, karena run yang lebih panjang berarti plan muat.

---

## Area 4 · Neraca

### E15 · Di mana selisih susu? (rekonsiliasi data)

**Algoritma:** *data reconciliation* dengan kuadrat terkecil berbobot (WLS), metode standar industri proses. Angka ukur dikoreksi sesedikit mungkin, sesuai ketelitian alatnya, supaya neraca tiap simpul tutup. Lalu uji statistik:

- uji global chi-square: ada galat besar atau tidak;
- uji per simpul: di simpul mana galatnya.

**Cara kerja:**

- Input mingguan (06.00–06.00, 25 minggu):
  - x1 = susu diterima dari truk;
  - x2 = SFP diisi, setara susu segar;
  - x3 = SFP diisi dalam liter produk;
  - x4 = liter disterilkan;
  - x5 = total output filler;
  - galat ukur diasumsikan 1%.
- Simpul: truk → SFP, SFP → sterilizer, sterilizer → filler.
- Output: skor tiap simpul. Di atas 1,96 berarti selisihnya bukan galat ukur biasa.

**Hasil:**

| Simpul | Skor median | Minggu yang ditandai | Selisih rata-rata per minggu |
|---|---|---|---|
| **Truk → SFP** | **40,7** | **100%** | **4,25 juta L** |
| SFP → sterilizer | 0,0 | 0% | 0 L |
| Sterilizer → filler | 0,0 | 0% | 0 L |

Uji global median 1.659, jauh di atas batas 7,8, jadi ada galat besar setiap minggu.

**Temuan:** seluruh selisih ada di antara bay dan SFP, yaitu area RMT, thermizer, dan separator yang tidak punya log aktivitas (kamus §2.6). Hilir rapat sempurna.

**Dampak:** menjawab keluhan mitra "selisih tidak bisa dilokalisasi" (R2 0:29:37). Di data nyata dengan galat ukur sungguhan, metode yang sama menunjuk tangki atau pipa mana yang bocor. Angkanya tetap **jangan disebut loss** sebelum dikonfirmasi, karena kemungkinan besar ini artefak data sintetis.

---

## Peran LLM (Ollama)

Tidak diuji dengan data karena tugasnya bukan menebak angka. LLM menerima keluaran model di atas lewat *tool-calling* lalu merangkum alasannya. Contohnya: "Opsi B: peluang selesai 100% karena kampanye 4 jam; susu siap T-07 terlambat 40 mnt karena 13 truk tiba dalam 2 jam". Setiap angka berasal dari tool, tidak dihitung LLM.

---

## Bagaimana model-model ini tersambung

```
① Belajar dari log        ② Optimasi                  ③ Simulasi                    ④ Jelaskan
E1 ETA (median)        →  E7 cek kapasitas        →  E4 susu cukup?             →  LLM merangkum alasan
E2 susu siap (AI)      →  E16 CP-SAT jam per jam  →  E5 antre bay (what-if)         dan usulan tunggu vs pindah
E3 volume (median)     →  E17 susun ulang         →  E12 + Monte Carlo E16
E9 jam mulai (AI)                                        ↑
E11 laju kerusakan ───────────────────────────────────────┘
E13 process mining (diagnosis) · E15 rekonsiliasi neraca · E14 kerak (menunggu sensor) → batas jam jalan dinamis ke ②
```

---

## Catatan kejujuran

- **Datanya sintetis.** Banyak pola dibuat generator sehingga tidak bisa dipelajari ML (kamus §2):
  - fulfillment per order selalu 0,838–0,839;
  - kecepatan filler selalu 100%;
  - *machine stop* selalu ±11 mnt;
  - semua truk lolos lab;
  - tara selalu sama per tanker.
  Karena itu prediksi yang menang hanya yang punya mekanisme nyata, seperti antre bay (E2) dan rantai hulu → filler (E9).
- **Simulasi divalidasi dulu ke riwayat** sebelum dipakai untuk what-if:
  - E5 cocok persis;
  - E7 menilai riwayat 106% padahal aslinya 100%, jadi model sedikit konservatif;
  - E16 dengan pola riwayat memberi 139 kampanye/minggu (riwayat 140,8) dan memenuhi 96% permintaan riwayat.
- **Angka asumsi** yang perlu dikonfirmasi mentor:
  - peluang gagal lab (E4);
  - batas jam jalan sterilizer **L** (E7, E12);
  - FC → rasa tanpa CIP dalam satu run (E8);
  - parameter kerak (E14, sintetis).
- **Solver:** E7 memakai HiGHS (scipy). E16–E17 memakai CP-SAT (OR-Tools 9.15, dipasang di venv scratchpad), **1 thread** karena mode multi-thread macet di Mac ini, di dalam maupun di luar sandbox. Server produksi perlu diuji dengan 8 thread; hasil 1 thread di sini adalah batas bawah mutu.
- **Asumsi E16–E17** yang perlu dikonfirmasi:
  - batas simpan AT 8 jam dipakai sebagai batas panjang kampanye;
  - CIP sterilizer & AT di setiap akhir kampanye;
  - susu siap → bisa disterilkan 94 mnt;
  - kapasitas tangki susu RMT + SFP 810 ribu L, dibagi per kelompok mesin sesuai porsi kebutuhan;
  - jeda antar kampanye memakai durasi fisik (CIP + isi awal AT + langkah awal). Tunggu hulu riwayat (36% waktu filler) dianggap bisa dihilangkan oleh jadwal yang sinkron; Monte Carlo menguji kalau ternyata tidak.

## Cara mengulang angka

Script dan hasilnya (JSON) ada di folder scratchpad sesi ini: `/private/tmp/claude-501/-Users-iqbalrahmatullah-Desktop-hackathon-play-it/1edf0758-d8a0-4774-96bd-130584114fc4/scratchpad/eks/`

| Script | Isi |
|---|---|
| `e_receiving.py` | E1–E5 |
| `e_production.py` | E9–E11, E13 |
| `e_optim.py` | E7, E8, E12 |
| `e_misc.py` | E6, E14, E15 |
| `cps_core.py` | model CP-SAT, greedy, pemeriksa aturan, Monte Carlo (dipakai E16–E17) |
| `e_cpsat.py` | E16: tahap `A` (aturan nyata), `B` (pola riwayat, desain dokumen, tanpa batas susu), `C` (batas 4/6/8 jam), `M` (FC → rasa), `V` (validasi riwayat), `D` (Monte Carlo) |
| `e_resched.py` | E17 |

Jalankan dengan `python3 -P <script>`. E16–E17 butuh OR-Tools: `ort/bin/python -P e_cpsat.py A` (venv `ort/` di folder scratchpad yang sama). Folder scratchpad bisa terhapus; pindahkan script ke repo kalau angkanya perlu diulang tim.
