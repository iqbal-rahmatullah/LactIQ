# Arah pengembangan LactIQ: scope lengkap

Isi dokumen ini:
- analisis dataset final mitra;
- peluang AI/ML yang **sudah diuji ke data**;
- review dokumen tim (commit `93cbbcc`);
- scope produk lengkap beserta kriteria selesai.

Dibuat 26 Nov 2026. **Berisi angka turunan data mitra: simpan lokal / repo privat, jangan disebarluaskan.**

> Semua angka dihitung langsung dari `bootcamp2/greenfields_data/final/` (Mei–Okt 2026). Uji model: **latih Mei–Sep, uji Oktober**. Angka bertanda *(perkiraan)* adalah hitungan kasar dengan asumsi yang disebut.
>
> Rujukan bukti:
> - **R2 mm:ss** = sesi industri Greenfields (`bootcamp2/Ringkasan_Bootcamp2.md`);
> - **Mentoring M1–M5** = `bootcamp2/Ekstraksi_Mentoring_Finalis.md`.

---

## 0. Ringkasan

1. **Masalah nyata yang tersembunyi di data: fulfillment hanya 84%.**
   - Rata-rata order hanya menghasilkan 83,9% target.
   - 98% order punya sisa yang dibawa ke order berikutnya (`rescheduled_to_po_id`).
   - Dalam 6 bulan, 26,4 juta L target tidak terpenuhi tepat waktu. Ini persis bentuk klaim yang diminta mentor (Mentoring M4: "rencana 100.000, terpenuhi 80.000").
2. **Penyebabnya jadwal, bukan mesin rusak.** Filler hanya **32,9%** waktunya benar-benar jalan; kerusakan cuma 0,8%. Sisanya habis untuk:
   - CIP 15,0%;
   - menunggu CIP di hulu 14,8%;
   - menunggu susu 13,3%;
   - ganti rasa 10,9%;
   - menunggu transfer 9,4%.
3. **Akarnya pola kampanye.**
   - Tiap sterilizer menjalankan 4 kampanye pendek per hari (±2,75 jam).
   - Rasanya diputar FC → Cokelat → Stroberi, yaitu urutan yang paling banyak memicu CIP.
   - Mitra sendiri menyebut "urutan SKU agar CIP hilang" sebagai pendekatan yang "sangat oke" (R2 0:37:51; slide I15).
4. **Plan November 25% di atas output nyata historis.** *(Perkiraan)*
   - Dengan pola lama, plan tidak muat di 168 jam seminggu.
   - Kalau kampanye boleh jalan **≥ 6 jam**, plan muat dan jam CIP sterilizer turun ±61%.
   - Batas "jam jalan habis → CIP wajib" (R2 0:37:51) **tidak ada di dataset**, padahal ini parameter paling menentukan. Nilai batas inilah yang kelak diperpanjang oleh FoulCast.
5. **ML harus jujur ke data.** Noise data riwayat acak seragam (kemungkinan sintetis), jadi kebanyakan model ML **tidak mengalahkan** baseline sederhana. Yang terbukti menang: **jam susu siap saat truk tiba**, yang memperhitungkan antrean bay. Galatnya turun 47%.
6. **AI yang substantif adalah rantai *Belajar → Optimasi → Simulasi → Jelaskan*:**
   - parameter pabrik dipelajari dari 195 ribu baris log;
   - CP-SAT di tingkat kampanye, mencakup seluruh aliran;
   - digital twin stokastik yang **dikalibrasi sampai mereproduksi KPI historis**;
   - LLM yang memberi alasan, opsi, dan what-if lewat tool-calling.
7. **Dokumen tim kuat di receiving.** Celah terbesarnya: **sterilizer, aseptic tank, SFP, dan CIP-nya belum dimodelkan**, padahal di situ ±30% waktu filler hilang.

---

## 1. Kriteria menang dan bukti yang dipegang

| Hal | Isi | Sumber |
|---|---|---|
| Bobot final | Fungsionalitas prototipe **25%** · Problem–solution fit **20%** · Inovasi 15% · Dampak & skalabilitas 15% · Presentasi 15% · Kesiapan hilirisasi 10% | Mentoring M5 T5 |
| Juri | praktisi manufaktur setingkat head/manager | Mentoring M3, M4, M5 |
| Area masalah mitra | kedatangan truk · rencana produksi dinamis · konfigurasi mesin & pipa · traceability produk jadi; "masalahnya ada di semua area" | R2 0:08:19–0:09:16 |
| Kondisi sekarang | jadwal di Excel, manual, "tidak diketahui optimal atau tidak"; revisi tidak menentu; urutan SKU diatur manual | R2 0:34:45, 0:35:48, 0:37:51 |
| AI dinilai | "substantif, bukan pelengkap"; latih dari data historis; tampilkan alasan + opsi; closed loop; agent/what-if | Pedoman tahap 2; Mentoring M5 T1–T2 |
| Validasi | bandingkan ≥ 2 opsi: fulfillment, total produksi, % plan masuk target, utilisasi | Mentoring M3 T2 |
| Klaim manfaat | fulfillment gap, loss yang dihindari, man-hour × biaya per jam; **jangan klaim hemat listrik** | Mentoring M4 T6–T7, M5 T4 |
| Skalabilitas | solusi bisa direplikasi ke Yogurt & Cheese Plant | R2 slide I3 |

---

## 2. Isi dataset final

| File | Isi | Ukuran | Periode |
|---|---|---|---|
| `01_Filling_Machine_Transactions.xlsx` | log aktivitas 10 filler: jalan, tunggu, CIP, ganti, downtime, output pack/reject/sampel | 73.293 baris | 1 Mei – 1 Nov |
| `02_Processing_Transactions.xlsx` | log SFP, sterilizer, aseptic tank (+ kerusakan tangki/thermizer); sheet **Opening Inventory** (28 tangki, 1 Nov 06.00) | 122.248 + 28 | 30 Apr – 7 Nov |
| `03_Milk_Receiving_History.xlsx` | 9.200 truk: berangkat, tiba, timbang, sampel, lab, bay, degassing | 9.200 | Mei – Okt |
| `04_Milk_Receiving_Plan.xlsx` | rencana per truk (ETA surat jalan, ETA historis); sheet **Future Supply** 448 truk | 9.200 + 448 | Mei – Okt; 1–15 Nov |
| `05_Production_Fulfillment.xlsx` | 6.624 order: rencana, due, target, **link sisa ke order berikutnya** | 6.624 | Mei – Okt |
| `06_Future_Production_Planning.xlsx` | plan mingguan 44 SKU × 2 minggu | 88 | 1–14 Nov |
| CSV master | kapasitas, flow, holding, durasi CIP, kecepatan filler, dan changeover **sudah terisi angka** (dulu "X") | — | — |

**Perubahan master dibanding versi lama** (perlu disinkronkan ke frontend):
- `asset_configuration.csv`:
  - semua "X" terisi. Contoh: RMT 60–80 ribu L, holding 10–12 jam, CIP 75 menit; ST 16–28 ribu L/jam, CIP 100–110 menit; AT holding 8 jam;
  - `PIPE-01..10` dan kolom `node_role` dihapus.
- `changeover_rules.csv`: ganti rasa **45**, ukuran **60**, paper **15**, sama **0** menit.
- `cip_rules.csv`: kolom durasi dihapus; durasi CIP kini per aset.
- `line_dedication.csv`: `speed_packph` terisi.
- `asset_connections.csv`: memakai ID `GCON-xxx`, dengan header logis.

Frontend masih memakai angka lama:
- Pengaturan: ganti rasa 30 / ukuran 20 / paper 10 menit, holding 24 jam;
- editor mesin: parameter masih "Belum diisi".

---

## 3. Temuan data

### 3.1 Fulfillment

| Ukuran | Nilai | Cara hitung |
|---|---|---|
| Fulfillment per order | **83,9%** (median 84,4%, rentang 77–86%) | pack baik tahap filling ÷ `target_packs` |
| Order dengan sisa dibawa | **98,2%** (6.508 dari 6.624) | `rescheduled_to_po_id` = order berikutnya, SKU & filler sama (cocok 100%); 116 sisanya adalah order terakhir tiap SKU-line |
| Target tidak terpenuhi (6 bulan) | **26,4 juta L** dari 164,0 juta L | Σ target − Σ output baik |
| Order selesai packing lewat due | **70,8%** (median +17 menit, P95 +85) | akhir tahap packing vs `due_time`; 39,8% kalau dihitung dari akhir filling |
| Mulai jalan vs rencana | median **+87 menit** (P95 +152) | run pertama vs `planned_start_time` |
| Jam jalan vs rencana | 79% dari durasi rencana | rencana tidak menghitung tunggu & setup |

Rencana historis disusun seolah-olah filler langsung jalan. Kenyataannya, ±1,5 jam habis sebelum jalan dan ±4,5 jam per order hilang untuk hal non-produktif. Sisa target terus didorong ke order berikutnya.

### 3.2 Ke mana waktu filler hilang

Timeline per filler disusun tanpa tumpang tindih. Baris tahap packing dipisah supaya tidak terhitung dua kali.

| Aktivitas | % waktu (10 filler) | Jam (6 bulan) | Per order |
|---|---|---|---|
| **Jalan** | **32,9%** | 14.517 | 131 menit |
| CIP filler | 15,0% | 6.621 | 60 |
| Tunggu CIP hulu (aseptic tank) | 14,8% | 6.535 | 59 (median 50 = CIP AT 110 − CIP filler 60) |
| Tunggu susu (SFP → sterilizer) | 13,3% | 5.858 | 53 |
| Ganti rasa | 10,9% | 4.823 | 44 |
| Tunggu transfer (AT → filler) | 9,4% | 4.139 | 38 |
| Langkah awal ("Machine Stop") | 2,9% | 1.262 | 11 (tepat 1× tiap mulai jalan) |
| Kerusakan | 0,8% | 355 | 3 |
| Ganti paper | 0,1% | 46 | 0,4 |

- Per order: **jalan 2,2 jam, non-jalan 4,5 jam**. Dengan waktu kalender sebagai dasar, OEE ≈ 33% × kecepatan 100% × kualitas 99,7% ≈ **33%**.
- **FL-07 dan FL-08 hanya jalan 15,6%.**
  - Keduanya berbagi AT-04: FL-07 membuat WC/Skim, FL-08 membuat kemasan kecil FC/CH/ST.
  - Cairannya tidak pernah sama, sehingga keduanya **tidak pernah jalan bersamaan** (0 tumpang tindih; semua 736 kampanye ST-04 hanya melayani satu filler).
  - Setiap order FL-07/08 menunggu susu ±5 jam.
- Ini cocok dengan pernyataan mitra: "hilir lebih lambat sehingga menjadi bottleneck" (R2 slide I10).

### 3.3 Akar masalah: kampanye pendek + urutan rasa terburuk

| Temuan | Angka |
|---|---|
| Kampanye per sterilizer per hari | **4,0** di semua ST; rencana ±2,75 jam per kampanye |
| Kampanye yang cairannya sama dengan kampanye sebelumnya di ST yang sama | **0%** |
| Urutan rasa di filler | rotasi tetap FC → Cokelat → Stroberi → FC (tiap transisi 1.960×); 2 dari 3 transisi wajib CIP (`cip_rules.csv`) |
| CIP per kampanye | ST 110 + AT 110 + tiap SFP 80 (1–3 SFP) + tiap filler 60 menit |
| Porsi waktu sterilizer untuk CIP | **35,5–41,3%**; sterilizing hanya 17,6–42,8% |
| Umur produk di aseptic tank | median 2,65 jam, **maks 5,45 jam** (batas 8) |
| Umur produk di SFP | median 3,7 jam, **maks 6,6 jam** (batas 14–18) |

Tiga tuas yang langsung terlihat:
1. **Kampanye cairan yang sama lebih panjang.** Batas simpan masih longgar. Batas lain yang belum diketahui adalah jam jalan maksimum sebelum CIP (R2 0:37:51).
2. **Urutan rasa dengan CIP minimal.** FC dulu, lalu Cokelat *atau* Stroberi:
   - FC → rasa tidak wajib CIP;
   - rasa → FC dan Cokelat ↔ Stroberi wajib CIP;
   - mitra pernah menyebut putih → stroberi → cokelat "tidak ada CIP" (R2 0:38:10), tapi paket data final mewajibkan `CIP_CH_ST`. Ikuti data, buat bisa diatur.
3. **Ukuran kemasan dipecah di filler, bukan di processing.** "Cokelat ya cokelat" (Mentoring M3).

### 3.4 Waktu tunggu yang bisa dipotong tanpa ML

| Pola di data | Ide perbaikan | Status |
|---|---|---|
| Filler selesai CIP 60 menit, menunggu AT CIP 110 menit, **lalu** ganti rasa 45 menit | kerjakan ganti rasa/format paralel selama AT CIP (prinsip SMED) | tanyakan mentor |
| FL-07 & FL-08 berebut AT-04 | kemasan kecil diutamakan ke FL-09/10 (AT-05); FL-08 hanya saat kelebihan | aturan prioritas di solver |
| Order ±40 ribu pack (±2,2 jam jalan) | ukuran order ditentukan solver dengan batas holding & jam jalan | rencana perbaikan #3 tim |

### 3.5 November: plan di atas kemampuan historis

| | Liter/minggu | Pack/minggu |
|---|---|---|
| Rata-rata **target** historis | 6,24 juta | 9,98 juta |
| Rata-rata **output nyata** historis | **5,24 juta** | 8,37 juta |
| Plan November minggu 1 / 2 | **6,56 / 6,56 juta** | 10,48 / 10,48 juta |

*(Perkiraan)* Kebutuhan jam per jalur sterilizer → aseptic tank → filler untuk minggu 1. Overhead dihitung 4,48 jam per kampanye, sesuai rata-rata data.

| Jalur | Jam jalan dibutuhkan | Pola lama (±2,2 jam/kampanye) | Kampanye ≤ 6 jam |
|---|---|---|---|
| A: ST-01 → FL-01/02 | 89 | 42 kampanye, **277 jam** | 17 kampanye, 165 jam |
| B: ST-02 → FL-03/04 | 73 | 34, **226 jam** | 13, 132 jam |
| C: ST-03 → FL-05/06 | 77 | 36, **238 jam** | 15, 144 jam |
| D: ST-04 → FL-07 \| FL-08 | 81 | 40, **260 jam** | 15, 148 jam |
| E: ST-05 → FL-09/10 | 69 | 33, **217 jam** | 12, 123 jam |

**Sensitivitas terhadap batas jam jalan sebelum CIP wajib.** Parameter ini tidak ada di dataset (R2 0:37:51).

| Batas jam jalan | Kampanye/minggu | CIP sterilizer (jam/minggu) | Jalur terberat (jam, maks 168) | Jalur yang tidak muat |
|---|---|---|---|---|
| ±2,2 (pola lama) | 185 | 339 | 277 | semua |
| 4 | 105 | 192 | 197 | A, C, D |
| 5 | 89 | 163 | 179 | A, D |
| **6** | **72** | **132** | **165** | — |
| 8 | 57 | 104 | 147 | — |
| 10 | 48 | 88 | 138 | — |

Artinya:
- **Satu angka yang belum diketahui menentukan apakah plan November bisa terpenuhi.** Solver harus menjadikannya parameter per aset yang bisa diatur, dan presentasi harus menampilkan kurva ini.
- Setiap jam tambahan yang aman (dibuktikan FoulCast) dapat dikonversi menjadi jam CIP yang hilang. Inilah **nilai rupiah FoulCast**.

Asumsi hitungan ini:
- overhead per kampanye sama dengan historis;
- susu tersedia tepat waktu;
- jalur A paling ketat karena 320 ml hanya bisa di FL-01.

Bukti akhirnya harus datang dari CP-SAT + simulasi (Modul E–F).

### 3.6 Receiving

| Temuan | Angka | Dampak |
|---|---|---|
| Telat berangkat | seragam −15 … +100 menit; tidak tergantung jam, hari, bulan, tanker, atau farm | tidak bisa diprediksi sebelum berangkat. **Median per farm (cara tim) sudah optimal** |
| Waktu tempuh | ETA surat jalan + seragam −8 … +45 menit | setelah tombol Berangkat, galat minimum ±13 menit (tim: 14) |
| `eta_historical` | rencana berangkat + rata-rata tempuh historis (108,8 / 168,7 / 208,6 menit) | tidak memasukkan telat berangkat, jadi ±43 menit terlalu cepat |
| Tiba → susu siap | median **111**, rata-rata 123, P95 199, maks 347 menit | **bukan 97**: 97 adalah jumlah median tiap tahap, tanpa antre |
| Antre bay | 0,5 menit bila ≤ 3 truk tiba dalam 2 jam terakhir; **71 menit** bila > 12 truk | dipicu kepadatan kedatangan (korelasi 0,85), bisa diprediksi |
| Lab | 22–105 menit, 11% di atas 50 menit; tidak tergantung jumlah sampel di lab | pakai sebaran, bukan satu angka |
| Volume | `received_volume_l` = gross − tare (mitra: 1 kg = 1 L, R2 0:09:09). Aktual **+2,9%** di atas rencana liter (P5 +1,7%, P95 +4,0%) | cek susu mingguan memakai volume rencana, jadi terlalu konservatif. Minggu 1 dengan faktor median: truk saja sudah **cukup (+81 ribu L)**. Dengan faktor P5: pas-pasan (+9 ribu L) |
| Kejadian | 9.200 truk semua `completed`, tanpa lab gagal atau batal | skenario gagal dibuat sendiri (tim sudah) |
| November | 32 truk/hari (riwayat 50/hari), 27.405 L per truk | antre bay kemungkinan kecil; cek dengan simulasi |

### 3.7 Neraca: celah besar yang perlu ditanyakan

- Riwayat menerima **241,3 juta L** susu (kg = L), tetapi yang tercatat masuk SFP UHT/ESL hanya **138,6 juta L** (57%).
- Dari SFP ke sterilizer dan filler, neracanya rapat: output baik 137,6 juta L + reject 0,9 juta + sampel 0,04 juta.
- Jadi ±43% susu yang diterima **tidak tercatat** di tahap berikutnya. Kemungkinan penyebabnya: lini lain di Milk Plant, stok, atau artefak data sintetis.
- Mitra menyebut "selisih tidak bisa dilokalisasi" sebagai masalah nyata (R2 0:29:37) dan neraca harian 06.00–06.00 sebagai kebutuhan (R2 slide I14). Modul I menjawab ini, tetapi **angka 43% jangan diklaim sebagai loss sebelum dikonfirmasi**.

### 3.8 Catatan kualitas data (sebut di presentasi = terlihat teliti)

1. Satu run filler tercatat **dua baris "Running"**: tahap filling (AT → FL) dan tahap packing (FL → FL). Waktunya tumpang tindih, dan pack baiknya identik. Kalau dijumlah begitu saja, output menjadi 168% target. Pakai baris filling saja.
2. Nama separator: `SEP-01/02` di log, tetapi `1-Sep/2-Sep` di `asset_configuration`.
3. RMT, thermizer, separator, mixing, premix, dan cream tank **hanya punya baris kerusakan**. Jejak susu truk → SFP tidak bisa dihitung dari log.
4. Lead time SFP mulai diisi → filler jalan: median **122 menit** (P90 138). Cocok dengan asumsi tim "±2 jam", tapi titik mulainya SFP, bukan tangki mentah.
5. Kecepatan filler **selalu 100% nameplate**. Ini sesuai mitra: "kecepatan yang diberikan adalah kecepatan maksimum yang benar-benar bisa dijalankan" (R2 0:43:06). Reject 0,33% acak.
6. Kerusakan filler 383 kali: ±1 per 38 jam jalan per line, durasi median ±50 menit. Tidak berhubungan dengan lama sejak CIP (uji KS p = 0,51), jadi tidak ada pola aus. Mitra menyarankan breakdown diperlakukan sebagai % utilisasi (R2 0:09:09–0:12:12).
7. `fresh_milk_fraction`: rasa 0,9; FC/WC/Skim 1,0 (mitra: FC 100%, rasa 90%). Kalau WC = *whipping cream*, kebutuhan susu nyatanya jauh di atas 1 : 1. Tanyakan mentor.

---

## 4. Peluang AI/ML yang sudah diuji ke data

Latih Mei–Sep, uji Oktober.

> **Pembaruan 27 Nov.** Kebijakan pemilik: **ML dipakai di semua tahap receiving, kecuali median menang nyata**. Riset lengkap per tahap (12 skenario, 8 algoritma, walk-forward Jul–Okt, Holm) ada di [ml-vs-median-receiving.md](research/ml-vs-median-receiving.md): ML nyata lebih baik di degassing (−25%), tunggu timbang (−68%), antre titik sampel (−50%), dan antre bay (−82%); seri di telat berangkat, lama perjalanan, ambil sampel, dan uji lab (data acak). Median tidak menang di satu skenario pun. Hari H: tebakan susu siap memakai **hibrida** (simulasi antrean + koreksi XGBoost), nyata lebih baik dari median + simulasi di ketiga tombol (Berangkat −7%, Tiba −7%, Lab lolos −22%). Rencana H-1 ujung-ke-ujung: seri (tiba 31,2; susu siap 46,2 vs 46,5).

| # | Model | Keputusan yang dibantu | Hasil uji | Putusan |
|---|---|---|---|---|
| 1 | **Jam susu siap saat truk tiba**: gradient boosting, fitur farm, jam tiba, jumlah truk tiba 2 jam terakhir | jam siap di batasan susu CP-SAT, saran bay | MAE **15,9** menit vs 29,8 (konstanta 97) dan 27,2 (median), **−47%** | **Bangun** |
| 2 | **Interval tiba (P10–P90)** per farm: kuantil empiris / conformal | buffer jadwal: kunci blok pakai P80, bukan rata-rata | cakupan uji 81% untuk interval 80% (lebar ±100 menit total) | **Bangun** |
| 3 | Jam susu siap H-1, + kepadatan jadwal truk | jadwal blok | MAE 44,0 vs 46,5 | opsional |
| 4 | ETA sebelum berangkat (ML) | ETA LactIQ | uji ulang 27 Nov (8 algoritma + tuning, 96 uji, Holm): **seri** dengan median (31,22 vs 31,23) | **Dipakai** (keputusan pemilik: ML kecuali median menang nyata). Klaim "lebih baik" tidak dipakai untuk ETA |
| 5 | Risiko order telat (klasifikasi) | badge risiko di order | akurasi 84,7% vs tebak mayoritas 70,3% | opsional; jadwal yang realistis lebih penting |
| 6 | Telat mulai / fulfillment per order (regresi) | — | tidak lebih baik dari median per line (R² 0,12 / 0,04) | **Jangan**. Jadikan parameter terkalibrasi (Modul B) |
| 7 | Prediksi jam kerusakan | — | tidak ada pola (KS p = 0,51) | **Jangan**. Pakai laju + sebaran durasi untuk simulasi |
| 8 | Kecepatan aktual / reject | — | tidak ada variasi | **Jangan** |
| 9 | Ramalan suplai susu | — | datar: rata-rata bulanan beda < 0,7% | **Jangan**. Pakai seasonal-naive + faktor aktual/rencana |
| 10 | **FoulCast** (kerak sterilizer) | batas jam jalan per sterilizer berbasis kondisi | data sensor **tidak ada** di dataset final | Tahap 1: fisika + dataset publik; ML setelah data sensor ada |

Kalimat untuk juri: "Kami menguji 9 model ke 6 bulan data. Hanya model yang mengalahkan baseline yang kami pakai." Ini menjawab dua kritik sekaligus: AI yang "basic" dan AI yang sekadar tempelan.

---

## 5. Arsitektur AI: Belajar → Optimasi → Simulasi → Jelaskan

```mermaid
flowchart LR
    L["① Belajar dari log<br/>parameter & sebaran nyata"] --> O["② Optimasi CP-SAT<br/>kampanye end-to-end"]
    O --> S["③ Digital twin stokastik<br/>peluang tepat waktu, Opsi A vs B"]
    S --> E["④ Jelaskan<br/>alasan, opsi, what-if"]
    E --> P{"PPIC setujui"}
    P --> A["Aktual: tombol, log mesin, sensor"]
    A --> L
    F["FoulCast<br/>batas jam jalan per ST"] --> O
    A --> F
```

| Lapisan | Peran | Kenapa ini "AI substantif" |
|---|---|---|
| ① Belajar | sebaran overhead per jalur, telat truk, lab, antre bay, laju & durasi kerusakan; diperbarui dari aktual (closed loop) | model dilatih dari data historis, bukan rata-rata bergerak; deteksi drift |
| ② Optimasi | CP-SAT kampanye: CIP, holding, jam jalan, urutan rasa, AT bersama, susu (P80) | keputusan preskriptif yang tidak bisa dibuat manual di Excel (R2 0:34:45) |
| ③ Simulasi | Monte Carlo/DES memakai sebaran dari ①; **dikalibrasi sampai jadwal historis menghasilkan KPI historis** | memberi bukti (peluang tepat waktu), bukan klaim "paling optimal" (Mentoring M3) |
| ④ Jelaskan | LLM (Ollama) merangkum, memberi alasan + opsi, menjawab what-if lewat tool-calling | angka selalu dari ②/③; LLM tidak menghitung |

---

## 6. Review dokumen tim (commit `93cbbcc`)

### 6.1 Yang sudah benar (terverifikasi ke data)

| Klaim tim | Cek |
|---|---|
| Truk tiba +62/+63/+61 menit dari ETA surat jalan; tempuh 109/169/208 | ✅ persis |
| ETA LactIQ H-1 meleset ±30 menit tanpa condong; setelah Berangkat ±14 menit | ✅ uji ulang 31,4 menit; sudah mendekati batas teori |
| Tanda Terlambat 30 menit ("truk normal paling telat 27 menit") | ✅ batas noise tempuh +45 − median 19 ≈ 26 |
| "Machine Stop" = langkah awal 11 menit, 1× tiap mulai jalan | ✅ 7.053 kejadian = 7.053 run |
| Jam kerusakan tidak bisa diprediksi → jadikan master durasi | ✅ uji KS p = 0,51 |
| Sterilizer CIP ±4×/hari × 110 menit ≈ 37,5% waktu | ✅ 35,5–41,3% |
| Lab gagal / truk batal 0 kali | ✅ semua `completed` |
| Cek susu mingguan (FC 100%, rasa 90%) | ✅ sesuai mitra (R2 0:09:09) dan `fresh_milk_fraction` |
| Dua filler satu AT tidak boleh beda cairan bersamaan | ✅ FL-07/08: 0 tumpang tindih |

### 6.2 Yang perlu diperbaiki

| # | Dokumen | Masalah | Bukti | Perbaikan |
|---|---|---|---|---|
| 1 | model-cpsat §8, jadwal-produksi §3 | **ST/AT/SFP dan CIP-nya belum dimodelkan**, padahal ±30% waktu filler hilang di sana | §3.2–3.3 | prioritas pertama (Modul E); tanpa ini, hasil "93,9% terjadwal" tidak terjadi di lantai produksi |
| 2 | model-cpsat §2, jadwal-produksi §3 | changeover "yang terbesar yang berlaku" | **sumber bertentangan**: R2 0:20:02 "ambil yang terbesar" (diucapkan saat angka masih X) vs `changeover_rules.csv` (VARIANT FIRST menimpa SIZE) **dan 3.188 kejadian historis ganti rasa + ukuran = 45 menit** | ikuti data final (45), buat bisa diatur, konfirmasi ke mentor |
| 3 | jadwal-produksi §5 | "utilisasi filler ±39% → tidak perlu cadangan untuk kerusakan" | 39% hanya jam jalan; okupansi minggu 1 setelah CIP/ganti/tunggu ≈ 73–98% bahkan dengan kampanye ≤ 6 jam, > 100% dengan pola lama *(perkiraan §3.5)* | putuskan cadangan dari okupansi; uji dengan simulasi |
| 4 | model-cpsat §7 #2 | "CIP 1× per mesin per blok" | AT holding 8 jam, `CIP_END_PRODUCTION`, `CIP_EMPTY`, dan **jam jalan maksimum** (R2 0:37:51) | target: kampanye sepanjang batas holding & jam jalan |
| 5 | receiving §③ | "tiba → siap 97 menit (tanpa antre)" | median nyata 111, P95 199; antre bay sampai 180 menit saat padat | model #1 + P80 (§4) |
| 6 | receiving §② | susu truk dihitung dari volume rencana | aktual historis +2,9% (P5 +1,7%) | tampilkan dua angka: rencana dan perkiraan aktual. Kekurangan minggu 1 "tanpa stok awal" hilang dengan faktor median |
| 7 | jadwal-produksi §1 | "±2 jam setelah siap di tangki mentah" | 2 jam cocok untuk **SFP → filler** (median 122 menit); RMT → thermizer → SFP tidak tercatat | sebut titik mulai dengan benar; total dari RMT lebih lama |
| 8 | semua | tautan ke `generate_schedule.py`, `make_import_minggu1.py`, `seed.py`, `dataset/import/…` | file tidak ada di repo (branch ini hanya docs) | commit kodenya atau tandai "lokal" |
| 9 | jadwal-produksi §5 | "Equipment Fault merata di semua jam" | jam kerusakan **tidak** merata (χ² p ≈ 0), tapi karena filler hanya jalan di jam tertentu (eksposur) | ganti: "tidak ada pola yang bisa diprediksi" |
| 10 | deteksi-kerak | potensi "CIP berbasis kondisi" dikaitkan ke 37,5% CIP | CIP sekarang dipicu kampanye pendek + akhir produksi, bukan kerak | urutan cerita: konsolidasi kampanye → kampanye panjang → FoulCast menentukan batas jam jalan (§3.5) |
| 11 | deteksi-kerak | penomoran "Belum diputuskan" 1, 2, 4, 3 | — | rapikan |
| 12 | receiving / jadwal | `rescheduled_to_po_id` belum dipakai | = sisa ke order berikutnya, SKU-line sama (100%) | pakai sebagai bukti masalah + fitur "sisa dibawa ke blok berikutnya" (Mentoring M2) |
| 13 | deteksi-kerak | "sementara memakai dataset publik sensor fouling susu" | riset sumber primer: **tidak ada dataset fouling UHT terbuka** (§9.1 no. 5) | tahap 1 = simulasi fisika dengan parameter literatur, diberi label sintetis; minta contoh data sensor mitra |

### 6.3 Pertanyaan tambahan untuk mentor

Yang belum terjawab ditulis sebagai **asumsi yang bisa diatur di Pengaturan**, dan disebutkan saat presentasi.

1. **Batas jam jalan sebelum CIP wajib** per sterilizer/AT/filler (R2 0:37:51)? Bagaimana holding AT dihitung kalau diisi terus-menerus?
2. Apakah selisih aktual +2,9% di atas rencana adalah pola nyata yang boleh dipakai sebagai faktor perencanaan?
3. `rescheduled_to_po_id` = sisa target yang dibawa ke order berikutnya?
4. Changeover ganti rasa + ukuran: 45 (data) atau 60 ("ambil yang terbesar")?
5. Bolehkah ganti rasa/format dikerjakan paralel saat AT CIP?
6. Kemasan kecil: boleh mengutamakan FL-09/10 supaya AT-04 lebih banyak untuk FL-07?
7. Ke mana ±43% susu yang diterima tapi tidak tercatat masuk SFP UHT/ESL?
8. WC = whipping cream?
9. Contoh data sensor sterilizer + catatan CIP (terjadwal vs karena kerak).
10. Apakah sterilizer mendukung **AIC** (pembersihan antara ±30 menit) dan berapa batas run time yang tervalidasi QA?
11. Hasil lab lolos/gagal + alasan: dataset hanya berisi status `completed`, jadi laju gagal lab per farm belum bisa dihitung.
12. Jumlah sumbu truk tangki (pembatasan SKB berlaku untuk sumbu ≥ 3) dan koordinat farm tingkat desa (boleh keluar server?).
13. Meter air/uap/listrik per CIP, kalau KPI keberlanjutan mau ditampilkan.

---

## 7. Scope lengkap LactIQ

Prinsip: setiap modul punya **bukti** (data, mitra, atau mentor), **keputusan** yang dibantu, dan **kriteria selesai** yang terukur. Urutannya mengikuti ketergantungan, bukan waktu.

```mermaid
flowchart LR
    A["A. Fondasi data"] --> B["B. Model pabrik<br/>terkalibrasi"]
    B --> C["C. Penerimaan<br/>& susu"]
    B --> D["D. Plan mingguan<br/>& kapasitas"]
    C --> E["E. Penjadwal kampanye<br/>end-to-end"]
    D --> E
    E --> F["F. Digital twin<br/>& validasi"]
    F --> G["G. Hari H:<br/>kejadian & susun ulang"]
    E --> H["H. FoulCast"]
    H --> E
    G --> I["I. Neraca &<br/>traceability"]
    E --> J["J. Konfigurasi &<br/>what-if investasi"]
    F --> K["K. Overview<br/>& laporan shift"]
    G --> L["L. Asisten LLM"]
    A --> M["M. Platform, pilot<br/>& hilirisasi"]
```

### A. Fondasi data
- **Bukti:**
  - mitra memakai Excel + PLC (R2 0:39:52);
  - mentor meminta template Excel (Mentoring M3).
- **Isi:**
  - impor master final + log 01–03 + plan 04–06, dengan validasi semua baris (satu baris salah = tolak, sudah ada di tim);
  - satuan: 1 kg = 1 L (R2 0:09:09);
  - hari produksi 06.00–06.00 dengan 3 shift (R2 I14);
  - aturan kualitas data dari §3.8.
- **Selesai bila:** tidak ada parameter "X"/kosong; laporan validasi impor; impor bisa diulang dengan hasil identik.

### B. Model pabrik terkalibrasi ("belajar dari log")
- **Bukti:** §3.2. Mentor minta model dari data historis (Mentoring M5).
- **Isi:**
  - process mining ringan atas log: overhead per jalur, urutan aktivitas nyata, penyebab tunggu;
  - cek kepatuhan aturan: changeover & CIP vs CSV;
  - sebaran (bukan rata-rata) untuk telat truk, lab, antre bay, laju & durasi kerusakan;
  - pembaruan otomatis dari aktual tombol hari H, dengan deteksi drift mingguan.
- **Selesai bila:** setiap parameter solver/simulasi punya asal data + interval keyakinan; alert drift kalau sebaran bergeser.

### C. Penerimaan & ketersediaan susu (area 1)
- **Bukti:**
  - ETA dari histori (R2 0:53:27; Mentoring M1 J1);
  - time window truk (Mentoring M4);
  - "truk tiba saat tangki penuh = konflik" (Mentoring M1).
- **Isi:**
  - jadwal truk bulanan (push);
  - ETA per farm + interval P10–P90 (conformal per farm, dikalibrasi ulang bergulir), diperbarui saat tombol Berangkat;
  - **model #1** jam siap saat tiba (hari H, dari kondisi antre saat itu);
  - antre bay untuk rencana H-1 dihitung lewat simulasi, karena antrean ditentukan oleh jadwal itu sendiri;
  - **jendela robust** ke solver: mulai ≥ batas atas jam siap, habis ≤ batas bawah + holding (§9.1 no. 2);
  - saran bay & RMT (isi tangki muda, pakai tangki tua);
  - alert holding;
  - konflik tangki penuh;
  - cek susu mingguan: volume rencana vs perkiraan aktual (+2,9%);
  - skenario lab gagal, tidak datang, datang awal.
- **Selesai bila:**
  - MAE jam siap ≤ 16 menit dan cakupan interval 80% ± 3 poin (uji Oktober);
  - nol RMT meluap di simulasi November.

### D. Plan mingguan & cek kapasitas (area 2)
- **Bukti:** plan mingguan → jadwal 3 harian (Mentoring M2); urutan berpikir PO → plan → jadwal → alokasi (Mentoring M1).
- **Isi:**
  - unggah plan; kebutuhan susu (BOM);
  - **cek kapasitas per jalur** memakai overhead dari Modul B (bentuk produk dari §3.5);
  - kurva sensitivitas batas jam jalan;
  - rekomendasi kalau tidak muat: pindah SKU antar-line kompatibel, sisa dibawa ke blok berikutnya, tambah truk, atau kurangi target.
- **Selesai bila:** cek kapasitas sejalan dengan hasil CP-SAT (selisih ≤ 5%); sisa per SKU terlihat.

### E. Penjadwal kampanye end-to-end (inti)
- **Bukti:**
  - batasan proses (R2 slide I10–I12);
  - "urutan SKU agar CIP hilang" (R2 I15);
  - "mengatur urutan SKU sangat oke" (R2 0:37:51);
  - §3.3.
- **Isi model:**
  - aliran RMT → thermizer/separator → SFP → premix/mixing → ST → AT → filler, dengan kapasitas & flow per aset dan header;
  - kampanye per cairan; ukuran order oleh solver;
  - CIP di batas kampanye, dengan **jam jalan maksimum per aset (parameter)** dan `CIP_DEDUP`; opsi AIC ±30 menit bila didukung mitra;
  - holding RMT 10–12 / SFP 14–18 / AT 8 jam;
  - urutan rasa;
  - changeover per prioritas;
  - AT bersama;
  - susu (P80 dari Modul C);
  - lini penolong.
- **Tujuan (leksikografis):** fulfillment → jumlah kampanye/CIP → keterlambatan → stabilitas (perubahan kecil dari jadwal lama).
- **Teknik:**
  - dekomposisi: rencana kampanye per jalur, lalu waktu rinci + alokasi tangki;
  - solution hint dari jadwal sebelumnya + `repair_hint` + **penalti deviasi** di objective (hint saja tidak menjamin stabil);
  - LNS; gap optimalitas dilaporkan.
- **Selesai bila:**
  - setiap jadwal lolos **pemeriksa batasan independen** (kode terpisah dari solver);
  - Opsi A (pola lama) vs Opsi B (LactIQ) untuk November minggu 1–2 dan beberapa minggu historis.

### F. Digital twin stokastik & validasi
- **Bukti:** validasi = membandingkan opsi (Mentoring M3); siapkan validasi perhitungan (Mentoring M1).
- **Isi:**
  - simulasi Monte Carlo/DES atas jadwal (SimPy), memakai sebaran dari Modul B. Contoh: kerusakan filler Weibull (shape 1,10, skala 39 jam jalan), durasi gamma (median 51 menit);
  - gangguan yang berkorelasi (mis. hujan membuat semua truk telat) disampel bersama, bukan independen;
  - KPI per opsi: fulfillment P50/P10, total pack, % plan masuk target, utilisasi, jam CIP;
  - **backtest**: putar ulang minggu historis.
- **Selesai bila:**
  - jadwal historis dimasukkan ke twin, dan twin **mereproduksi KPI historis** (fulfillment 84% ± 2 poin, jalan 33% ± 2 poin). Baru setelah itu angka untuk jadwal LactIQ dipercaya. Ini kunci kredibilitas di depan juri;
  - hasil ditampilkan sebagai Opsi A vs B.

### G. Hari H: kejadian & susun ulang
- **Bukti:**
  - downtime menggeser seluruh line (Mentoring M2);
  - pindah filler (Mentoring M3);
  - breakdown wajib ada (Mentoring M4);
  - opsi + alasan (Mentoring M5);
  - CIP darurat = downtime (Mentoring M2 #4).
- **Isi:**
  - input kejadian: tombol truk, downtime (line, mulai–selesai, alasan), alert FoulCast, lab gagal;
  - susun ulang perubahan minimal (freeze, hint, penalti geser) hanya di rangkaian terdampak (tangki → ST → AT → filler);
  - **opsi A/B/C** (pindah filler / tunggu / kurangi), masing-masing dengan risiko dari twin;
  - antrean usulan; jejak persetujuan.
- **Selesai bila:**
  - setiap usulan menampilkan KPI sebelum → sesudah + alasan + opsi;
  - perubahan terbatas pada rangkaian terdampak;
  - persetujuan tercatat.

### H. FoulCast: batas jam jalan berbasis kondisi
- **Bukti:**
  - CIP wajib saat jam jalan habis (R2 0:37:51);
  - mitra punya data sensor suhu, flow, level, holding, kaustik/efisiensi CIP (Mentoring M2).
- **Isi:**
  - tahap 1: indikator fisika dari sensor (ΔT, U/U₀, Rf, kurva Kern–Seaton) → perkiraan jam melewati batas. Karena tidak ada dataset fouling UHT terbuka, uji pakai simulasi berparameter literatur yang **diberi label sintetis**;
  - keputusan: **AIC ±30 menit vs CIP penuh** (bila sterilizer mendukung AIC);
  - tahap 2: ML (gradient boosting/LSTM) setelah ada data sensor + label uji lapangan (label bertambah sendiri);
  - **keluaran masuk ke Modul E** sebagai batas jam jalan per ST yang dinamis. Kampanye bisa lebih panjang kalau kondisi aman, dan dihentikan lebih awal kalau kerak cepat.
- **Selesai bila:**
  - peringatan ≥ 1–2 jam sebelum batas dan presisi ≥ 70% (target tim), diuji di dataset publik/sensor mitra;
  - nilai tambahnya ditunjukkan lewat kurva §3.5 (jam CIP terselamatkan per jam tambahan).

### I. Neraca & traceability (area 4)
- **Bukti:**
  - genealogy backward/forward saat mixing/splitting (R2 slide I13);
  - neraca 06.00–06.00 (R2 I14);
  - loss tidak bisa dilokalisasi (R2 0:29:37);
  - recall per tanggal produksi (R2 0:44:07);
  - mass balance belum digital (Mentoring M4).
- **Isi:**
  - neraca per tahap per hari: stok awal + masuk = keluar + sisa + loss, termasuk reject & sampel;
  - konversi pack → liter;
  - genealogy farm → truk → RMT → SFP → order;
  - cakupan recall;
  - temuan celah 43% (§3.7) sebagai kasus uji.
- **Selesai bila:** neraca harian menutup dalam toleransi yang diatur; setiap order bisa ditelusuri ke truk/farm; cakupan recall keluar dalam hitungan detik.

### J. Konfigurasi mesin & what-if investasi (area 3)
- **Bukti:** area konfigurasi mesin & pipa (R2 0:08:19); konfigurasi tangki & pemilihan AT (R2 I15); bottleneck AT-04 (§3.2).
- **Isi:**
  - editor mesin & pipa (sudah ada) tersambung ke master final;
  - perubahan konfigurasi langsung dipakai solver;
  - **skenario investasi/tata ulang**, misalnya "AT tambahan untuk FL-07" atau "FL-08 khusus satu cairan", dibandingkan lewat Modul D–F.
- **Selesai bila:** satu perubahan konfigurasi → kapasitas & jadwal baru → perbandingan KPI terhadap konfigurasi sekarang.

### K. Overview eksekutif & laporan shift
- **Bukti:** halaman overview wajib (Mentoring M3); halaman awal menampilkan kondisi + saran AI (Mentoring M5).
- **Isi:**
  - susu masuk hari ini, jadwal harian per line, % terpenuhi, utilisasi 7 hari;
  - **air terjun waktu hilang** (§3.2), OEE per line, sisa yang dibawa;
  - saran AI teratas;
  - laporan per shift; ekspor ke Power BI (opsional).
- **Selesai bila:** satu halaman menjawab "hari ini dan minggu ini bagaimana, dan apa yang disarankan".

### L. Asisten LLM: penjelasan & what-if
- **Bukti:** agent yang membaca data live + what-if + alasan (Mentoring M5 T1–T2).
- **Isi:**
  - ringkasan usulan (sudah ada);
  - alasan + opsi;
  - **what-if lewat tool-calling** ke Modul D–F, misalnya `simulasi_downtime`, `bandingkan_opsi`, `cek_kapasitas`;
  - briefing awal shift;
  - semua lewat Ollama self-host.
- **Selesai bila:**
  - 100% angka di jawaban berasal dari keluaran tool;
  - ada set uji pertanyaan dengan tool yang diharapkan;
  - fallback template saat LLM mati.
- *Catatan: ini membalik keputusan sebelumnya yang menghapus "Tanya LactIQ". Alasannya saran mentor M5, dan ruangnya dipersempit menjadi pemanggil tool.*

### M. Platform, pilot & hilirisasi
- **Bukti:** biaya token, implementasi, deployment (Mentoring M4, M5); uji dengan jadwal tahun depan (R2 0:40:53); uji di pabrik baru di fase inkubasi (Mentoring M4).
- **Isi:**
  - on-prem (Docker Compose); peran PPIC (setujui) & supervisor (lihat); jejak audit; cadangan data;
  - **mode bayangan 4 minggu**: LactIQ berjalan berdampingan dengan Excel, KPI dibandingkan;
  - jalur integrasi: Excel → PLC/SCADA (level, flow, sensor) → MES/ERP;
  - data eksternal (§9.2): kalender, cuaca, rute. Open-Meteo/OSRM di-self-host supaya lisensi komersial & aturan data tetap di pabrik terpenuhi;
  - model biaya: server GPU untuk Ollama, tanpa biaya token; OR-Tools open source;
  - replikasi ke Yogurt & Cheese Plant lewat konfigurasi (R2 I3).
- **Selesai bila:** deploy satu perintah; template laporan mode bayangan; dokumen biaya & ROI.

### 7.1 Katalog komponen AI

| Komponen | Jenis | Status | Metrik | Tampil di |
|---|---|---|---|---|
| Jam susu siap saat tiba | ML (gradient boosting) | **terbukti di data** (−47% galat) | MAE, cakupan interval | Penerimaan, batasan susu |
| Interval ETA P10–P90 | statistik / conformal | **terbukti** (cakupan 81%) | cakupan | Penerimaan, jadwal (P80) |
| Parameter pabrik terkalibrasi | statistical learning + process mining | **terbukti** (§3.2) | drift, interval keyakinan | Pengaturan, solver |
| Penjadwal kampanye | optimasi (CP-SAT) | harus dibangun | fulfillment, jumlah CIP, gap | Rencana, Produksi |
| Digital twin stokastik | simulasi Monte Carlo/DES | harus dibangun; kalibrasi ke KPI historis | selisih KPI vs historis | Opsi A vs B, usulan |
| FoulCast | fisika → ML | tahap 1 dengan data publik; tahap 2 menunggu sensor | lead time, presisi | Peta aliran (indikator sensor sudah ada) |
| Asisten what-if | LLM + tool-calling | harus dibangun | % angka dari tool | dialog usulan, overview |
| Risiko order telat | ML klasifikasi | opsional (84,7% vs 70,3%) | AUC/akurasi | badge order |
| Deteksi anomali | SPC/statistik | opsional (truk di luar rasio 1,014–1,043, lab > P99, tunggu > P99) | alarm palsu/minggu | notifikasi |

### 7.2 Sengaja tidak dikerjakan

| Hal | Alasan |
|---|---|
| Ramalan demand / sales | plan mingguan sudah diberikan; mentor: sales di luar fokus (Mentoring M1, M2) |
| Prediksi jam kerusakan | tidak ada pola di data (§3.8 no. 6); mitra: breakdown sebagai % utilisasi |
| Prediksi kecepatan / reject | kecepatan = maksimum yang bisa dijalankan (R2 0:43:06); reject acak |
| Optimasi listrik / energi | mentor: jangan klaim hemat listrik (Mentoring M4) |
| Reinforcement learning untuk penjadwalan | CP-SAT sudah memberi jaminan batasan + bisa dijelaskan; RL butuh simulator yang sudah tervalidasi dan tidak menjamin batasan. Bisa jadi riset setelah Modul F matang |
| Saran ubah jadwal truk ke farm | jadwal truk adalah input tetap (push) (Mentoring M2 #2) |

### 7.3 Alur demo final (jalur emas)

1. **Overview:** fulfillment historis 84%, air terjun waktu hilang, saran AI hari ini.
2. **Plan November:** unggah → cek susu (rencana vs aktual) → cek kapasitas: "pola lama tidak muat" + kurva batas jam jalan.
3. **Jadwal:** CP-SAT kampanye → **Opsi A (pola lama) vs Opsi B (LactIQ)** dari twin yang sudah dikalibrasi ke historis.
4. **Penerimaan:** truk tiba dalam kondisi padat → jam siap ±menit + interval → jadwal tetap aman.
5. **Hari H:** FL-05 down 4 jam → opsi pindah ke line lain vs tunggu, lengkap dengan peluang tepat waktu + alasan → PPIC setujui.
6. **FoulCast:** indikator kerak ST-03 → batas jam jalan dipendekkan → kampanye disusun ulang.
7. **Neraca & telusur:** neraca 06–06, lokasi loss, cakupan recall.
8. **What-if:** "kalau batas jam jalan 8 jam?" → asisten memanggil simulasi dan menjawab dengan angka.

---

## 8. Narasi dan klaim

> "Dari 6 bulan data pabrik, hanya 84% target yang terpenuhi, dan filler hanya jalan 33% dari waktunya. Bukan karena mesin rusak (0,8%), tapi karena kampanye pendek yang memicu CIP dan menunggu. LactIQ mempelajari pola nyata pabrik dari log, menyusun kampanye dengan CP-SAT, lalu membuktikan lewat digital twin yang sudah mereproduksi kondisi historis bahwa plan November yang 25% lebih tinggi bisa terpenuhi, dengan alasan yang bisa dicek PPIC."

| Klaim | Dasar | Catatan |
|---|---|---|
| Fulfillment 84% → target ≥ 95% | Opsi A vs B di twin terkalibrasi | tampilkan P10, bukan hanya rata-rata |
| Volume terselamatkan ±1 juta L/minggu | 26,4 juta L ÷ 26 minggu | sebut "potensi", divalidasi di mode bayangan |
| Jam CIP sterilizer turun 43–69% | kurva §3.5 (batas jam jalan 4–8 jam) | tergantung konfirmasi batas jam jalan |
| Man-hour PPIC | waktu menyusun dan merevisi jadwal 3 harian × biaya per jam (estimasi bersama mitra) | sesuai saran Mentoring M4 |
| Biaya | Ollama self-host (server GPU, tanpa token), OR-Tools open source, on-prem | jangan klaim hemat listrik |

---

## 9. Literatur, pasar & dataset publik

Rincian dan 95 sumber primer ada di [`docs/research/ml-landscape.md`](research/ml-landscape.md); kode `[Sxx]` di bawah merujuk ke daftar sumber di sana. Bagian ini hanya memuat yang **mengubah atau menguatkan scope**.

### 9.1 Yang mengubah atau menguatkan scope

| # | Temuan | Dampak ke scope | Sumber |
|---|---|---|---|
| 1 | Conformalized quantile regression memberi interval dengan jaminan cakupan. Kalibrasi **per farm** (Mondrian) dan versi adaptif (ACI) untuk pergeseran musim | Modul C: interval ETA/jam siap dikalibrasi per farm, dikalibrasi ulang bergulir | S3, S4, S6, S7 |
| 2 | **Jendela robust**: mulai proses ≥ batas atas jam siap, selesai ≤ batas bawah + holding. Setiap menit ketidakpastian ETA memakan satu menit jendela holding | Modul C → E; argumen nilai yang mudah dipahami juri | S10 |
| 3 | Solution hint saja **tidak** menjamin jadwal baru mirip jadwal lama | Modul E/G: hint + `repair_hint` + **penalti deviasi** di objective | S11, S12, S18, S19 |
| 4 | Sterilizer UHT bisa memakai **AIC (aseptic intermediate cleaning) ±30 menit** sebagai ganti CIP penuh 70–90 menit, tanpa kehilangan kondisi aseptik | Modul E/H: pilihan pembersihan murah untuk memperpanjang kampanye. Tanyakan mitra apakah didukung | S41 |
| 5 | **Tidak ada dataset fouling UHT yang terbuka.** Yang tersedia hanya data impedansi (akses dibatasi) dan data sintetis minyak | **Koreksi rencana tim** (deteksi-kerak "pakai dataset publik"). FoulCast tahap 1 = simulasi fisika dengan parameter literatur (kerak ±linier terhadap jam produksi pada plant UHT nyata; Kern–Seaton), **diberi label sintetis** | S42, S44, S49, S50 |
| 6 | Uji industri EU (ENREMILK): 5 hari tanpa interval cleaning menghemat listrik, uap, dan air dibanding cleaning tiap 36 jam | bingkai nilai FoulCast (bukan klaim angka untuk mitra) | S46 |
| 7 | Di pasar APS/MES, "prediktif" berarti predictive maintenance berbasis sensor atau simulasi kapasitas. **Interval durasi/ETA terkalibrasi yang masuk ke solver + susun ulang perubahan minimal jarang ditawarkan** | Inovasi (15%): posisi pembeda LactIQ | S53–S59 |
| 8 | Model yang mudah dibaca lebih baik untuk keputusan berisiko. Orang lebih mau memakai algoritme yang boleh mereka ubah sedikit. Beban kerja tambahan adalah alasan utama tidak patuh | Modul G/M: pertahankan kanvas seret + Setujui; simpan alasan override sebagai label; ukur adopsi (usulan disetujui tanpa ubah, override/minggu) | S61, S64, S65 |
| 9 | Process mining di pabrik nyata (map–analyse–improve) menemukan waktu menganggur tersembunyi. PM4Py berlisensi AGPL | Modul B: analisis offline boleh pakai PM4Py; di produk pakai implementasi sendiri (pandas, seperti §3.2) | S27, S28 |
| 10 | Riwayat Mei–Okt = **musim kemarau**; awal musim hujan 2026/27 diprakirakan terlambat (Nov–Des). Literatur: kecepatan turun 1–14% saat hujan di jalan 2 lajur | cuaca **tidak bisa dipelajari** dari riwayat ini. Jadikan konektor siap pakai + prior pelebaran interval + uji ablation; jangan klaim akurasi naik | S76, S86, S87 |
| 11 | Hanya ±10 hari libur di riwayat; tanpa Lebaran/Nataru. Pembatasan truk SKB berlaku untuk sumbu ≥ 3 | kalender `holidays` + tabel SKB sebagai aturan buffer; Nataru 2026/27 = uji nyata pertama | S77–S82 |
| 12 | **Koreksi atas rekomendasi riset A5** ("kecepatan & reject riil"): di dataset final, kecepatan selalu = nameplate dan reject acak (§3.8) | kalibrasi diarahkan ke **overhead** (CIP, tunggu, ganti, langkah awal). Pipeline kecepatan/reject disiapkan untuk data nyata | data §3.8 |
| 13 | Waktu antar-kerusakan filler (jam jalan): **Weibull shape 1,10** (95% CI 1,03–1,19), rata-rata 37,9 jam. Durasi cocok gamma (KS p = 0,29), median 51 / P90 104 menit | bukti statistik "jam rusak tidak bisa ditebak" (hazard ±konstan) dan parameter siap pakai untuk Modul F | data, diuji di sesi ini |

### 9.2 Dataset publik yang layak dipakai

| Data | Dipakai untuk | Lisensi / akses | Catatan |
|---|---|---|---|
| `holidays` 0.109 | kalender libur + cuti bersama untuk rencana & buffer | MIT, offline | prioritas utama, murah |
| Tabel SKB pembatasan angkutan barang | buffer ETA di periode Lebaran/Nataru | dokumen pemerintah, isi manual | tanyakan jumlah sumbu truk tangki |
| Open-Meteo (arsip, arsip forecast, forecast) | hujan di rute, THI di farm; latih dengan *forecast yang tersedia saat itu* | data CC BY 4.0; API gratis **hanya non-komersial**; server bisa di-self-host | untuk produksi di pabrik: self-host atau paket berbayar |
| BMKG prakiraan 3 hari (tingkat desa) | forecast resmi yang dipercaya operator | wajib cantumkan BMKG | butuh kode desa farm |
| OSM + OSRM/Valhalla | prior waktu tempuh untuk farm baru | ODbL, self-host | koordinat farm tetap di server pabrik |
| Benchmark UNEP / IPCC / Tetra Pak | KPI keberlanjutan (liter air, kWh, kg CO₂) sebagai **konversi yang bisa diatur**, dari meter pabrik | publik | bukan klaim; mentor melarang klaim hemat listrik |
| BPS, USDA GAIN, FAOSTAT, kebijakan MBG | konteks pitch (pasokan & permintaan nasional) | publik | tidak masuk model |
| Kaggle "milk quality", dataset fouling sintetis | — | — | tidak relevan untuk PPIC / hanya untuk tes kode |

Privasi: kalau aturan "data tidak keluar server pabrik" diberlakukan ketat, koordinat farm hanya dikirim di level desa, atau Open-Meteo/OSRM di-self-host.

### 9.3 Stack ML

- **Dipakai:**
  - scikit-learn (gradient boosting kuantil);
  - numpy/scipy (conformal, uji KS/permutasi, fit Weibull/gamma);
  - simpy (simulasi, MIT);
  - holidays (MIT);
  - ortools.
- **Opsional:** mapie (pembanding conformal), lifelines (MIT).
- **Hindari:**
  - scikit-survival dan `retry-requests` (GPL);
  - PM4Py (AGPL) di dalam produk.

Versi dan URL di `ml-landscape.md` §9.

---

## 10. Cara mengulang angka

- Dihitung dengan pandas + scikit-learn 1.8 dari `bootcamp2/greenfields_data/final/`.
- Timeline filler memakai baris tahap filling saja (`source_asset_id` diawali `AT`).
- Uji model: latih sebelum 1 Okt 2026, uji Oktober.
- Hitungan §3.5: jam jalan per cairan per jalur = target pack ÷ kecepatan filler di jalur itu; jumlah kampanye = ⌈jam ÷ batas jam jalan⌉; okupansi = jam jalan + kampanye × 4,48 jam.
