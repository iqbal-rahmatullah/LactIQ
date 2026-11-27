# Riset ML/AI & Data Publik untuk LactIQ

Dicek 26 Nov 2026 dari sumber primer: jurnal (IJPR, EJOR, Management Science, J. Dairy Sci., FBP, ChERD, JAIR, NeurIPS), dokumentasi resmi library (versi dari PyPI JSON API, 26 Nov 2026), dokumen pemerintah (ESDM, Setneg, Hubdat, BMKG, USDA FAS), dan halaman vendor first-party.
Konteks internal diambil dari `docs/cases/`. Rujukan `[Sx]` mengacu ke daftar **Sumber** di bawah, `[Ix]` = dokumen internal.
**(belum terverifikasi)** = sumber primer tidak bisa dibaca langsung, atau hanya klaim vendor/media.

Batas peran tetap: **ML hanya menghasilkan distribusi/kuantil parameter** (waktu tiba, durasi, kecepatan) yang masuk ke CP-SAT. **Angka jadwal dari engine.** LLM (Ollama) hanya merangkum.

> Catatan pemakaian:
> - Riset ini ditulis sebelum dataset final dianalisis. Keputusan scope ada di [`../arah-pengembangan-final.md`](../arah-pengembangan-final.md), dan dokumen itu **menggantikan** kolom effort serta rencana 2 minggu di §0 dan §8.
> - A5 dikoreksi oleh data: kecepatan filler selalu = nameplate dan reject acak, jadi kalibrasi diarahkan ke overhead (CIP, tunggu, ganti).

## 0. Keputusan ringkas

**Bangun (urut prioritas, 2 minggu):**

| # | Model | Nilai pabrik | Demo | Layak 1–2 mgg | Skor | Effort | Inti |
|---|---|---|---|---|---|---|---|
| 1 | Interval ETA truk + "susu siap" (quantile + conformal) | 5 | 5 | 5 | 125 | 3–4 hari | "ETA ± sebaran" jadi rentang terkalibrasi yang terbukti di backtest → jendela robust di CP-SAT |
| 2 | Kalibrasi parameter dari log (kecepatan riil, reject, durasi CIP/changeover aktual) | 5 | 4 | 5 | 100 | 1–2 hari | durasi order realistis, jadwal tidak terlalu optimis |
| 3 | Simulasi Monte Carlo (SimPy) untuk skor risiko jadwal | 5 | 5 | 3 | 75 | 4–6 hari | contoh tampilan: "Usulan B: risiko telat 6% vs A 18%" |
| 4 | Process mining (PM4Py): penyebab waktu tunggu | 3 | 4 | 4 | 48 | 2–3 hari | peta alur nyata + titik waktu hilang |
| 5 | Downtime: bukti "jam rusak tak bisa ditebak" + distribusi durasi + Pareto teks | 3 | 3 | 5 | 45 | 1–2 hari | keputusan "tanpa ML prediksi downtime" [I2] diperkuat statistik |

**Roadmap pitch (tidak dibangun sekarang):** deteksi kerak + pilihan **AIC 30 menit vs CIP penuh**. Ini tuas terbesar karena CIP memakan 37,5% waktu sterilizer [I3], tetapi butuh data sensor yang belum ada.

**Tidak dibangun:**
- Forecast demand SKU: plan mingguan sudah diberikan.
- Decision-focused learning: berat dan butuh solver-in-the-loop [S14].
- Deep learning: data hanya 6 bulan dan 3 farm.
- Anomaly ML: aturan validasi lebih murah.

**Data publik yang layak diintegrasikan:**
1. Kalender `holidays` + tabel SKB pembatasan truk.
2. Cuaca dari Open-Meteo (riwayat, riwayat-forecast, forecast) dan BMKG (forecast resmi): hujan di rute dan THI di farm.
3. Tarif PLN WBP/LWBP + benchmark air/energi/CO₂ CIP (UNEP, Tetra Pak, IPCC) untuk KPI keberlanjutan.

Sisanya hanya konteks pitch.

**Stack minimal:** scikit-learn 1.9.1 + numpy (conformal cukup 10 baris; MAPIE 1.6.0 sebagai pembanding) + lifelines 0.30.3 + simpy 4.1.2 + pm4py 2.7.23.15 (analisis offline, AGPL) + holidays 0.109 + httpx (sudah ada). Detail di §9.

## 1. Pola integrasi ML → CP-SAT (predict-then-optimize)

1. **Kuantil, bukan rata-rata.** Model mengeluarkan P10/P50/P90 dengan pinball loss: `HistGradientBoostingRegressor(loss="quantile")` [S8] atau objective `quantile` di LightGBM [S9].
   Hasilnya lalu dikalibrasi dengan conformal. CQR (conformalized quantile regression) memberi interval yang adaptif dengan jaminan cakupan sampel-hingga [S3], dengan asumsi exchangeability [S4][S5].
2. **Interval → jendela robust.** Misal susu truk siap di rentang [L, U] dan batas holding = H:
   - mulai proses ≥ U, supaya susu pasti sudah ada;
   - selesai ≤ L + H, supaya tetap aman walau truk datang paling awal.

   Jendela efektifnya = H − (U − L). Artinya **setiap menit ketidakpastian ETA memakan satu menit jendela holding** (argumen nilai yang mudah dipahami juri).
   Dasar teorinya: himpunan ketidakpastian conformal untuk robust optimization [S10], serta penjadwalan proaktif-reaktif di bawah ketidakpastian [S17].
   ```python
   model.add(start[o] >= ready_hi[t])
   model.add(drain_end[t] <= ready_lo[t] + H)   # aman bila truk datang paling awal
   ```
3. **Pilih kuantil sesuai biaya, tidak selalu P90.** P50 untuk rencana, P90 untuk stress test, simulasi (A12) untuk risiko. Ini aturan desain tim, bukan klaim literatur.
4. **Minimal-change rescheduling.** Jadwal yang berlaku sudah dipakai sebagai hint [I4].
   - Hint boleh parsial dan boleh infeasible. Solver mengikutinya "for a while", lalu kembali ke pencarian biasa [S11].
   - Parameter di `sat_parameters.proto` [S12]:
     - `repair_hint`: memperbaiki hint sampai `hint_conflict_limit` (default 10);
     - `fix_variables_to_their_hinted_value`;
     - `debug_crash_on_bad_hint` untuk test.
   - Hint **tidak menjamin** jadwal stabil. Tambahkan penalti deviasi di objective (konsep stabilitas rescheduling: [S18][S19]):
   ```python
   for o in orders: model.add_hint(start[o], old_start[o])
   dev = {o: model.new_int_var(0, horizon, f"dev_{o}") for o in orders}
   for o in orders: model.add_abs_equality(dev[o], start[o] - old_start[o])
   model.minimize(main_obj + w_stab * sum(dev.values()))
   solver.parameters.repair_hint = True
   ```
5. **Kontras dengan decision-focused learning (DFL).**
   - SPO+ melatih model dengan "decision loss", bukan error prediksi [S13].
   - Survei JAIR membandingkan metode DFL berbasis gradien dan *gradient-free* di 7 problem [S14].
   - Untuk 2 minggu: **tidak**. Gantinya *decision-aware evaluation*: bandingkan model ETA lewat KPI hasil simulasi (menit truk menunggu, order telat), bukan hanya MAE.
   - Kerangka umum ML untuk optimisasi kombinatorial: [S15]. Algoritme yang memakai prediksi ML tetapi tetap aman saat prediksi buruk: [S16].

## 2. Kandidat model

Tiap kandidat ditulis dengan pola: **Prediksi** · **Keputusan** · **Metode/baseline** · **Metrik** · **Bukti** · **Data** · **Jebakan** · **Effort**.

### A1. ETA truk + interval: BANGUN (#1)
- **Prediksi:**
  - (a) H-1: `actual_arrival − eta_delivery_note`;
  - (b) hari H setelah tombol Berangkat: `actual_arrival − actual_departure`.

  Outputnya P10/P50/P90 + interval conformal per farm.
- **Keputusan:** release time susu per truk, batas holding (pola §1.2), "alert vs susun ulang" (toleransi 30 menit [I1]), urutan bay.
- **Metode:**
  - **Baseline yang harus dikalahkan**, berurutan: ETA surat jalan → kolom "ETA historical" milik mitra → ETA LactIQ sekarang (median telat per farm). ETA LactIQ sekarang sudah menurunkan MAE tiba dari 61 ke 30 menit, dan ke 14 menit setelah tombol Berangkat [I1].
  - **Upgrade:** kuantil empiris per farm × jam berangkat, lalu GBM kuantil bila fiturnya cukup [S8].
  - **Kalibrasi:** CQR [S3].
  - **Per farm ("Mondrian"):** MAPIE v1 tidak punya implementasi Mondrian khusus, jadi conformal dijalankan per grup [S6]. Alternatifnya crepes, yang mendukung Mondrian dan *conformal predictive system* (CDF penuh, berguna untuk sampling di simulasi) [S7].
  - **Drift musim:** Adaptive Conformal Inference [S4] atau kalibrasi ulang bergulir.
  - Versi tanpa dependency baru:
  ```python
  def cqr_offset(y, lo, hi, alpha=0.2):            # Romano et al. 2019
      s = np.maximum(lo - y, y - hi)
      k = min(1.0, np.ceil((len(s) + 1) * (1 - alpha)) / len(s))
      return np.quantile(s, k, method="higher")     # interval akhir: [lo - q, hi + q]
  ```
- **Metrik:**
  - MAE, pinball loss, cakupan empiris (target 80%), lebar interval rata-rata.
  - Downstream: jumlah usulan susun ulang yang tidak perlu dan menit truk menunggu (dari A12).
  - Split waktu. Ulangi minggu uji 25–31 Okt yang sudah dipakai tim [I1].
- **Bukti:**
  - Studi lapangan IJPR: daya prediksi pendekatan big data (lalu lintas + cuaca) "not as high as expected", karena waktu berangkat (faktor manusia/organisasi) ikut menentukan [S1]. Ini cocok dengan temuan tim bahwa error turun tajam setelah tombol Berangkat [I1].
  - Studi grocery retail (PMR 2024): manfaat ETA untuk penjadwalan truk bergantung pada akurasi ETA dan puncak kedatangan [S2] (angka belum dibaca).
- **Data:** file truk (planned departure, ETA surat jalan, ETA historical, aktual berangkat/tiba), farm, kalender (§6).
- **Jebakan:**
  - Leakage: `actual_departure` ikut dipakai untuk prediksi H-1.
  - Split acak. Wajib split waktu.
  - Exchangeability rusak oleh musim: riwayat Mei–Okt adalah kemarau, sedangkan November masuk awal musim hujan 2026/27 [S76]. MAPIE 2026 menambah uji exchangeability untuk mengecek ini [S6].
  - Telat per farm 62/63/61 menit yang hampir sama [I1] bisa jadi tanda generator sintetis. Kalau begitu, nilai jualnya adalah **interval yang terkalibrasi**, bukan MAE yang lebih kecil.
- **Effort:** 2–3 hari-orang, termasuk backtest dan tampilan rentang.

### A2. Durasi penerimaan (timbang → sampel → lab → bay → pompa): gabung ke A1
- **Prediksi:** kuantil per tahap dan total "tiba → susu siap" (median 97 menit tanpa antre [I1]).
- **Keputusan:** release time, alokasi bay, peringatan beban lab.
- **Metode:** baseline = median per tahap [I1]. Upgrade: kuantil empiris per jam/hari + jumlah truk dalam 60 menit terakhir (fitur kongesti). **Antrean bay dihitung lewat simulasi (A12), bukan ML**, karena antrean ditentukan oleh jadwal itu sendiri.
- **Metrik:** cakupan/lebar interval; MAE "susu siap" (sekarang 43 menit di H-1, 23 menit setelah Berangkat [I1]).
- **Bukti:** survei + benchmark 16 metode prediksi *remaining time* pada event log proses [S26].
- **Data:** weigh-in, sampling start/end, lab release, bay entry, degassing, weigh-out.
- **Jebakan:** waktu antre endogen terhadap kebijakan; lab release bisa bergantung pada hasil uji (gagal/ulang).
- **Effort:** 1 hari (pipeline sama dengan A1).

### A3. Pasokan susu per farm/hari: opsional
- **Prediksi:** rasio volume aktual/rencana per truk, dan total per farm-hari.
- **Keputusan:** cek kecukupan susu untuk blok 3 hari lebih awal; stok penyangga.
- **Metode:** baseline seasonal naive (hari yang sama minggu lalu) atau rata-rata bergulir. Upgrade: ETS/MSTL (statsforecast) atau GBM dengan lag [S67]. Cuaca/THI hanya fitur opsional.
- **Metrik:** WAPE, bias, cakupan interval.
- **Bukti:**
  - JDS 2014: NARX (model autoregresif) RMSE 5,84–8,59% vs regresi linier ±10,6% untuk produksi harian satu herd [S22].
  - Menambah cuaca hanya memperbaiki sedikit; tesis terkait mencatat pengurangan error maksimal 4,3% [S23].
- **Data:** volume per pengiriman; rencana pengiriman ke depan.
- **Jebakan:**
  - Volume dibatasi kapasitas truk (terpotong).
  - Data kecil: 3 farm × ±180 hari.
  - Data sintetis cenderung i.i.d. (cek autokorelasi, §7).
  - Kebijakan MBG "80% susu lokal mulai 1 Nov 2026" (sumber media) adalah patahan struktural yang tidak ada di riwayat [S92].
- **Effort:** 1–2 hari. Nilainya sedang karena pengiriman sudah terjadwal.

### A4. Stoppage filler, durasi, OEE, teks alasan: BANGUN versi bukti (#5)
- **Prediksi:** hazard/selang antar-kerusakan per line; distribusi durasi per penyebab; kategori dari teks bebas.
- **Keputusan:**
  - (i) tetap tanpa cadangan waktu selama utilisasi < ±85% [I2];
  - (ii) lama default saat PPIC mencentang penyebab [I2];
  - (iii) input simulasi;
  - (iv) Pareto supervisor.
- **Metode:**
  - Kaplan–Meier + `WeibullFitter` (lifelines). Hazard Weibull h(t) = (ρ/λ)(t/λ)^(ρ−1), jadi ρ ≈ 1 berarti hazard konstan (memoryless) [S30]. Ini bukti formal bahwa jam rusak tak bisa ditebak, konsisten dengan temuan "merata di semua jam dan hari" [I2].
  - Durasi: kuantil empiris/lognormal per penyebab.
  - Teks: aturan kata kunci atau TF-IDF + LogisticRegression, dengan pendekatan *technical language processing* yang domain-driven dan human-in-the-loop [S34].
  - OEE = Availability × Performance × Quality [S32]. Definisi KPI mengacu ISO 22400-2 [S33].
- **Metrik:** confidence interval ρ; C-index bila ada kovariat; cakupan durasi; macro-F1 teks pada ±200 baris yang dilabel manual.
- **Bukti:**
  - Literatur prediksi stoppage lini kemasan tipis; data mesin kemasan dari produksi nyata disebut langka [S35].
  - Klaim vendor "−10–20% downtime" bergantung pada data sensor aset [S58].
- **Data:** ±73k baris log filler (downtime type, alasan teks, durasi).
- **Jebakan:**
  - Right-censoring di akhir shift/order.
  - "Machine Stop" 11 menit adalah langkah awal, bukan kerusakan [I2].
  - Teks sintetis bisa bertemplate, sehingga akurasi 100% tidak bermakna.
  - scikit-survival berlisensi GPL-3.0 [S31]; lifelines MIT.
- **Effort:** 1–2 hari.

### A5. Kecepatan & reject riil per line × SKU × ukuran: BANGUN (#2)
- **Prediksi:**
  - kecepatan efektif (pack baik/jam saat running);
  - rasio reject + sampling;
  - loss start-up;
  - durasi CIP/changeover aktual vs standar (variant 45, size 60, paper 15 menit; CIP 100–110 menit).
- **Keputusan:**
  - durasi interval order (= pack ÷ kecepatan [I4]) memakai angka riil;
  - target pack dinaikkan 1/(1 − reject);
  - cek kelayakan plan mingguan.
- **Metode:** baseline = nameplate. Lalu median/P20 per grup, ditarik (*shrink*) ke level line bila sampelnya sedikit. GBM hanya bila interaksinya nyata.
- **Metrik:** MAPE durasi order (rencana vs aktual, backtest pada production orders); komponen Performance & Quality OEE [S32].
- **Bukti:** speed loss dan quality loss adalah komponen standar OEE [S32].
- **Data:** log filler (good/reject/sampling, actual speed, running), production orders (planned vs actual).
- **Jebakan:**
  - Kecepatan turun karena hulu kehabisan pasokan (waiting material/transfer), jadi hitung hanya saat running.
  - Reject melonjak setelah changeover, jadi atribusikan ke changeover.
- **Effort:** 1–2 hari. Risikonya rendah dan nilainya langsung terasa.

### A6. Kerak sterilizer / run length / interval CIP: ROADMAP
- **Prediksi:** lintasan Rf atau U/U₀ → jam melewati batas (Tahap 1 fisika [I3]).
- **Keputusan:** kapan CIP. Pilihannya **AIC 30 menit** (membersihkan kerak tanpa kehilangan kondisi aseptik) atau CIP penuh 70–90 menit [S41]. Blok CIP disisipkan di CP-SAT (`reschedule_for_fouling` [I3]).
- **Metode:**
  - Indikator fisika + kurva Kern–Seaton [I3][S42].
  - Data plant UHT nyata (tesis Lund, 27 bulan, satu heat exchanger tubular): kerak naik kira-kira linier terhadap waktu produksi [S44].
  - Optimisasi jadwal cleaning dengan MINLP/MILP, termasuk kasus fouling susu [S43].
  - ML untuk memantau pembersihan: akurasi area 98% dan volume 97%, di rig lab [S45].
- **Metrik:** target tim: alert benar ≥70%, lead time ≥1–2 jam, alert palsu ≤1 per ST per minggu [I3].
- **Bukti nilai:**
  - CIP ±4×/hari = 37,5% waktu sterilizer [I3].
  - ENREMILK (EU): uji industri 5 hari tanpa interval cleaning menghemat ±17 kWh listrik, 130 kg uap, dan 11 m³ air dibanding cleaning tiap 36 jam [S46].
  - Susu yang lama disimpan dingin tidak cocok untuk UHT. pH rendah menimbulkan kerak dan running time pendek. Enzim dari bakteri psikrotrof tetap aktif setelah UHT [S41].
- **Data:**
  - Sensor per menit **tidak ada** di dataset [I3].
  - Dataset fouling UHT terbuka **tidak ditemukan**. Yang ada hanya data impedansi HZDR yang aksesnya dibatasi [S50] dan data sintetis shell-and-tube untuk minyak di Kaggle [S49].
- **Jebakan:**
  - CIP di riwayat kemungkinan berbasis waktu. Akibatnya run length mencerminkan kebijakan, bukan kerak, sehingga tidak bisa dipelajari dari riwayat.
  - Batas run time harus divalidasi QA/vendor.
  - Jangan klaim penghematan tanpa data.
- **Effort:** demo Tahap 1 dengan data sintetis berlabel jelas: 2–3 hari.
- **Nilai pitch:** what-if dari CP-SAT, misalnya "jika run +1 jam → +X jam kapasitas sterilizer/hari".

### A7. Risiko holding time / umur tangki: lewat A12
- **Prediksi:** peluang batas holding terlampaui per lot tangki, di bawah ketidakpastian.
- **Metode:** slack deterministik (sudah jadi constraint) + Monte Carlo dari distribusi A1/A2/A4/A5. Classifier terpisah tidak disarankan karena kejadiannya langka, jadi labelnya sedikit.
- **Bukti:** umur susu memengaruhi kecocokan untuk UHT dan pembentukan kerak [S41].
- **Effort:** +0,5 hari di A12.

### A8. Demand SKU / rekonsiliasi hierarkis: LEWATI
- Plan mingguan sudah diberikan.
- Bila kelak perlu: MinT (trace minimization) [S66] via hierarchicalforecast [S67].
- Konteks MBG: makan disajikan Senin–Jumat, susu tidak wajib, minimal 20% susu segar domestik per sajian [S90].

### A9. Predict-then-optimize / robust / hint: BANGUN sebagai wiring
- Lihat §1. Effort 1–2 hari setelah A1 dan A5 jadi.

### A10. Process mining: BANGUN (#4)
- **Output:** peta alur nyata, waktu tunggu per segmen, conformance (fitness), bottleneck.
- **Keputusan:** dari mana asal "waiting material/transfer" di filler (AT kosong? ST sedang CIP? header bentrok?) → koreksi constraint dan parameter CP-SAT.
- **Metode:** case = truk (penerimaan) atau order (produksi), dianalisis dengan performance DFG. Untuk objek ganda (truk → tangki → order) pakai OCEL 2.0, yang didukung PM4Py [S28][S29].
- **Bukti:** IJPR 2021 menerapkan prosedur map–analyse–improve di pabrik nyata [S27].
  - Fitness model terhadap log = 0,76.
  - Lini kemasan menganggur tanpa perlu (contoh: 59 menit). Penyebabnya pergantian shift, ganti varian, dan rak penuh yang tidak terlihat.
- **Jebakan:**
  - PM4Py berlisensi AGPL-3.0 [S28]. Pakai untuk analisis offline; jangan dibundel ke produk tanpa cek lisensi.
  - Pada data sintetis, peta alur hanya memantulkan logika generator. Tetap berguna untuk memvalidasi aturan model.
- **Effort:** 1–2 hari (penerimaan) + 2 hari (produksi).

### A11. Anomaly detection log mesin: MINIMAL
- Aturan validasi dulu: level 0–100%, end ≥ start, volume ≤ kapasitas, durasi > 0.
- IsolationForest [S36] atau PyOD [S37] hanya untuk mengurutkan kejadian aneh agar dicek manusia.
- Effort 0,5–1 hari; nilai rendah–sedang.

### A12. Simulasi diskrit + Monte Carlo (digital twin ringan): BANGUN (#3)
- **Output:** distribusi KPI per jadwal: peluang order telat, peluang holding terlampaui, menit truk menunggu, utilisasi bay, menit filler idle.
- **Keputusan:** membandingkan usulan, memilih kuantil buffer, what-if (truk +60 menit, ST mati).
- **Metode:**
  - SimPy `Resource` untuk timbangan (1), titik sampel (2), bay (4), degasser (2) [S40].
  - Durasi disampel dari A1/A2/A4/A5, 200–500 run.
  - Ukuran robustness/stabilitas jadwal mengikuti [S19].
  - Model proses + digital twin untuk simulasi & penjadwalan di industri pangan (studi kasus brewery skala besar) [S39].
- **Metrik:** validasi terhadap riwayat (jarak KS antara distribusi tunggu/utilisasi simulasi vs aktual); waktu hitung < 5 detik.
- **Jebakan:**
  - Scope creep: mulai dari penerimaan + buffer agregat.
  - Gangguan yang berkorelasi (hujan → semua truk telat) harus disampel bersama, bukan independen.
- **Effort:** 3–4 hari (penerimaan) + 2–3 hari (AT/filler).

### A13 (tambahan). Risiko lab gagal per farm
- Rate Beta-Binomial per farm (lolos/gagal) → perkiraan kekurangan susu → opsi A/B/C bisa dipicu lebih awal [I1].
- Butuh kolom hasil lab; **belum terverifikasi** ada di dataset.
- Effort 0,5 hari.

### A14 (tambahan). Risiko order digeser/telat
- Dari production orders + reschedule link: rate historis per line × SKU × jam mulai. Classifier hanya bila sinyalnya kuat.
- Jebakan: reschedule adalah kebiasaan manusia, jadi model akan meniru kebiasaan itu.
- Effort 1 hari.

## 3. Lanskap APS/MES komersial: fitur "prediktif" yang diiklankan

| Vendor/produk | Yang diiklankan | Catatan untuk LactIQ |
|---|---|---|
| Tetra Pak PlantMaster | otomasi + MES; "allowing automation to plan the most efficient production schedule"; dashboard Performance Portal; "up to 20% higher OEE" (dasar angka tidak dijelaskan); +1.250 instalasi [S53] | tidak ada klaim AI/prediktif |
| Tetra Pak CIP Optimization | dashboard konsumsi air/energi/kimia + konsentrasi, suhu, flow CIP; studi kasus: −30% biaya operasional, payback 6–12 bulan [S52] | retrospektif, **bukan** prediktif |
| AVEVA Predictive Analytics | predictive maintenance "AI-powered", time-to-failure, anomali "weeks or months" sebelum gagal; no-code [S54] | berbasis sensor aset |
| Siemens Opcenter APS | finite-capacity scheduling, minimasi changeover, prioritas + flag shelf life [S55] | flyer sektor pangan tidak menyebut fitur ML |
| SAP S/4HANA PP/DS | optimizer: minimasi setup time/cost, keterlambatan, pemilihan resource alternatif [S56]; pMRP = **simulasi** material/kapasitas [S57] | "predictive" berarti simulasi, bukan ML |
| AspenTech | Plant Scheduler: batch/kontinu, unloading station, swing tank, product wheel [S59]; halaman F&B: −30% biaya reactive maintenance, −10–20% downtime, +20% throughput [S58] | klaim vendor |

**Kesimpulan:** di pasar, "prediktif" ≈ predictive maintenance berbasis sensor + simulasi kapasitas.
Yang jarang diiklankan: **durasi/ETA berinterval yang dikalibrasi dari log lalu dimasukkan ke solver, ditambah rescheduling minimal-change.** Ini celah diferensiasi LactIQ.

## 4. Angka dampak (dengan jenis sumber)

| Angka | Konteks | Jenis |
|---|---|---|
| CIP sterilizer 37,5% waktu, lebih besar dari waktu sterilizing (34,6%) | riwayat mitra | internal [I3] |
| MAE tiba 61 → 30 menit (H-1) → 14 menit (setelah Berangkat) | backtest 25–31 Okt | internal [I1] |
| CIP penuh 70–90 menit; AIC 30 menit | handbook UHT | vendor first-party [S41] |
| 5 hari tanpa interval cleaning: hemat ±17 kWh, 130 kg uap, 11 m³ air (vs cleaning tiap 36 jam) | proyek EU ENREMILK | laporan proyek EU [S46] |
| Reuse air: −33% air bersih, −85% air limbah | pabrik susu skala besar | peer-reviewed; angka dari abstrak (**full text belum dibaca**) [S47] |
| Air 1,3–2,5 L/kg susu (pabrik efisien) → 0,8–1,0 L/kg (best practice); energi 0,5–1,2 → 0,3 MJ/kg; susu terbuang s.d. 3–4% | panduan cleaner production susu | UNEP [S48] |
| −30% biaya operasional, payback 6–12 bulan | dashboard CIP, produsen fermented milk | vendor [S52] |
| "up to 20% higher OEE" | otomasi | vendor, dasar tidak jelas [S53] |
| −30% reactive maintenance, −10–20% downtime, +20% throughput | F&B | vendor [S58] |
| Inventory turnover +73%, efisiensi operasional +8% (AI order scheduling & vehicle dispatching, perusahaan susu) | WEF | **belum terverifikasi** (halaman memblokir fetch) [S60] |
| Kecepatan −1% (hujan ringan) s.d. −14% (hujan lebat) di jalan 2 lajur | Malaysia | peer-reviewed, abstrak [S87] |

**Konversi KPI keberlanjutan.** Jadikan parameter di Pengaturan, karena tiap pabrik berbeda:
- Air/uap/listrik: menit CIP yang dihemat × konsumsi per menit CIP dari meter pabrik.
- CO₂ dari uap: energi bahan bakar × 56.100 kg CO₂/TJ untuk gas alam (default IPCC) [S51].
- Faktor emisi listrik grid Jawa-Bali: ambil dari publikasi ESDM (**belum terverifikasi**; angka resmi terbaru tidak ditemukan).
- Angka air/energi **per siklus CIP** yang bisa dipercaya tidak ditemukan di sumber publik. Ukur dari meter pabrik.

## 5. Explainability & human-in-the-loop

- **Model yang mudah dibaca lebih baik daripada black box yang dijelaskan belakangan**, untuk keputusan berisiko tinggi [S61].
  - ETA/kecepatan: tabel kuantil per farm × jam, atau EBM (model glassbox) [S63].
  - SHAP hanya bila memakai GBM [S62].
- **Tampilkan rentang + bukti kalibrasinya.** Contoh: "Tiba 07.05 (06.40–07.40) · rentang ini benar untuk 8 dari 10 truk bulan lalu". Angka dari engine/backtest; LLM hanya merangkai kalimat.
- **Beri kendali kecil.** Orang lebih mau memakai algoritme yang tidak sempurna bila boleh memodifikasinya sedikit, dan hasil mereka membaik [S64]. Jadi pertahankan dialog Setujui + kanvas seret, dan simpan alasan override sebagai label.
- **Kurangi beban dan libatkan operator.** Dalam eksperimen lapangan, pekerja tidak mengikuti algoritme. Memasukkan prakiraan pekerja ke algoritme sedikit menaikkan kepatuhan, dan beban kerja tambahan jadi alasan utama ketidakpatuhan [S65].
- **Ukur adopsi:** rasio usulan yang disetujui tanpa diubah, jumlah override per minggu, alasan override terbanyak.

## 6. Data publik (Part B)

Skor relevansi 1–5 = nilai nyata untuk model/keputusan LactIQ, bukan dekorasi.

| Data | Isi & resolusi | Lisensi / akses | Join ke data pabrik | Model / keputusan | Skor |
|---|---|---|---|---|---|
| Open-Meteo Historical Weather | ERA5 0,25° dan ERA5-Land 0,1° (delay ±5 hari), IFS 9 km sejak 2017; per jam [S70] | data CC BY 4.0, wajib atribusi [S69]; API gratis **hanya non-komersial**: 600/menit, 5.000/jam, 10.000/hari, 300.000/bulan; komersial → paket berbayar [S68]; kode AGPLv3, bisa self-host via Docker [S72]; endpoint `archive-api.open-meteo.com/v1/archive`, tanpa key | lat/lon farm, titik rute, pabrik × jam; hujan diagregasi selama jendela berangkat→tiba | A1 (fitur hujan), A3 (THI) | 3 |
| Open-Meteo Historical Forecast | arsip forecast sejak ±2022 [S71] | sama | sama | latih dengan **forecast yang tersedia saat itu**, supaya model tidak "tahu" cuaca aktual | 3 |
| BMKG prakiraan cuaca | 3 hari, per 3 jam, tingkat desa (adm4), update 2×/hari, 60 req/menit/IP [S74] | wajib mencantumkan BMKG sebagai sumber [S74]; data historis stasiun lewat Data Online (registrasi; ketentuan **belum terverifikasi**) [S75] | kode adm4 desa farm & pabrik | A1 live; sumber resmi yang dipercaya operator | 3 |
| NASA POWER | harian/per jam; meteorologi MERRA-2 0,5°×0,625°; presipitasi IMERG 0,1° [S73] | tanpa autentikasi, CC BY 4.0, latensi 2–7 hari [S73] | lat/lon | cadangan / cek silang | 2 |
| THI (literatur) | THI < 72 nyaman, 72–79 stres ringan [S24]; susu turun ±0,2 kg/unit THI (Ravagnolo) s.d. ±0,9 kg (Bohmanova; di iklim lembap, indeks berbobot kelembapan paling cocok) [S25]; dataran tinggi Lembang THI ±62 vs dataran rendah 77–84 [S24] | jurnal | THI harian dari Open-Meteo di koordinat farm | A3 (fitur opsional), narasi pitch | 2 |
| `holidays` 0.109 | libur ID + cuti bersama (kategori government) s.d. 2027; tanggal Islam resmi s.d. 2027, sesudahnya bertanda "estimated" [S77] | MIT, offline | tanggal | A1/A3/A14; kalender rencana | 4 |
| SKB pembatasan angkutan barang | Lebaran 2026: 13 Mar 12.00 – 29 Mar 24.00; kena: sumbu ≥3, kereta tempelan/gandengan; dikecualikan antara lain barang pokok dengan surat muatan [S78][S79]; "susu" disebut di daftar barang pokok (media; **belum terverifikasi** dari teks SKB) [S81]; SKB Nataru 2026/27 belum final per pertengahan Nov 2026 (sumber sekunder) [S82]; contoh periode Nataru 2025/26 [S80] | dokumen pemerintah; tabel manual | tanggal × tipe truk (jumlah sumbu **perlu ditanyakan**) | aturan buffer ETA, bukan fitur terlatih | 2 |
| OSM + OSRM/Valhalla | ekstrak Jawa 858 MB, ODbL [S85]; server demo OSRM tanpa jaminan dan melarang pemakaian berlebihan [S83]; Valhalla alternatif self-host [S84] | ODbL; self-host | rute farm→pabrik | prior waktu tempuh untuk farm baru; koordinat farm tetap di server pabrik | 2 |
| Bukti hujan → kecepatan | Jakarta: intensitas hujan signifikan menurunkan kecepatan [S86]; Malaysia −1% s.d. −14% [S87] | jurnal | — | prior pelebaran interval ETA saat hujan lebat diprakirakan | 3 |
| BPS produksi susu segar per provinsi | tahunan; 2023: nasional 837.223 t, Jatim 456.343 t [S88][S89] | publik | tidak bisa (tahunan) | konteks pitch | 1 |
| USDA FAS GAIN ID2025-0044 | 2025: 722.883 t; proyeksi 2026: 815.000 t (+12,6%); ±70% dari peternak rakyat (63 koperasi); MBG: susu tidak wajib, min 20% susu segar domestik [S90] | dokumen publik pemerintah AS | — | konteks pasokan/permintaan | 2 |
| MBG 80% susu lokal mulai 1 Nov 2026 | kebijakan; sumber media, dokumen BGN tidak ditemukan [S92] | — | — | risiko persaingan susu mentah (patahan struktural di A3) | 2 |
| FAOSTAT | tahunan per negara [S91] | CC BY 4.0; tidak boleh untuk promosi perusahaan [S91] | — | konteks | 1 |
| Tarif PLN (Permen ESDM 7/2024) | I-3/TM: WBP = K × Rp1.035,78/kWh, LWBP = Rp1.035,78; I-4/TT: Rp996,74 **tanpa beda WBP/LWBP**; K = 1,4–2, ditetapkan PLN [S93]; jam WBP 18.00–22.00 (prospektus PLN) atau 17.00–22.00 (artikel ESDM) [S94] | regulasi publik | jam × kWh aset | KPI "kWh di jam WBP" / soft objective; nilainya kecil bila panas CIP dari uap atau tarif pabrik I-4 | 2 |
| Benchmark air/energi/CO₂ CIP | UNEP [S48], Tetra Pak [S41], ENREMILK [S46], IPCC [S51] | publik | menit CIP & meter pabrik | KPI keberlanjutan (liter, kWh, kg CO₂) | 3 |
| Zenodo OEE + downtime (heavy clay) | data nyata (Evocon), Sep–Des 2025, alasan stop + teks operator berbahasa Yunani [S38] | CC BY 4.0 | — | hanya untuk menguji pipeline OEE/teks | 2 |
| Dataset fouling | tidak ada dataset UHT terbuka; HZDR (impedansi, akses dibatasi) [S50]; Kaggle shell-and-tube sintetis (minyak, Kern–Seaton) [S49] | campuran | — | hanya untuk tes kode A6 | 1 |
| Benchmark penjadwalan susu | lini yogurt (MILP berbasis keluarga produk) [S20]; review aplikasi industri [S21] | paper | — | validasi formulasi, bukan data | 2 |
| Kaggle "milk quality" | tidak diperiksa mendalam | — | tidak ada | tidak relevan untuk PPIC | 0–1 |

**Catatan kunci:**
- **Riwayat Mei–Okt 2026 = musim kemarau.** BMKG memprakirakan awal musim hujan 2026/27 datang bertahap Nov–Des dan lebih lambat dari normal [S76].
  Akibatnya efek hujan → telat **hampir pasti tidak bisa dipelajari** dari riwayat ini, bahkan bila datanya asli.
  Pakai prior literatur [S86][S87] sebagai aturan pelebaran interval, lalu pelajari koefisiennya setelah satu musim hujan.
- **Hari libur di riwayat cuma ±10:** 1, 14–15, 27–28, 31 Mei; 1 dan 16 Jun; 17 dan 25 Agu 2026 (dihitung dengan `holidays` 0.109 [S77]). Lebaran dan Nataru tidak termasuk.
  Horizon demo November 2026 juga tanpa libur nasional, jadi Nataru (24–25 Des 2026, 1 Jan 2027) adalah uji pertamanya.
- **Efek Ramadan/Lebaran pada permintaan:** sumber primer tidak ditemukan (**belum terverifikasi**). Plan mingguan mitra sudah memuatnya.
- **Privasi:** kirim koordinat ke API eksternal hanya di level desa/titik rute. Kalau aturan "data tidak keluar server pabrik" diberlakukan ketat, self-host Open-Meteo/OSRM.

## 7. Apakah datanya sintetis? Uji 1 jam + cara memposisikan fitur eksternal

1. **Korelasi hujan–telat.** Tarik hujan per jam (Open-Meteo archive) di farm, rute, dan pabrik. Hitung Spearman antara total hujan selama perjalanan dan `telat` per truk, lalu uji permutasi (1.000 acakan). Catatan: daya ujinya rendah di musim kemarau.
2. **Autokorelasi pasokan.** Hitung ACF lag-1 volume harian per farm. Produksi susu nyata berubah halus antar hari (karena itu model autoregresif unggul [S22][S23]). ACF ≈ 0 berarti kemungkinan derau i.i.d.
3. **Sidik jari generator:**
   - durasi identik (Machine Stop selalu 11 menit [I2]);
   - offset telat per farm hampir sama (62/63/61 [I1]);
   - kerusakan merata sempurna antar jam [I2];
   - Weibull ρ nyaris tepat 1 [S30].
4. **Ablation.** Jalankan model A1 dengan dan tanpa fitur cuaca/libur pada backtest yang sama.

Bila hasilnya "tidak ada sinyal", **jangan klaim akurasi naik.** Posisikan sebagai *production-ready connector*: pipeline, backtest harness, dan ablation sudah siap.
Contoh kalimat pitch: "Pada dataset hackathon kontribusi cuaca = 0, sesuai dugaan data sintetis. Di jalan nyata, literatur mencatat kecepatan turun hingga ±14% saat hujan lebat [S87]. LactIQ akan mengukurnya otomatis setelah musim hujan pertama."
Kejujuran ini menaikkan kredibilitas di depan juri dan mitra.

```python
from scipy.stats import spearmanr
rho = spearmanr(trips.rain_mm, trips.delay_min)[0]
null = [spearmanr(np.random.permutation(trips.rain_mm), trips.delay_min)[0] for _ in range(1000)]
p = np.mean(np.abs(null) >= abs(rho))
```

## 8. Rekomendasi berperingkat (nilai × demo × kelayakan)

1. **Interval ETA + susu siap (A1+A2, skor 125).**
   - Paling dekat dengan masalah mitra (penerimaan); baseline dan backtest sudah ada [I1].
   - Kalibrasi conformal memberi kalimat yang bisa dibuktikan: "rentang 80% benar untuk 8 dari 10 truk".
   - Masuk CP-SAT sebagai jendela robust (§1.2).
2. **Kalibrasi parameter dari log (A5, skor 100).**
   - Murah dan langsung memperbaiki kelayakan jadwal.
   - Tunjukkan dari backtest: "rencana dengan kecepatan nameplate meleset X jam; dengan kecepatan riil meleset Y jam".
3. **Monte Carlo SimPy (A12+A7, skor 75).** Usulan jadwal berubah jadi pilihan dengan risiko terukur. Demo what-if paling kuat.
4. **Process mining (A10, skor 48).** Visualnya kuat dan menemukan sumber "waiting material/transfer". Dikerjakan offline.
5. **Bukti downtime + distribusi durasi + Pareto teks (A4, skor 45).** Keputusan "tanpa ML" jadi temuan statistik yang bisa dipertahankan di depan juri.

**Roadmap pitch:** A6 (kerak + AIC) dengan angka what-if kapasitas dari CP-SAT; A3 setelah ada data musim hujan.

**Rencana 2 minggu (±2 orang):**

| Hari | Pekerjaan |
|---|---|
| 1–2 | A5 |
| 2–4 | A1/A2 + backtest |
| 4–5 | wiring jendela robust + hint + penalti deviasi |
| 6–9 | simulasi SimPy penerimaan + skor risiko di dialog usulan |
| 9–10 | peta proses + bukti downtime |
| sisa | connector kalender/cuaca + materi pitch |

## 9. Stack minimal (PyPI JSON API, 26 Nov 2026 [S95])

| Library | Versi | Lisensi | Dipakai untuk | URL |
|---|---|---|---|---|
| scikit-learn | 1.9.1 | BSD-3 | GBM kuantil (pinball), TF-IDF + LogReg, IsolationForest | https://scikit-learn.org/stable/ |
| numpy / scipy | 2.5.5 / 1.18.1 | BSD | conformal 10 baris, uji KS/permutasi | https://numpy.org · https://scipy.org |
| pandas | 3.1.1 | BSD-3 | olah log | https://pandas.pydata.org |
| mapie | 1.6.0 | BSD-3 | pembanding CQR/split conformal, uji exchangeability | https://mapie.readthedocs.io |
| lifelines | 0.30.3 | MIT | Kaplan–Meier, Weibull | https://lifelines.readthedocs.io |
| simpy | 4.1.2 | MIT | simulasi diskrit | https://simpy.readthedocs.io |
| pm4py | 2.7.23.15 | AGPL-3.0+ | process mining (offline) | https://processintelligence.solutions/pm4py |
| holidays | 0.109 | MIT | libur + cuti bersama | https://holidays.readthedocs.io |
| ortools | 9.15.6755 | Apache-2.0 | sudah dipakai | https://developers.google.com/optimization |
| httpx | sudah ikut `fastapi[standard]` | BSD-3 | memanggil Open-Meteo/BMKG | https://www.python-httpx.org |

- **Opsional, hanya bila perlu:** crepes 0.9.1 (BSD-3; Mondrian + predictive system) [S7], lightgbm 4.7.0 [S9], statsforecast 2.1.1 [S67], shap 0.54.1 [S62], interpret 0.7.8 (EBM) [S63], pyod 3.6.9 [S37].
- **Hindari** `openmeteo-requests` + `retry-requests` (GPLv3); httpx sudah cukup.
- scikit-survival (GPL-3.0) [S31] tidak perlu; lifelines sudah cukup.
- numpy 2.5, scipy 1.18, shap 0.54, dan xgboost 3.4 butuh Python ≥3.12. Backend sudah 3.12.

## 10. Belum terverifikasi / tanyakan ke mitra

1. Apakah sterilizer mitra punya mode **AIC** dan batas run time yang tervalidasi? CIP sekarang dipicu waktu atau kondisi?
2. Berapa jumlah sumbu truk tangki susu (kena SKB sumbu ≥3 atau tidak)? Apakah "susu" masuk barang pokok di teks resmi SKB?
3. Golongan tarif PLN pabrik (I-3 vs I-4), nilai K, dan jam WBP setempat. Panas CIP dari uap (gas) atau listrik?
4. Koordinat farm (desa/adm4) untuk cuaca dan rute. Boleh dikirim keluar server?
5. Apakah data truk punya kolom hasil lab (lolos/gagal + alasan)?
6. Meter air/uap/listrik per CIP (untuk KPI keberlanjutan), dan faktor emisi grid resmi ESDM terbaru.
7. Teks resmi BGN soal 80% susu lokal untuk MBG.
8. Apakah ISO 22400-2 memuat KPI "OEE index"? Halaman ISO tidak bisa diambil, jadi belum dicek langsung.
9. Klaim vendor dan angka WEF di §3–4 belum diaudit secara independen.

## Sumber

**Internal**
- [I1] `docs/cases/case1-receiving.md` (ETA, durasi penerimaan, backtest 25–31 Okt)
- [I2] `docs/cases/case2-jadwal-produksi.md` (§5 downtime tanpa ML)
- [I3] `docs/cases/case2-deteksi-kerak.md` (rencana deteksi kerak, CIP 37,5%)
- [I4] `docs/cases/case2-model-cpsat.md` (hint, durasi = pack ÷ kecepatan)

**Prediksi & ketidakpastian**
- [S1] van der Spoel, Amrit, van Hillegersberg (2017). Predictive analytics for truck arrival time estimation: a field study at a European distribution centre. IJPR 55(17):5062–5078. https://ideas.repec.org/a/taf/tprsxx/v55y2017i17p5062-5078.html
- [S2] Modica, Tappia, Colicchia, Melacini (2024). Integrating arrival time estimation in truck scheduling: an explorative study in grocery retailing. Production & Manufacturing Research 12(1). https://doi.org/10.1080/21693277.2024.2425678
- [S3] Romano, Patterson, Candès (2019). Conformalized Quantile Regression. NeurIPS. https://proceedings.neurips.cc/paper_files/paper/2019/file/5103c3584b063c431bd1268e9b5e76fb-Paper.pdf
- [S4] Gibbs, Candès (2021). Adaptive Conformal Inference Under Distribution Shift. NeurIPS. https://proceedings.neurips.cc/paper/2021/hash/0d441de75945e5acbc865406fc9a2559-Abstract.html
- [S5] Angelopoulos, Bates (2023). Conformal Prediction: A Gentle Introduction. FnT ML 16(4). https://arxiv.org/abs/2107.07511
- [S6] MAPIE v1 release notes (kelas `SplitConformalRegressor`, `ConformalizedQuantileRegressor`, `TimeSeriesRegressor`; tanpa Mondrian khusus) https://github.com/scikit-learn-contrib/MAPIE/blob/master/doc/content/getting-started/v1-release-notes.md · PyPI 1.6.0 (uji exchangeability 2026) https://pypi.org/project/mapie/
- [S7] crepes docs (Mondrian conformal regressors & predictive systems). https://crepes.readthedocs.io/en/latest/
- [S8] scikit-learn `HistGradientBoostingRegressor` (`loss="quantile"` = pinball). https://scikit-learn.org/stable/modules/generated/sklearn.ensemble.HistGradientBoostingRegressor.html
- [S9] LightGBM Parameters (`objective=quantile`). https://lightgbm.readthedocs.io/en/stable/Parameters.html
- [S10] Johnstone, Cox (2021). Conformal uncertainty sets for robust optimization. PMLR 152. https://proceedings.mlr.press/v152/johnstone21a.html

**Optimisasi & penjadwalan**
- [S11] OR-Tools CP-SAT, Model manipulation: Solution hinting. https://github.com/google/or-tools/blob/stable/ortools/sat/docs/model.md
- [S12] OR-Tools `sat_parameters.proto` (`repair_hint`, `hint_conflict_limit`, `fix_variables_to_their_hinted_value`, `debug_crash_on_bad_hint`). https://github.com/google/or-tools/blob/stable/ortools/sat/sat_parameters.proto
- [S13] Elmachtoub, Grigas (2022). Smart "Predict, then Optimize". Management Science 68(1):9–26. https://doi.org/10.1287/mnsc.2020.3922
- [S14] Mandi et al. (2024). Decision-Focused Learning: Foundations, State of the Art, Benchmark and Future Opportunities. JAIR 81. https://www.jair.org/index.php/jair/article/view/15320
- [S15] Bengio, Lodi, Prouvost (2021). Machine learning for combinatorial optimization: a methodological tour d'horizon. EJOR 290(2):405–421. https://doi.org/10.1016/j.ejor.2020.07.063
- [S16] Mitzenmacher, Vassilvitskii (2020). Algorithms with Predictions. https://arxiv.org/abs/2006.09123
- [S17] Herroelen, Leus (2005). Project scheduling under uncertainty: Survey and research potentials. EJOR 165(2):289–306. https://doi.org/10.1016/j.ejor.2004.04.002
- [S18] Vieira, Herrmann, Lin (2003). Rescheduling manufacturing systems: a framework of strategies, policies, and methods. J. Scheduling 6(1):39–62. https://doi.org/10.1023/A:1022235519958
- [S19] Sabuncuoglu, Goren (2009). Hedging production schedules against uncertainty ... robustness and stability research. IJCIM 22(2):138–157. https://doi.org/10.1080/09511920802209033
- [S20] Kopanos, Puigjaner, Georgiadis (2010). Optimal production scheduling and lot-sizing in dairy plants: the yogurt production line. Ind. Eng. Chem. Res. 49(2):701–718. https://upcommons.upc.edu/entities/publication/d59bc6d2-e18e-4595-999d-69dc692835aa
- [S21] Georgiadis, Elekidis, Georgiadis (2019). Optimization-Based Scheduling for the Process Industries: From Theory to Real-Life Industrial Applications. Processes 7(7):438. https://doi.org/10.3390/pr7070438

**Pasokan susu, cuaca & sapi**
- [S22] Murphy et al. (2014). Comparison of modelling techniques for milk-production forecasting. J. Dairy Sci. 97(6):3352–3363. https://doi.org/10.3168/jds.2013-7451
- [S23] Zhang, Upton, Shalloo, Shine, Murphy (2020). Effect of introducing weather parameters on the accuracy of milk production forecast models. Information Processing in Agriculture 7(1):120–138. https://doaj.org/article/d92c0c6a12d940629e43858c633a38dd · tesis terkait (maks −4,3% error): https://sword.mtu.ie/engdiss/3
- [S24] Asmarasari et al. (2023). A review of dairy cattle heat stress mitigation in Indonesia. Veterinary World 16(5):1098–1108. https://pmc.ncbi.nlm.nih.gov/articles/PMC10420724/
- [S25] Bohmanova, Misztal, Cole (2007). Temperature-Humidity Indices as Indicators of Milk Production Losses due to Heat Stress. J. Dairy Sci. 90:1947–1956. https://doi.org/10.3168/jds.2006-513 · abstrak: https://aipl.arsusda.gov/publish/jds/2007/abs90_1947.html

**Event log, OEE, downtime**
- [S26] Verenich et al. (2019). Survey and cross-benchmark comparison of remaining time prediction methods in business process monitoring. ACM TIST 10(4). https://arxiv.org/abs/1805.02896
- [S27] Lorenz, Senoner, Sihn, Netland (2021). Using process mining to improve productivity in make-to-stock manufacturing. IJPR 59(16):4869–4880. https://doi.org/10.1080/00207543.2021.1906460
- [S28] PM4Py (OCEL 2.0; lisensi AGPL-3.0-or-later di PyPI). https://processintelligence.solutions/pm4py · https://pypi.org/project/pm4py/
- [S29] OCEL 2.0 standard. https://www.ocel-standard.org/
- [S30] lifelines `WeibullFitter` (bentuk hazard). https://lifelines.readthedocs.io/en/latest/fitters/univariate/WeibullFitter.html
- [S31] scikit-survival (GPL-3.0-or-later). https://scikit-survival.readthedocs.io/en/stable/ · https://pypi.org/project/scikit-survival/
- [S32] Muchiri, Pintelon (2008). Performance measurement using overall equipment effectiveness (OEE). IJPR 46(13):3517–3535. https://doi.org/10.1080/00207540601142645
- [S33] ISO 22400-2:2014, KPIs for manufacturing operations management, Part 2: Definitions. https://www.iso.org/standard/54497.html
- [S34] Brundage et al. (2021). Technical language processing: Unlocking maintenance knowledge. Manufacturing Letters 27:42–46. https://doi.org/10.1016/j.mfglet.2020.11.001
- [S35] Using anomaly detection to support classification of fast running (packaging) processes (2019). https://arxiv.org/abs/1906.02473
- [S36] scikit-learn `IsolationForest`. https://scikit-learn.org/stable/modules/generated/sklearn.ensemble.IsolationForest.html
- [S37] PyOD docs. https://pyod.readthedocs.io/en/latest/
- [S38] Ntoas (2025). Overall Equipment Effectiveness and Downtime datasets in Heavy Clay production line. Zenodo, CC BY 4.0. https://zenodo.org/records/17855209

**Simulasi**
- [S39] Koulouris, Misailidis, Petrides (2021). Applications of process and digital twin models for production simulation and scheduling in the manufacturing of food ingredients and products. Food and Bioproducts Processing 126:317–333. https://doi.org/10.1016/j.fbp.2021.01.016
- [S40] SimPy docs. https://simpy.readthedocs.io/en/latest/

**Fouling, CIP & keberlanjutan**
- [S41] Tetra Pak Dairy Processing Handbook, bab Long-life dairy products (CIP 70–90 menit, AIC 30 menit, mutu susu untuk UHT). https://dairyprocessinghandbook.tetrapak.com/chapter/long-life-dairy-products
- [S42] Tarapata et al. (2025). Approaches for measuring and predicting fouling during thermal processing of dairy solutions. CRFSFS 24(4):e70209. https://doi.org/10.1111/1541-4337.70209
- [S43] Georgiadis, Papageorgiou, Macchietto (2000). Optimal Cleaning Policies in Heat Exchanger Networks under Rapid Fouling. Ind. Eng. Chem. Res. 39(2):441–454. https://doi.org/10.1021/ie990166c
- [S44] Lam (2023). Fouling modelling in a UHT unit based on plant data. MSc thesis, Lund University (bukan peer-reviewed). https://lup.lub.lu.se/student-papers/search/publication/9138860
- [S45] Simeone, Woolley, Escrig, Watson (2020). Intelligent Industrial Cleaning: A Multi-Sensor Approach Utilising Machine Learning-Based Regression. Sensors 20(13):3642. https://pmc.ncbi.nlm.nih.gov/articles/PMC7374345
- [S46] ENREMILK (EU FP7, 613968), reporting. https://cordis.europa.eu/project/id/613968/reporting
- [S47] Buabeng-Baidoo et al. (2017). Study of water reuse opportunities in a large-scale milk processing plant through process integration. ChERD 121:81–91. https://doi.org/10.1016/j.cherd.2017.02.031
- [S48] UNEP / COWI. Cleaner Production Assessment in Dairy Processing. https://digitallibrary.un.org/record/441720
- [S49] Kaggle: Synthetic Shell-and-Tube Heat Exchanger Fouling. https://www.kaggle.com/datasets/webjdi/synthetic-shell-and-tube-heat-exchanger-fouling
- [S50] RODARE/HZDR fouling dataset (akses dibatasi). https://rodare.hzdr.de/record/3101
- [S51] IPCC (2006). Guidelines Vol. 2, Ch. 2 Stationary Combustion (gas alam 56.100 kg CO₂/TJ). https://www.ipcc-nggip.iges.or.jp/public/2006gl/pdf/2_Volume2/V2_2_Ch2_Stationary_Combustion.pdf

**Vendor & dampak**
- [S52] Tetra Pak, Optimised CIP operations (studi kasus). https://www.tetrapak.com/en-gb/insights/cases-articles/optimised-cip-operations
- [S53] Tetra Pak PlantMaster. https://www.tetrapak.com/pl-pl/solutions/automation/plantmaster
- [S54] AVEVA Predictive Analytics. https://www.aveva.com/en/products/predictive-analytics/
- [S55] Siemens Opcenter APS, Applications in the food sector (flyer). https://www.plm.automation.siemens.com/media/global/de/Siemens%20SW%20Opcenter%20APS%20food%20sector%20flyer_tcm53-96966.pdf
- [S56] SAP Learning, Exploring the Usage of Optimization in SAP S/4HANA PP/DS. https://learning.sap.com/courses/exploring-advanced-production-planning-with-sap-s-4hana-pp-ds/exploring-the-usage-of-optimization-in-sap-s-4hana-pp-ds
- [S57] SAP Learning, Introducing Predictive MRP (pMRP). https://learning.sap.com/courses/exploring-production-planning-in-sap-s-4hana/introducing-predictive-mrp-pmrp-
- [S58] AspenTech, Food & Beverage. https://solutions.aspentech.com/en/industries/food-and-beverage
- [S59] AspenTech, Aspen Plant Scheduler. https://www.aspentech.com/en/products/msc/aspen-plant-scheduler
- [S60] WEF (2024). How AI is transforming the factory floor. https://www.weforum.org/stories/2024/10/ai-transforming-factory-floor-artificial-intelligence/ (**belum terverifikasi langsung**)

**Explainability & adopsi**
- [S61] Rudin (2019). Stop explaining black box machine learning models for high stakes decisions and use interpretable models instead. Nature Machine Intelligence 1:206–215. https://www.nature.com/articles/s42256-019-0048-x
- [S62] Lundberg, Lee (2017). A Unified Approach to Interpreting Model Predictions. https://arxiv.org/abs/1705.07874 · docs https://shap.readthedocs.io/en/latest/
- [S63] Nori et al. (2019). InterpretML. https://arxiv.org/abs/1909.09223 · EBM docs https://interpret.ml/docs/ebm.html
- [S64] Dietvorst, Simmons, Massey (2018). Overcoming Algorithm Aversion. Management Science 64(3):1155–1170. https://doi.org/10.1287/mnsc.2016.2643
- [S65] Kawaguchi (2021). When Will Workers Follow an Algorithm? Management Science 67(3):1670–1695. https://doi.org/10.1287/mnsc.2020.3599
- [S66] Wickramasuriya, Athanasopoulos, Hyndman (2019). Optimal Forecast Reconciliation ... Trace Minimization. JASA 114(526):804–819. https://doi.org/10.1080/01621459.2018.1448825
- [S67] Nixtla hierarchicalforecast / statsforecast docs. https://nixtlaverse.nixtla.io/hierarchicalforecast/index.html · https://nixtlaverse.nixtla.io/statsforecast/index.html

**Data publik**
- [S68] Open-Meteo Terms. https://open-meteo.com/en/terms
- [S69] Open-Meteo Licence. https://open-meteo.com/en/licence
- [S70] Open-Meteo Historical Weather API. https://open-meteo.com/en/docs/historical-weather-api
- [S71] Open-Meteo Historical Forecast API. https://open-meteo.com/en/docs/historical-forecast-api
- [S72] Open-Meteo README (AGPLv3, self-host). https://github.com/open-meteo/open-meteo
- [S73] NASA POWER: https://power.larc.nasa.gov/llms.txt · https://power.larc.nasa.gov/docs/services/api/temporal/daily/ · https://power.larc.nasa.gov/docs/methodology/
- [S74] BMKG Data Terbuka, Prakiraan Cuaca. https://data.bmkg.go.id/prakiraan-cuaca/
- [S75] BMKG Data Online. https://dataonline.bmkg.go.id/
- [S76] InfoPublik: BMKG ungkap prediksi musim hujan 2026/2027 mulai November, puncak Desember. https://infopublik.id/kategori/nasional-sosial-budaya/990317/bmkg-ungkap-prediksi-musim-hujan-2026-2027-mulai-november-puncak-desember
- [S77] holidays docs + source Indonesia: https://holidays.readthedocs.io/en/latest/ · https://github.com/vacanza/holidays/blob/dev/holidays/countries/indonesia.py
- [S78] Setneg (2 Mar 2026). Inilah Pengaturan Lalu Lintas Saat Mudik Lebaran 2026. https://www.setneg.go.id/baca/index/inilah_pengaturan_lalu_lintas_saat_mudik_lebaran_2026
- [S79] Ditjen Hubdat, Pengaturan operasional angkutan barang Lebaran 2026. https://hubdat.dephub.go.id/id/publikasi/kemenhub-korlantas-polri-kemen-pu-atur-operasional-angkutan-barang-pada-masa-angkutan-lebaran-2026/
- [S80] Ditjen Hubdat, Pembatasan angkutan barang Nataru 2025/2026. https://hubdat.dephub.go.id/id/publikasi/pembatasan-operasional-angkutan-barang-kembali-diberlakukan-pada-periode-natal-dan-tahun-baru-20252026/
- [S81] Bisnis.com (9 Mar 2026), daftar barang pokok yang dikecualikan (sekunder). https://ekonomi.bisnis.com/read/20260309/98/1958876/truk-dilarang-melintasi-jalan-tol-dan-arteri-mulai-jumat-133-ini-ketentuannya
- [S82] Auto2000, status SKB Nataru 2026/2027 (sekunder). https://auto2000.co.id/berita-dan-tips/pembatasan-angkutan-barang-nataru-2026
- [S83] OSRM API usage policy. https://github.com/Project-OSRM/osrm-backend/wiki/Api-usage-policy · https://project-osrm.org/
- [S84] Valhalla docs. https://valhalla.github.io/valhalla/
- [S85] Geofabrik, Indonesia extracts (Java 858 MB, ODbL 1.0). https://download.geofabrik.de/asia/indonesia.html
- [S86] Identification and Analysis of Weather-Sensitive Roads Based on Smartphone Sensor Data: A Case Study in Jakarta. Sensors 21(7):2405 (2021). https://pmc.ncbi.nlm.nih.gov/articles/PMC8037289/
- [S87] Studi hujan vs kecepatan, jalan 2 lajur Johor/Terengganu (UTM). https://libmast.utm.my/Record/utm.eprints-53085 · https://journals.utm.my/jurnalteknologi/article/view/3756
- [S88] BPS, Produksi Susu Segar menurut Provinsi. https://www.bps.go.id/id/statistics-table/2/NDkzIzI=/produksi-susu-segar-menurut-provinsi.html
- [S89] Indonesia Baik, Penghasil susu segar di Indonesia (angka BPS 2023). https://indonesiabaik.id/infografis/penghasil-susu-segar-di-indonesia
- [S90] USDA FAS GAIN (21 Nov 2025). Indonesia: Dairy and Products Annual, ID2025-0044. https://apps.fas.usda.gov/newgainapi/api/Report/DownloadReportByFileName?fileName=Dairy%20and%20Products%20Annual_Jakarta_Indonesia_ID2025-0044
- [S91] FAO statistical database terms of use (CC BY 4.0). https://www.fao.org/contact-us/terms/db-terms-of-use/en/ · https://www.fao.org/faostat/en/
- [S92] MBG 80% susu lokal mulai 1 Nov 2026 (media): https://www.jawapos.com/nasional/2610150096/mulai-1-november-80-persen-susu-mbg-wajib-dari-peternak-lokal · https://infopublik.id/kategori/prioritas-nasional-2026/996051/program-mbg-jadi-peluang-besar-gerakkan-ekonomi-petani-dan-peternak-lokal
- [S93] Permen ESDM No. 7 Tahun 2024 (Lampiran IV tarif industri). https://jdih.esdm.go.id/common/dokumen-external/Permen%20ESDM%20Nomor%207%20Tahun%202024.pdf
- [S94] Jam WBP: prospektus PLN (18.00–22.00) https://web.pln.co.id/statics/uploads/2017/10/Prospektus-PUB-II-Tahap-I.pdf · artikel ESDM (17.00–22.00) https://www.esdm.go.id/id/media-center/arsip-berita/pln-berencana-turunkan-tarif-listrik (keduanya dari indeks pencarian; cek tagihan pabrik)
- [S95] PyPI JSON API, versi paket per 26 Nov 2026: `https://pypi.org/pypi/<paket>/json`
