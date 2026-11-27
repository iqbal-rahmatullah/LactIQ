# Kandidat AI per tahap LactIQ

Dicek **27 Nov 2026**. Literatur dan dokumentasi dibaca dari sumber primer: DOI/halaman penerbit, arXiv/PMLR penulis, dokumentasi resmi OR-Tools dan Ollama, kartu model milik pembuatnya di Hugging Face/Ollama, serta versi & lisensi dari PyPI JSON API [K64]. Tiap kandidat lalu dicocokkan dengan data yang benar-benar ada (`kamus-dataset.md`) dan hasil uji E1–E17 (`eksplorasi-model-ai.md`). Tidak ada eksperimen baru ke data mitra, dan semua kata kunci pencarian generik.

> - Berisi angka turunan data mitra yang dikutip dari dokumen internal: **simpan lokal**.
> - `[Kx]` = sumber di bawah; `[Sxx]` = sumber di `ml-landscape.md`; **(belum terverifikasi)** = tidak bisa dicek ke sumber primer.
> - Kandidat lama (E#, A#) cukup dirujuk satu baris; detail hanya untuk kandidat baru **N1–N24**.

**Putusan:** **Coba sekarang** (data cukup) · **Siap metode** (metodenya jelas, butuh data mitra) · **Riset nanti** · **Jangan**.

**Batas data** (kamus §2, E1–E17): tidak ada label lab gagal, sensor sterilizer, GPS, komposisi susu, atau jejak RMT → SFP. Kecepatan filler = nameplate, reject acak, jam rusak tanpa pola (Weibull ≈ 1,1), telat truk acak seragam; riwayat Mei–Okt, 3 farm, ±9.200 truk, 6.624 order. Akibatnya hampir semua kandidat baru berupa **optimasi, simulasi, statistik, atau penjelasan**, bukan prediksi ML baru.

## 1. Ringkasan per tahap

| Tahap | Kandidat | Jenis AI | Status | Putusan |
|---|---|---|---|---|
| 1 Plan | E7 MILP cek kapasitas · E12 peluang plan · E4 susu cukup · E8 urutan FC → rasa | optimasi · simulasi | terbukti E7, E12, E4; E8 = 0 bila kampanye panjang | tetap |
| 1 Plan | **N1** tambah truk vs kurangi target dengan batasan peluang (SAA) | optimasi + simulasi | baru | **Coba sekarang** (versi berbiaya: Siap metode) |
| 2 Receiving | E1 median ETA · E2 jam siap · E3 faktor volume · E5 DES bay · E6 aturan anomali · A1/A2 conformal | ML · statistik · simulasi | terbukti | tetap |
| 2 Receiving | **N2** laju gagal lab per farm/tanker, Beta-Binomial hierarkis (perluasan A13) | statistik | baru | **Siap metode** |
| 2 Receiving | **N3** regresi distribusi jam siap (NGBoost, quantile regression forest) | ML | baru, pembanding E2 | **Coba sekarang** (prioritas rendah) |
| 2 Receiving | **N4** alokasi tangki RMT dengan lookahead | optimasi + simulasi | baru | **Coba sekarang** (simulasi) |
| 3 Processing | belum ada; E16 menggabung RMT + SFP jadi satu stok | — | celah | — |
| 3 Processing | **N5** model tangki SFP + mixing eksplisit | optimasi | baru | **Coba sekarang** |
| 3 Processing | **N6** standardisasi lemak/protein (LP) | optimasi | baru | **Siap metode** |
| 4 Production | E16 CP-SAT + greedy + Monte Carlo · E9 jam filler mulai · E10 risiko telat · E11 jangan prediksi rusak · E14 FoulCast sintetis | optimasi · ML · simulasi | terbukti / siap metode | tetap |
| 4 Production | **N7** simheuristic: pilih jadwal dengan P10 terbaik | optimasi + simulasi | baru | **Coba sekarang** |
| 4 Production | **N8** FoulCast state-space (filter Kalman) + sisa jam jalan berinterval | statistik | baru | **Siap metode** |
| 4 Production | **N9** deteksi titik-ubah (CUSUM, Bayesian online) | statistik | baru | **Siap metode** |
| 4 Production | **N10** LNS dipandu ML untuk CP-SAT | ML + optimasi | baru | **Riset nanti** |
| 4 Production | **N11** physics-informed neural network untuk kerak | ML | baru | **Riset nanti** |
| 5 Hari-H | E17 tunggu vs pindah · freeze + hint + `repair_hint` + penalti deviasi [S11][S12] | optimasi | terbukti | tetap |
| 5 Hari-H | **N12** kebijakan serap vs susun ulang (ambang + match-up) | simulasi + optimasi | baru | **Coba sekarang** |
| 5 Hari-H | **N13** opsi A/B/C yang beragam dari CP-SAT | optimasi | baru | **Coba sekarang** |
| 5 Hari-H | **N14** "kenapa tidak bisa?" lewat assumptions CP-SAT | optimasi | baru | **Coba sekarang** |
| 5 Hari-H | **N15** "kenapa X, bukan Y?" lewat re-solve kontrastif | optimasi | baru | **Coba sekarang** |
| 6 Neraca & recall | E15 rekonsiliasi WLS · A10 process mining · silsilah biner (case1 ④.5) | statistik | terbukti / rencana | tetap |
| 6 Neraca & recall | **N16** dispersi batch sebagai tujuan sekunder | optimasi | baru | **Coba sekarang** (simulasi) |
| 6 Neraca & recall | **N17** silsilah fraksional (porsi tiap truk di tiap order) | simulasi | baru | **Coba sekarang** |
| 7 LLM | tool-calling + structured output + fallback template (`research/platform.md`) | LLM | rencana | tetap |
| 7 LLM | **N18** set uji tool-calling berbahasa Indonesia gaya BFCL + daftar pendek model | LLM | baru | **Coba sekarang** |
| 7 LLM | **N19** pemeriksa "semua angka dari tool" + render slot | LLM + aturan | baru | **Coba sekarang** |
| 7 LLM | **N20** LLM menyusun model optimasi (gaya OptiMUS) | LLM | baru | **Jangan** (di produk) |
| 7 LLM | **N21** Sahabat-AI v1 sebagai model utama | LLM | baru | **Jangan** |
| 8 Lintas | Modul B · validasi E5/E16 ke riwayat · ACI [S4] · RL ditunda (§7.2) · DFL ditolak [S14] | statistik | ada | tetap (RL: Riset nanti, DFL: Jangan) |
| 8 Lintas | **N22** kalibrasi twin ke KPI historis (ABC / method of simulated moments) | simulasi + statistik | baru | **Coba sekarang** |
| 8 Lintas | **N23** analisis sensitivitas global atas asumsi (Morris → Sobol) | simulasi + statistik | baru | **Coba sekarang** |
| 8 Lintas | **N24** deteksi drift parameter (Page-Hinkley, ADWIN, cakupan bergulir) | statistik | baru | **Coba sekarang** (uji sisipan) |

## 2. Tahap 1 · Plan mingguan & cek kapasitas

Sudah ada: E7 (pola riwayat butuh 129% kapasitas), E12 (peluang plan selesai), E4 (peluang susu cukup per skenario gagal lab), E8 (hemat 0 CIP bila kampanye sampai batas AT).

### N1 · Tambah truk vs kurangi target, dengan batasan peluang (SAA)
- **Keputusan:** di H-3, berapa truk tambahan dan berapa pack per SKU dikurangi supaya **peluang susu cukup ≥ 1 − α** (mis. 95%), bukan sekadar cukup di atas kertas (case1 ②).
- **Cara kerja:**
  1. Ambil N skenario dari mesin E4: telat tiba, jam siap (E2), faktor volume (E3), lolos/gagal lab dengan laju p.
  2. Untuk tiap kandidat keputusan (n truk, potongan r per SKU), hitung kekurangan susu di tiap skenario.
  3. *Sample average approximation* (SAA): pilih n dan r termurah dengan porsi skenario kurang ≤ α. Versi mingguan cukup dengan kuantil; versi per jam memakai batas susu E16 per skenario.
  4. Uji keputusan di N′ skenario baru (sampel terpisah) untuk mengukur peluang cukup yang sebenarnya.
- **Kenapa berpotensi:** solusi SAA mendekati solusi asli dan peluang salahnya turun eksponensial terhadap jumlah sampel [K1]; untuk batasan peluang, SAA dengan α sedikit lebih ketat memberi solusi layak dengan peluang tinggi [K2][K3]; di industri susu sudah dipakai untuk pasokan susu yang tidak pasti [K4] dan umur campuran yang tidak pasti [K5].
- **Data:** ada sebaran E1–E3, Future Supply, stok awal. Tidak ada label lab (p jadi skenario 0–5% seperti E4) dan biaya relatif.
- **Uji jujur:** pembanding = aturan sekarang (kekurangan volume rencana ÷ ±27.400 L; potong kemasan 1 L ≤ 10%), lalu aturan + faktor E3. Metrik di skenario uji: peluang cukup nyata vs target, truk diminta, pack dipotong, kekurangan rata-rata (L).
- **Risiko:** sangat tergantung p; total mingguan bisa menyembunyikan kekurangan di jam tertentu (3–4 dari 14 hari pasokan di bawah rata-rata, E4); truk tambahan mungkin tidak bisa datang minggu yang sama.
- **Pustaka:** numpy; highspy 1.16.0 (MIT) atau ortools 9.15 (Apache-2.0) untuk versi MILP. **Sumber:** [K1]–[K5].

## 3. Tahap 2 · Receiving (truk → timbang → sampel → lab → bay → RMT)

Sudah ada: E1 (median per farm, 98% dari batas teoretis), E2 (jam siap, galat −47%), E3, E5, E6, A1/A2 (conformal per farm), A13 (gagasan awal Beta-Binomial).

### N2 · Laju gagal lab per farm/tanker: Beta-Binomial hierarkis (perluasan A13)
- **Keputusan:** peluang gagal lab tiap truk untuk E4/N1, dan peringatan dini "farm/tanker ini berisiko" di H-3.
- **Cara kerja:**
  1. Hitung gagal y dari n truk per farm, per tanker (72), atau per farm × bulan.
  2. Prior Beta(a, b) ditaksir dari semua kelompok (*empirical Bayes*) atau diberi hyperprior (hierarkis penuh).
  3. Posterior = Beta(a + y, b + n − y): kelompok kecil ditarik ke rata-rata, kelompok besar memakai datanya sendiri.
  4. Keluaran: P(laju > 3%) dan sebaran prediktif untuk Monte Carlo, diperbarui tiap minggu tanpa latih ulang.
- **Kenapa berpotensi:** penaksir *shrinkage* mengalahkan rata-rata per kelompok saat data per kelompok sedikit [K6]; contoh baku Beta-Binomial hierarkis ada di BDA3 bab 5 [K7].
- **Data:** butuh hasil lab lolos/gagal + alasan per truk; **tidak ada** (semua `completed`; sudah ditanyakan §6.3 no. 11). Dengan 3 farm, pooling antar-farm lemah; pooling antar-tanker lebih berguna.
- **Uji jujur:** pembanding = laju gabungan dan laju mentah per farm. Metrik: log-loss/Brier di bulan uji, kalibrasi peluang, dampak ke peluang cukup E4.
- **Risiko:** kejadian langka → interval lebar; gagal lab bisa berpola waktu (musim), bukan sekadar beda farm.
- **Pustaka:** scipy.stats (sudah ada); PyMC 6.4.0 (Apache-2.0) hanya bila perlu hyperprior penuh. **Sumber:** [K6][K7].

### N3 · Regresi distribusi jam susu siap (NGBoost, quantile regression forest)
- **Keputusan:** sama dengan E2, ditambah sampel **bersyarat** (per kondisi antre) untuk Monte Carlo E4/E12/E16, menggantikan sebaran marginal.
- **Cara kerja:**
  1. Fitur sama dengan E2 hibrida: farm, jam tiba, truk 2 jam terakhir, status antre, hasil simulasi.
  2. NGBoost (keluaran parameter distribusi, mis. log-normal) atau quantile regression forest (kuantil bersyarat tanpa asumsi bentuk).
  3. Koreksi conformal (CQR [S3]), lalu sampel dikirim ke twin.
- **Kenapa berpotensi:** NGBoost memberi distribusi prediktif penuh lewat boosting [K8]; QRF menaksir seluruh distribusi bersyarat secara non-parametrik dan konsisten [K9]; CRPS adalah skor *proper* untuk membandingkan distribusi [K10].
- **Data:** cukup (riwayat receiving; latih Mei–Sep, uji Okt).
- **Uji jujur:** pembanding = E2 hibrida (meleset 14,3 mnt, cakupan 82%, lebar 48 mnt) dan simulasi antre saja. Metrik: CRPS (≈ rata-rata pinball loss banyak kuantil), cakupan 80% per farm × jam tiba (cakupan bersyarat), lebar.
- **Risiko:** E2 menunjukkan penyebabnya mekanis (antre bay), jadi kemenangan kemungkinan tipis; ekor antre 0–180 mnt sulit dibentuk.
- **Pustaka:** ngboost 0.6.1 (Apache-2.0), quantile-forest 1.5.0 (Apache-2.0), atau tetap scikit-learn. **Sumber:** [K8][K9][K10][S3].

### N4 · Alokasi tangki RMT dengan lookahead
- **Keputusan:** truk yang lolos lab masuk RMT mana, tangki mana ditarik dulu, dan kapan CIP RMT.
- **Cara kerja:**
  1. Keadaan: isi, umur (ikut susu tertua), status CIP tiap RMT; truk yang akan tiba (interval E2); tarikan ke SFP dari jadwal E16.
  2. Untuk tiap pilihan tangki, simulasikan H jam ke depan beberapa kali dengan aturan dasar (*rollout*).
  3. Pilih biaya harapan terkecil: susu lewat batas simpan + menit truk menunggu tangki + jumlah CIP (+ dispersi, N16).
- **Kenapa berpotensi:** kerangka Powell membedakan kebijakan berbasis aturan dan kebijakan *lookahead*; lookahead berguna bila kedatangan ke depan sebagian diketahui [K11]. Model susu multistage dengan aliran antar-tangki dan batas simpan [K12].
- **Data:** cukup untuk simulasi (RMT 60–80 ribu L, simpan 10–12 jam, CIP 75 mnt; Future Supply; E2). **Tidak bisa divalidasi ke riwayat** (RMT hanya punya baris kerusakan).
- **Uji jujur:** pembanding = aturan sekarang (isi tangki muda, tarik tertua; case1 ④.2). Metrik: liter lewat batas simpan, menit truk menunggu tangki, CIP RMT, umur saat dipakai; di minggu normal **dan** gangguan E17 (ST rusak 48 jam).
- **Risiko:** di November normal (32 truk/hari) nilainya bisa 0; aturan sekarang sudah masuk akal.
- **Pustaka:** simpy 4.1.2 (MIT), numpy. **Sumber:** [K11][K12].

## 4. Tahap 3 · Processing (RMT → thermizer → separator → SFP → mixing)

Sudah ada: belum ada model khusus. E16 memakai stok gabungan RMT + SFP (±810 ribu L); log TH/SEP/MIX hanya berisi kerusakan (kamus §2.6).

### N5 · Model tangki SFP + mixing eksplisit (tahap 2 dekomposisi)
- **Keputusan:** SFP mana diisi cairan apa dan kapan, kapan CIP SFP (`CIP_EMPTY`), dan apakah thermizer, separator, dan mixing sanggup menyuplai kampanye E16.
- **Cara kerja:**
  1. Input: kampanye E16 (cairan, jam mulai, volume, laju ST), stok awal 28 tangki, master (15 SFP 30–50 ribu L, simpan 14–18 jam, CIP 80 mnt; TH 25–33 ribu L/jam; separator 24 ribu L/jam; MIX/PREMIX simpan 8 jam).
  2. CP-SAT: isi/kosong tiap SFP sebagai interval opsional; `add_reservoir_constraint` per tangki; satu cairan per tangki; `add_no_overlap` per TH/SEP/MIX; jalur rasa SFP → PREMIX → MIX → SFP.
  3. Keluaran: rencana SFP + CIP, atau daftar kampanye yang tidak bisa disuplai sebagai umpan balik ke E16 (geser/kecilkan).
- **Kenapa berpotensi:** model susu multistage dengan tangki antara, batas simpan, dan kekekalan aliran antar-tangki [K12]; mengoptimasi semua tahap sekaligus menaikkan kapasitas pabrik pangan semikontinu [K13]; CP efektif untuk pabrik pangan skala besar dibanding MILP [K14]; contoh lain: pemrosesan susu multistage [K15], lini kemasan yogurt [K16], perencanaan + penjadwalan susu terintegrasi [K17], lini yogurt [S20].
- **Data:** cukup untuk model dan validasi pola: master + log `02` SFP (Storage Filled, Holding, CIP; simpan maks 6,6 jam vs batas 14–18). Tidak ada log TH/SEP/MIX dan jejak RMT → SFP.
- **Uji jujur:** pembanding = E16 dengan stok gabungan. Metrik: berapa kampanye E16 yang **tidak layak di level tangki**, jumlah CIP SFP, jam tunda, nol pelanggaran di pemeriksa batasan independen.
- **Risiko:** model membesar (tetap dekomposisi: E16 dulu, N5 sesudahnya); laju TH/SEP dan aturan mixing belum dikonfirmasi; aliran rasa yang memutar menambah kerumitan.
- **Pustaka:** ortools 9.15 (Apache-2.0). **Sumber:** [K12]–[K17][S20].

### N6 · Standardisasi lemak/protein (LP)
- **Keputusan:** alokasi susu, krim, dan skim ke produk (FC, Skim, WC) supaya kadar lemak tercapai dan surplus krim terkendali.
- **Cara kerja:** variabel liter per sumber (RMT, krim, skim) ke tiap produk → LP: minimalkan sisa krim/biaya dengan Σ liter × kadar = target × volume per produk dan kapasitas separator → rencana standardisasi + surplus krim.
- **Kenapa berpotensi:** standardisasi lemak dan protein in-line adalah praktik baku [K18]; LP untuk alokasi komponen susu sudah dipakai di pabrik keju [K19].
- **Data:** butuh kadar lemak/protein per truk/tangki dan resep WC; **tidak ada**.
- **Uji jujur:** pembanding = standardisasi in-line yang sudah berjalan. Metrik: surplus krim, liter susu per liter produk.
- **Risiko:** keputusan ini milik kontrol proses, bukan PPIC; nilainya lebih besar untuk Yogurt & Cheese Plant (R2 slide I3).
- **Pustaka:** highspy 1.16.0 (MIT) atau `scipy.optimize.linprog`. **Sumber:** [K18][K19].

## 5. Tahap 4 · Production (sterilizer → aseptic tank → filler, FoulCast)

Sudah ada: E16 (kampanye sampai batas AT; cakupan November 78% → 98%; greedy = CP-SAT dengan bukti batas atas), E9 (jam filler mulai), E10 (risiko telat, opsional), E11 (jangan prediksi kerusakan), E14 (FoulCast sintetis), A12 (SimPy).

### N7 · Simheuristic: pilih jadwal yang tahan gangguan
- **Keputusan:** dari beberapa jadwal yang layak, pakai yang **P10 cakupannya** terbaik, bukan yang nominalnya tertinggi.
- **Cara kerja:**
  1. Buat K kandidat: variasi batas kampanye (4/6/8 jam), cadangan per kampanye, urutan rasa, seed greedy; tiap kandidat diperbaiki CP-SAT.
  2. Uji semua kandidat dengan Monte Carlo E16 (kerusakan E11, overhead riwayat, tunggu hulu) memakai angka acak yang sama.
  3. Pilih menurut P10 cakupan / susu terbuang, lalu ukur ulang di seed baru supaya tidak bias seleksi.
- **Kenapa berpotensi:** *simheuristic* (optimasi + simulasi) menangani masalah kombinatorial stokastik sekaligus memberi ukuran risiko [K20]; dasar statistik memilih lewat rata-rata sampel [K1]; ukuran robustness/stabilitas [S19], penjadwalan proaktif [S17].
- **Data:** cukup.
- **Uji jujur:** pembanding = jadwal deterministik terbaik E16. Metrik di seed uji terpisah: P10/P50 cakupan, susu terbuang, jumlah CIP; minggu normal dan minggu ketat (plan +10%, batas kampanye pendek).
- **Risiko:** E16 punya cadangan ±40% di minggu 1, jadi di minggu normal hasilnya kemungkinan sama; nilainya baru muncul di minggu ketat.
- **Pustaka:** ortools, numpy (sudah ada). **Sumber:** [K20][K1][S17][S19].

### N8 · FoulCast state-space: Rf dengan filter Kalman + sisa jam jalan berinterval
- **Keputusan:** jam CIP/AIC berikutnya per ST **dengan rentang**, dikirim ke E16 sebagai batas jam jalan dinamis (P80, bukan satu titik).
- **Cara kerja:**
  1. Keadaan tersembunyi [Rf, laju kerak]; pengamatan U dihitung dari suhu masuk/keluar dan flow tiap menit.
  2. *Extended Kalman filter* memperbarui keadaan beserta ketidakpastiannya tiap menit.
  3. Lintasan Rf diproyeksikan → peluang melewati batas sebelum jam t (*first-passage*) → jam aman P80. Ambang reaktif E14 tetap jadi pengaman.
- **Kenapa berpotensi:** EKF menaksir parameter kerak dari suhu masuk/keluar dan laju massa, bahkan saat penukar panas transien [K21]; sisa umur berbasis model degradasi dan *stochastic filtering* adalah keluarga metode baku [K22]; review deteksi kerak di industri pangan [K23][S42]; penjadwalan produksi + AIC + CIP di bawah kerak UHT sedang diteliti (preprint, belum peer-review) [K24][S43].
- **Data:** butuh sensor per menit + catatan CIP/uji lapangan (sudah diminta). Sekarang hanya bisa dibandingkan dengan E14 di 1.500 run sintetis yang sama.
- **Uji jujur:** pembanding = 4 kebijakan E14. Metrik: CIP per 100 jam, % run lewat batas, lead time peringatan, cakupan interval sisa jam.
- **Risiko:** data sintetis dibuat dari model fisika yang sama (melingkar), jadi hasilnya **tidak boleh diklaim**; sensor bisa bergeser; batas QA belum ada.
- **Pustaka:** numpy (EKF 2 keadaan, ±30 baris) atau filterpy 2.0.0 (MIT); statsmodels 0.15.0 (BSD-3) untuk state-space linear. **Sumber:** [K21]–[K24][S42]–[S44].

### N9 · Deteksi titik-ubah pada indikator kerak (CUSUM, Bayesian online)
- **Keputusan:** kapan laju kerak berubah (susu "lengket", produk cokelat) atau sensor bermasalah, supaya uji lapangan dilakukan lebih awal.
- **Cara kerja:** residual N8 / kurva Kern–Seaton → CUSUM/Page-Hinkley (rata-rata bergeser) atau *Bayesian online changepoint detection* (posterior "umur run" sejak titik-ubah terakhir) → alert bila peluang titik-ubah > θ; jawaban uji lapangan menjadi label.
- **Kenapa berpotensi:** CUSUM adalah skema inspeksi kontinu klasik [K25]; BOCPD memberi peluang titik-ubah secara online [K26].
- **Data:** butuh sensor; sekarang hanya sintetis.
- **Uji jujur:** pembanding = ambang tetap U/U₀ < 85% (case2-deteksi-kerak). Metrik: keterlambatan deteksi vs alarm palsu (target dokumen ≤ 1 per ST per minggu).
- **Risiko:** penyetelan θ; derau yang tidak stasioner.
- **Pustaka:** numpy (BOCPD ±40 baris); ruptures 1.1.10 (BSD-2) untuk analisis offline; hindari `bayesian-changepoint-detection` (rilis 2019, tanpa lisensi di PyPI). **Sumber:** [K25][K26].

### N10 · LNS dipandu ML untuk CP-SAT (Riset nanti)
- **Gagasan:** model belajar memilih bagian jadwal yang dibongkar-pasang (*large neighborhood search*); dilaporkan bisa mengalahkan solver umum dalam waktu nyata [K27][K28][S15].
- **Kenapa ditunda:** E16 menunjukkan greedy = CP-SAT dengan selisih ke optimum ≤ 0,8–4,4%, jadi kecepatan solver bukan hambatan; CP-SAT sudah menjalankan LNS internal (`use_lns` aktif secara default) [K29]; butuh ratusan instans mingguan.
- **Uji nanti:** instans sintetis dari Future Supply; pembanding CP-SAT default; metrik gap pada batas waktu yang sama. **Sumber:** [K27]–[K29][S15].

### N11 · Physics-informed neural network untuk kerak (Riset nanti)
- Persamaan perpindahan panas dimasukkan ke *loss* jaringan saraf [K30]. Tanpa sensor dan label, model grey-box N8 (2 parameter) lebih jujur dan lebih mudah dijelaskan [S61]. Dibuka lagi setelah ada beberapa bulan sensor + label uji lapangan.

## 6. Tahap 5 · Hari-H (kejadian, susun ulang, opsi A/B/C)

Sudah ada: E17 (rusak ≤ 12 jam → tunggu; 48 jam → pindah, susu terbuang 117 ribu → 0 L), freeze 2 jam + hint + `repair_hint` + penalti deviasi ([S11][S12], ml-landscape §1.4), E9 (pantauan).

### N12 · Kebijakan serap vs susun ulang (ambang + match-up), dikalibrasi simulasi
- **Keputusan:** tiap kejadian → (a) serap tanpa usulan, (b) susun ulang sebagian sampai titik temu lalu kembali ke jadwal lama, atau (c) susun ulang penuh rangkaian terdampak.
- **Cara kerja:**
  1. Input: jenis kejadian, perkiraan durasi (interval), cadangan jadwal, serta stok dan umur susu dari twin; hitung dampak "serap" dengan twin cepat.
  2. Susun ulang bila Δcakupan > θ₁ atau P(susu lewat kapasitas/batas simpan) > θ₂; kalau susun ulang, cari titik temu T* paling awal (*match-up*).
  3. θ₁, θ₂ dikalibrasi lewat ribuan kejadian simulasi (laju & durasi kerusakan E11, telat truk E1, lab gagal sebagai skenario).
- **Kenapa berpotensi:** kerangka strategi–kebijakan–metode rescheduling [S18]; kebijakan berbasis kejadian memberi jadwal bermutu dengan lebih sedikit susun ulang [K31]; kebijakan "kapan" dan "bagaimana" menyusun ulang diuji lewat simulasi [K32]; *match-up* = ikuti jadwal lama sampai gangguan, susun ulang sebagian, lalu bertemu lagi dengan jadwal lama [K33]; perencana yang bisa dijelaskan harus menjawab "kenapa perlu / tidak perlu susun ulang sekarang?" [K34].
- **Data:** cukup.
- **Uji jujur:** pembanding = aturan E17, "selalu susun ulang", "tidak pernah". Metrik: cakupan P10, susu terbuang, jumlah usulan dan order yang berubah per minggu (kegelisahan jadwal), waktu hitung.
- **Risiko:** twin yang belum terkalibrasi (N22) menghasilkan ambang salah; kejadian beruntun; toleransi perubahan di lantai produksi belum diketahui.
- **Pustaka:** ortools, simpy (sudah ada). **Sumber:** [S18][K31]–[K34].

### N13 · Opsi A/B/C yang beragam dari CP-SAT
- **Keputusan:** menampilkan 2–3 opsi yang benar-benar berbeda dan semuanya bermutu untuk kejadian apa pun, bukan hanya template Tunggu/Pindah E17.
- **Cara kerja:**
  1. Solve → nilai terbaik f*. Tambah syarat mutu (objective ≥ (1 − ε)·f*) dan jarak ≥ d dari opsi sebelumnya (jumlah order yang pindah jalur atau bergeser > 30 mnt) → solve lagi dengan hint → ulangi.
  2. Cara murah: `fill_additional_solutions_in_response` + `solution_pool_size`; pool dijaga beragam (jarak Hamming) bila ukurannya ≤ `solution_pool_diversity_limit` [K29].
  3. Tiap opsi → twin (risiko) → ringkasan LLM.
- **Kenapa berpotensi:** mencari himpunan solusi yang beragam/mirip adalah masalah CP yang mapan [K35]; ada kerangka yang menjaga keragaman **dan** mutu sekaligus [K36].
- **Data:** cukup.
- **Uji jujur:** pembanding = opsi template E17. Metrik: selisih KPI tiap opsi ke yang terbaik, jarak antar-opsi di level keputusan, waktu ≤ 30 detik; di mode bayangan: % PPIC memilih selain opsi A.
- **Risiko:** "beragam" di variabel mentah belum tentu bermakna bagi PPIC (ukur jarak di level jalur/jam); pool bawaan tidak menjamin mutu.
- **Pustaka:** ortools 9.15. **Sumber:** [K35][K36][K29].

### N14 · "Kenapa tidak bisa?" lewat assumptions CP-SAT
- **Keputusan:** saat PPIC memaksa sesuatu (kunci order, tambah target, larang mesin) dan jadwal jadi tidak layak, aturan mana yang bertabrakan?
- **Cara kerja:**
  1. Tiap kelompok aturan bisnis (batas AT 8 jam, freeze, target SKU X, susu siap, 320 ml hanya FL-01) diberi literal penegak (`only_enforce_if`).
  2. `add_assumptions` pada model **kelayakan tanpa objective**, 1 worker → `sufficient_assumptions_for_infeasibility()` → daftar aturan; bila perlu diperkecil dengan loop hapus-satu-lalu-uji.
  3. LLM merangkai kalimat dari daftar itu.
- **Kenapa berpotensi:** dokumentasi OR-Tools: assumptions memberi subset kecil penyebab ketidaklayakan (mirip IIS) dan bisa mengelompokkan banyak aturan di bawah satu literal [K37]; QuickXplain mencari penjelasan yang paling disukai pengguna [K38]; "kenapa tidak bisa?" adalah pertanyaan inti perencana yang bisa dijelaskan [K34].
- **Data:** cukup.
- **Uji jujur:** pembanding = pesan generik "jadwal tidak ditemukan". Metrik di ±20 kasus buatan: waktu penjelasan, ukuran inti, bukti benar (hapus satu aturan dari inti → layak).
- **Risiko:** menurut `cp_model.proto` v9.15, subset hanya diperkecil bila **single-thread dan tanpa objective**; selain itu semua assumption dikembalikan, dan tidak dijamin minimal [K37]. Jadi perlu model kelayakan terpisah dari model optimasi.
- **Pustaka:** ortools 9.15. **Sumber:** [K37][K38][K34].

### N15 · "Kenapa X, bukan Y?" lewat re-solve kontrastif
- **Keputusan:** menjawab pertanyaan PPIC seperti "kenapa ORD-07 tidak di FL-01?" dengan angka.
- **Cara kerja:**
  1. Tambahkan batasan pilihan Y, lalu re-solve dengan hint jadwal sekarang dan batas waktu pendek.
  2. Bandingkan KPI X vs Y (cakupan, CIP, susu terbuang, jumlah perubahan); bila Y tidak layak, pakai N14.
  3. LLM merangkum dari keluaran tool `bandingkan_alternatif`.
- **Kenapa berpotensi:** penjelasan manusia bersifat kontrastif ("kenapa P, bukan Q") [K39]; XAIP merumuskan pertanyaan "kenapa tidak yang lain?" beserta algoritmenya: sisipkan keputusan manusia, lalu rencanakan ulang [K34]; penjelasan jadwal yang bisa dicek pengguna [K40]; model yang bisa dibaca dan kendali kecil menaikkan pemakaian [S61][S64].
- **Data:** cukup.
- **Uji jujur:** pembanding = alasan template statis. Metrik: % pertanyaan terjawab < 30 detik, angka cocok dengan pemeriksa independen, uji pemahaman PPIC di mode bayangan.
- **Risiko:** selisih bisa muncul karena batas waktu solver, bukan karena pilihannya (tampilkan gap/batas atas); pertanyaan bebas butuh N18.
- **Pustaka:** ortools; tool baru di Ollama. **Sumber:** [K39][K34][K40][S61][S64].

## 7. Tahap 6 · Neraca & traceability / recall

Sudah ada: E15 (rekonsiliasi WLS; selisih 100% di truk → SFP), A10 (process mining offline), silsilah biner truk → tangki → order (case1 ④.5).

### N16 · Dispersi batch sebagai tujuan sekunder
- **Keputusan:** saat memilih RMT/SFP dan menyusun kampanye, kurangi campuran supaya satu truk bermasalah menyentuh sesedikit mungkin order (recall per tanggal produksi, R2 0:44:07).
- **Cara kerja:** dispersi = Σ tautan truk → order (hilir) + order → truk (hulu) dari silsilah N17 → penalti tingkat ke-3 (setelah liter dan CIP) di N4/E16 → bandingkan cakupan recall dengan biayanya.
- **Kenapa berpotensi:** MILP untuk meminimalkan dispersi batch [K41]; pengendalian dispersi di perencanaan produksi + distribusi [K42]; produk curah (cair) dengan model kompartemen [K43].
- **Data:** riwayat tidak punya jejak truk → SFP; uji di simulasi November (Future Supply + E16).
- **Uji jujur:** pembanding = alokasi tanpa penalti. Metrik: order per truk (rata-rata, maks) dan pack dalam cakupan recall, dibayar dengan Δ cakupan plan dan Δ CIP.
- **Risiko:** bertabrakan dengan batas simpan dan cakupan plan; RMT memang mencampur banyak truk.
- **Pustaka:** ortools. **Sumber:** [K41][K42][K43].

### N17 · Silsilah fraksional (porsi tiap truk di tiap order)
- **Keputusan:** saat recall, order mana yang memuat susu truk/farm X **dan berapa porsinya**, bukan sekadar ya/tidak.
- **Cara kerja:** tiap tangki menyimpan vektor porsi sumber → isi baru = rata-rata tertimbang volume (tercampur sempurna), pipa/AT = FIFO → kampanye mewarisi porsi tangki saat ditarik → cakupan recall pada ambang tertentu (0 vs ≥ 0,1%).
- **Kenapa berpotensi:** *fuzzy traceability* untuk lini susu kontinu yang punya zona campur [K44]; model kompartemen untuk produk curah [K43]; mitra meminta silsilah saat mixing/splitting (R2 slide I13).
- **Data:** log LactIQ November (tombol truk, isi tangki). Riwayat tidak bisa dipakai karena rantainya putus.
- **Uji jujur:** pembanding = silsilah biner sekarang. Metrik: jumlah order dalam cakupan di tiap ambang, waktu hitung (detik), Σ porsi = 1 dan konsisten dengan E15.
- **Risiko:** asumsi campur sempurna; aturan recall mungkin tetap mewajibkan versi biner (tampilkan keduanya).
- **Pustaka:** numpy/pandas. **Sumber:** [K44][K43].

## 8. Tahap 7 · Asisten LLM (Ollama self-host)

Sudah ada (`research/platform.md`, `rules/platform.md`): pola tool-calling dan structured output JSON schema, `temperature=0` + seed, maks 4 putaran tool, fallback template, model awal `qwen3:8b`, daftar kandidat 3–8B.

### N18 · Set uji tool-calling berbahasa Indonesia (gaya BFCL) + daftar pendek model
- **Keputusan:** model mana yang dipakai, dan apakah LLM memang lebih baik daripada parser aturan untuk 3–5 tool.
- **Cara kerja:**
  1. Siapkan 40–60 pertanyaan PPIC/supervisor (what-if, status, penjelasan, di luar lingkup) lengkap dengan tool dan argumen yang diharapkan.
  2. Jalankan tiap model lewat Ollama (temperature 0, seed).
  3. Nilai ala BFCL: nama fungsi + argumen cocok setelah normalisasi (pencocokan AST), pertanyaan di luar lingkup ditolak, JSON valid, latensi P95 dan memori (`ollama ps`) di server target.
- **Daftar pendek** (dicek 27 Nov 2026):

| Model | Lisensi | Bahasa Indonesia | Di Ollama |
|---|---|---|---|
| `qwen3:8b` (sekarang) | Apache-2.0 | disebut (platform.md) | library resmi, tag tools |
| `qwen3.5:4b` / `qwen3.5:9b` | Apache-2.0 | "201 bahasa"; Indonesia tidak dicek khusus | library resmi; tools, thinking, vision |
| `gemma4:e4b` | Apache-2.0 (kartu model Google) | tidak disebut di halaman Ollama | library resmi; tools |
| Qwen-SEA-LION-v5-9B (basis Qwen3.5-9B) | MIT (kartu model) | **disebut** | belum di library; GGUF via `ollama run hf.co/aisingapore/Qwen-SEA-LION-v5-9B-GGUF:<quant>`; kartu diperbarui 23 Nov 2026 |
| Apertus-SEA-LION-v4-8B-IT | MIT (kartu model) | **disebut** | namespace `aisingapore` (bukan library resmi); tools, thinking |

- **Tidak masuk daftar pendek:** `llama3.1:8b` (lisensi khusus Llama 3.1; Indonesia tidak ada di daftar bahasa resmi), Gemma 3 (lisensi Gemma; sudah ada Gemma 4 yang Apache-2.0), Sahabat-AI (N21).
- **Kenapa berpotensi:** BFCL menilai pemanggilan fungsi dengan pencocokan AST dan menguji kemampuan menahan diri [K45]; SEA-HELM menilai kemampuan bahasa & budaya Asia Tenggara [K46]; kartu SEA-LION menyebut bahasa Indonesia dan tool-calling secara eksplisit [K47].
- **Data:** tidak butuh data mitra; lebih baik bila contoh pertanyaan berasal dari PPIC.
- **Uji jujur:** pembanding = parser aturan/regex + template (tanpa LLM). Metrik: akurasi tool + argumen, akurasi menolak, % JSON valid, latensi P95, VRAM.
- **Risiko:** set uji kecil → interval lebar (laporkan CI); SEA-LION v5 baru berumur hari dan kartunya menyatakan **belum di-align untuk keamanan** [K47]; kompatibilitas GGUF v5 dengan Ollama 0.40.17 **(belum terverifikasi)**.
- **Pustaka:** ollama 0.6.3 (MIT), pydantic 2.14.4 (MIT); bfcl-eval 2026.3.23 (Apache-2.0) opsional (butuh endpoint OpenAI-compatible dan nama model yang didukung; pemeriksa sendiri lebih sederhana). **Sumber:** [K45]–[K50].

### N19 · Pemeriksa "semua angka dari tool" + render slot
- **Keputusan:** jawaban LLM boleh tampil atau diganti template (kriteria Modul L: 100% angka dari tool).
- **Cara kerja:**
  1. Pemeriksa: ambil semua angka di jawaban (format Indonesia: `1.234,5`, jam `08.47`, `±`, `%`, rentang) → normalisasi → harus ada di keluaran tool (toleransi pembulatan + konversi satuan yang diizinkan); satu angka asing = tolak → template.
  2. Desain lebih ketat: LLM menulis kalimat dengan placeholder (`{order.mundur_menit}`) lewat structured output, lalu backend yang mengisi angka. Angka tidak mungkin dikarang.
- **Kenapa berpotensi:** halusinasi isi, termasuk angka, adalah masalah umum generasi teks dari data [K51]; kerangka atribusi menuntut tiap pernyataan bisa ditelusuri ke sumbernya [K52]; Ollama menerima JSON schema di `format`, tetapi contoh resminya tetap memvalidasi hasil (tidak ada jaminan tertulis) [K53].
- **Data:** tidak butuh data mitra.
- **Uji jujur:** pembanding = tanpa pemeriksa. Metrik: angka palsu yang tertangkap di set adversarial (angka disisipkan/diubah), penolakan keliru pada jawaban benar, tingkat fallback.
- **Risiko:** angka turunan yang wajar (selisih, persen) ikut tertolak (izinkan hanya turunan yang dihitung tool); titik di jam (`08.47`) mirip pemisah ribuan.
- **Pustaka:** `re` (stdlib), pydantic. **Sumber:** [K51][K52][K53].

### N20 · LLM menyusun model optimasi (gaya OptiMUS): Jangan (di produk)
- OptiMUS menunjukkan LLM bisa menerjemahkan soal berbahasa alami ke MILP dan men-debug kodenya [K54]. Di LactIQ, aturan dan angka wajib berasal dari model yang teruji dan pemeriksa batasan independen. Boleh dipakai developer secara offline sebagai alat bantu, tidak oleh PPIC.

### N21 · Sahabat-AI v1 sebagai model utama: Jangan
- Model 8B/9B (Nov 2024) berbasis Llama 3 (lisensi Llama 3) dan Gemma 2 (lisensi Gemma), mendukung bahasa Indonesia/Jawa/Sunda [K49]. Di Ollama hanya ada konversi komunitas, tanpa tag tools, konteks 8K [K48]. Untuk tool-calling tertinggal dari Qwen3.5/SEA-LION v5; boleh ikut N18 sebagai pembanding bahasa.

## 9. Tahap 8 · Lintas tahap

Sudah ada: Modul B (parameter dari log + interval), validasi E5 (antre cocok persis) dan E16 (139 vs 140,8 kampanye/minggu), ACI untuk conformal yang bergeser [S4], RL ditunda (§7.2), DFL ditolak [S14].

### N22 · Kalibrasi twin ke KPI historis (ABC / method of simulated moments)
- **Keputusan:** nilai parameter twin yang tidak teramati langsung (overhead per jalur, porsi tunggu hulu, telat mulai) beserta ketidakpastiannya; syarat Modul F "twin mereproduksi KPI historis".
- **Cara kerja:**
  1. Statistik ringkas per minggu Mei–Sep: cakupan, % jalan, porsi tunggu CIP/susu/transfer, kampanye/minggu.
  2. Simulasi dengan θ dari prior → ABC-SMC (terima θ yang statistiknya dekat) atau MSM (minimalkan jarak momen berbobot).
  3. Posterior θ → prediksi KPI Oktober dengan interval → bandingkan dengan Oktober nyata.
- **Kenapa berpotensi:** kalibrasi Bayes memperhitungkan ketidakpastian parameter dan ketidakcocokan model [K55]; ABC untuk model yang likelihood-nya tidak bisa ditulis [K56]; *method of simulated moments* [K57]; gambaran inferensi berbasis simulasi [K58]; verifikasi & validasi model simulasi [K59].
- **Data:** cukup (6 bulan log).
- **Uji jujur:** pembanding = kalibrasi manual sekarang (median per parameter). Metrik: galat KPI Oktober, cakupan interval KPI Oktober, lebar posterior (bisa diidentifikasi atau tidak).
- **Risiko:** data sintetis membuat KPI hampir tanpa variasi (fulfillment 0,838–0,839 tiap bulan), jadi **hanya rata-rata yang bisa dikalibrasi, bukan sebaran**; parameter bisa tidak teridentifikasi (batasi 3–5 parameter).
- **Pustaka:** pyabc 0.13.1 (BSD-3) atau `scipy.optimize`; sbi 0.27.0 (Apache-2.0) = riset; emulator GP Kennedy–O'Hagan = riset nanti. **Sumber:** [K55]–[K59].

### N23 · Analisis sensitivitas global atas asumsi (Morris → Sobol)
- **Keputusan:** asumsi mana yang paling menentukan "plan muat / cakupan / susu terbuang" → urutan pertanyaan mentor dan default di Pengaturan.
- **Cara kerja:**
  1. k ≈ 6–8 asumsi + rentang, dengan sumber tiap rentang ditulis: batas jam jalan, batas simpan AT, laju gagal lab, jeda susu siap → sterilizer (94 mnt di E16), kapasitas tangki efektif, overhead per kampanye, telat truk.
  2. Morris: r = 20 lintasan × (k + 1) ≈ 180 run greedy + Monte Carlo (greedy < 1 detik).
  3. Sobol hanya untuk 3 teratas (efek utama + interaksi) → peringkat μ* dan grafik tornado/interaksi.
- **Kenapa berpotensi:** metode Morris menyaring banyak input dengan sedikit run [K60]; indeks Sobol bisa dihitung efisien [K61]; melengkapi kurva §3.5 yang hanya mengubah satu asumsi.
- **Data:** cukup.
- **Uji jujur:** pembanding = kurva satu-per-satu (§3.5, tabel E7). Metrik: kestabilan peringkat (bootstrap CI μ*), konsistensi dengan kurva §3.5.
- **Risiko:** rentang asumsi subjektif (tulis asal tiap rentang); interaksi besar membuat Morris kurang tepat, karena itu ada tahap Sobol.
- **Pustaka:** SALib 1.6.0 (MIT). **Sumber:** [K60][K61].

### N24 · Deteksi drift parameter (Page-Hinkley, ADWIN, cakupan bergulir)
- **Keputusan:** kapan parameter Modul B (telat truk, lab, antre, overhead, kerusakan) dikalibrasi ulang → usulan ke PPIC.
- **Cara kerja:** residual per parameter (aktual − model) → Page-Hinkley (rata-rata bergeser) dan ADWIN (jendela adaptif) → plus cakupan interval conformal 4 minggu bergulir vs target 80% [S4] → alert "parameter X bergeser sejak tanggal Y".
- **Kenapa berpotensi:** survei adaptasi *concept drift* [K62]; uji Page sebagai dasar CUSUM/Page-Hinkley [K25]; ADWIN dengan jaminan batas alarm palsu dan deteksi terlewat [K63].
- **Data:** riwayat stasioner (acak seragam), jadi sekarang hanya bisa diuji dengan pergeseran sisipan (+10/+20 mnt); nilai nyata muncul di mode bayangan dan musim hujan [S76].
- **Uji jujur:** pembanding = uji KS mingguan (scipy) / tanpa monitor. Metrik: keterlambatan deteksi vs alarm palsu per bulan.
- **Risiko:** banyak aliran data membuat alarm palsu menumpuk (atur α per aliran); drift musiman memang diharapkan.
- **Pustaka:** river 0.27.0 (BSD-3) (`drift.ADWIN`, `drift.PageHinkley`, `drift.KSWIN`), scipy. **Sumber:** [K62][K25][K63][S4].

## 10. Urutan coba yang disarankan

| # | Kandidat | Alasan (nilai × kelayakan) |
|---|---|---|
| 1 | N23 sensitivitas global | paling murah (greedy < 1 detik, SALib); langsung mengurutkan pertanyaan mentor dan memperkuat kurva §3.5 di depan juri |
| 2 | N14 + N15 penjelasan | memakai model CP-SAT yang sudah ada; menjawab tuntutan "alasan + opsi" (Mentoring M5) |
| 3 | N18 + N19 uji LLM + pemeriksa angka | syarat selesai Modul L (set uji, 100% angka dari tool); tanpa data mitra; sekalian menguji SEA-LION v5 |
| 4 | N13 opsi beragam | Modul G butuh opsi A/B/C untuk kejadian apa pun, bukan hanya ST rusak |
| 5 | N12 kebijakan susun ulang | mengubah E17 jadi aturan yang bisa dijelaskan ("kenapa tidak perlu susun ulang") |
| 6 | N22 kalibrasi twin | syarat Modul F; dibatasi ke rata-rata karena KPI sintetis nyaris tanpa variasi |
| 7 | N5 tangki SFP | menutup celah `case2-model-cpsat.md` §8; usahanya lebih besar |
| 8 | N1 keputusan susu kurang | versi mingguan murah; nilainya baru besar bila laju gagal lab nyata ≥ 2–3% (E4) |

Sesudahnya: N7, N17, N16, N24, N4, N3. Menunggu data: N2, N6, N8, N9.

## 11. Pertanyaan data baru untuk mitra/mentor

1. Berapa biaya relatif satu truk tambahan, satu pack tidak terpenuhi, dan satu liter susu dibuang/dialihkan? Berapa tingkat keyakinan "susu cukup" yang diinginkan PPIC (90/95/99%)? (N1)
2. Berapa banyak perubahan jadwal per shift yang masih bisa dijalankan lantai produksi, dan berapa jam sebelum mulai sebuah order tidak boleh diubah lagi? (N12, N13)
3. Kode lot di kemasan dibuat per apa (kampanye, AT, jam, atau tanggal produksi)? Bolehkah susu beberapa farm dicampur dalam satu RMT/SFP? Pernahkah ada recall/tarik produk? (N16, N17)
4. Apakah lab mencatat kadar lemak, protein, TS, TPC/SCC per truk dan per tangki? (N6; juga fitur N2)
5. Bagaimana resep cairan rasa dan WC (rasio susu : premix : krim), dan apakah krim dari separator dipakai lagi? (N5, N6)
6. Bisakah diberikan 1–2 minggu KPI nyata dari sistem pabrik (jam jalan, CIP, fulfillment per line) untuk menguji twin di luar data generator? (N22)
7. Bagaimana spesifikasi server target (GPU/VRAM, RAM, CPU), dan bisakah diberikan 20–30 contoh pertanyaan asli PPIC/supervisor? (N18)

## Sumber

**Plan & ketidakpastian**
- [K1] Kleywegt, Shapiro, Homem-de-Mello (2002). The Sample Average Approximation Method for Stochastic Discrete Optimization. SIAM J. Optim. 12(2):479–502. https://doi.org/10.1137/S1052623499363220
- [K2] Luedtke, Ahmed (2008). A Sample Approximation Approach for Optimization with Probabilistic Constraints. SIAM J. Optim. 19(2):674–699. https://doi.org/10.1137/070702928
- [K3] Pagnoncelli, Ahmed, Shapiro (2009). Sample Average Approximation Method for Chance Constrained Programming: Theory and Applications. JOTA 142(2):399–416. https://doi.org/10.1007/s10957-009-9523-6
- [K4] Guan, Philpott (2011). A multistage stochastic programming model for the New Zealand dairy industry. IJPE 134(2):289–299. https://doi.org/10.1016/j.ijpe.2009.11.003 · abstrak: https://ideas.repec.org/a/eee/proeco/v134y2011i2p289-299.html
- [K5] Sel, Bilgen, Bloemhof-Ruwaard (2017). Planning and scheduling of the make-and-pack dairy production under lifetime uncertainty. Appl. Math. Model. 51:129–144. https://doi.org/10.1016/j.apm.2017.06.002 (isi dari ringkasan repositori, bukan halaman penerbit)

**Receiving**
- [K6] Efron, Morris (1975). Data Analysis Using Stein's Estimator and its Generalizations. JASA 70(350):311–319. https://doi.org/10.1080/01621459.1975.10479864
- [K7] Gelman et al. Bayesian Data Analysis, ed. 3, bab 5 (PDF resmi untuk non-komersial). https://sites.stat.columbia.edu/gelman/book/
- [K8] Duan et al. (2020). NGBoost: Natural Gradient Boosting for Probabilistic Prediction. ICML, PMLR 119:2690–2700. https://proceedings.mlr.press/v119/duan20a.html
- [K9] Meinshausen (2006). Quantile Regression Forests. JMLR 7:983–999. https://www.jmlr.org/papers/v7/meinshausen06a.html
- [K10] Gneiting, Raftery (2007). Strictly Proper Scoring Rules, Prediction, and Estimation. JASA 102(477):359–378. https://doi.org/10.1198/016214506000001437
- [K11] Powell (2019). A unified framework for stochastic optimization. EJOR 275(3):795–821. https://doi.org/10.1016/j.ejor.2018.07.014

**Processing & penjadwalan susu**
- [K12] Bilgen, Doğan (2015). Multistage Production Planning in the Dairy Industry: A Mixed-Integer Programming Approach. Ind. Eng. Chem. Res. 54(46):11709–11719. https://doi.org/10.1021/acs.iecr.5b02247
- [K13] Kopanos, Puigjaner, Georgiadis (2011). Production Scheduling in Multiproduct Multistage Semicontinuous Food Processes. Ind. Eng. Chem. Res. 50(10):6316–6324. https://doi.org/10.1021/ie2001617
- [K14] Wari, Zhu (2019). A Constraint Programming model for food processing industry: a case for an ice cream processing facility. IJPR 57(21):6648–6664. https://doi.org/10.1080/00207543.2019.1571250
- [K15] Touil, Echchatbi, Charkaoui (2016). An MILP Model for Scheduling Multistage, Multiproducts Milk Processing. IFAC-PapersOnLine 49(12):869–874. https://doi.org/10.1016/j.ifacol.2016.07.884
- [K16] Doganis, Sarimveis (2008). Optimal production scheduling for the dairy industry. Ann. Oper. Res. 159:315–331. https://doi.org/10.1007/s10479-007-0285-y · abstrak: https://ideas.repec.org/a/spr/annopr/v159y2008i1p315-33110.1007-s10479-007-0285-y.html
- [K17] Sel, Bilgen, Bloemhof-Ruwaard, van der Vorst (2015). Multi-bucket optimization for integrated planning and scheduling in the perishable dairy supply chain. Comput. Chem. Eng. 77:59–73. https://doi.org/10.1016/j.compchemeng.2015.03.020 (hanya metadata yang terbaca)
- [K18] Tetra Pak Dairy Processing Handbook, bab Centrifugal separators and milk standardization. https://dairyprocessinghandbook.tetrapak.com/chapter/centrifugal-separators-and-milk-standardization
- [K19] Kerrigan, Norback (1986). Linear Programming in the Allocation of Milk Resources for Cheese Making. J. Dairy Sci. 69(5):1432–1440. https://doi.org/10.3168/jds.S0022-0302(86)80552-5

**Production & FoulCast**
- [K20] Juan, Faulin, Grasman, Rabe, Figueira (2015). A review of simheuristics. Oper. Res. Perspect. 2:62–72. https://doi.org/10.1016/j.orp.2015.03.001
- [K21] Jonsson, Lalot, Palsson, Desmet (2007). Use of extended Kalman filtering in detecting fouling in heat exchangers. Int. J. Heat Mass Transf. 50(13–14):2643–2655. https://doi.org/10.1016/j.ijheatmasstransfer.2006.11.025 (isi dari cuplikan abstrak)
- [K22] Si, Wang, Hu, Zhou (2011). Remaining useful life estimation: A review on the statistical data driven approaches. EJOR 213(1):1–14. https://doi.org/10.1016/j.ejor.2010.11.018
- [K23] Wallhäußer, Hussein, Becker (2012). Detection methods of fouling in heat exchangers in the food industry. Food Control 27(1):1–10. https://doi.org/10.1016/j.foodcont.2012.02.033
- [K24] Bin, Ghanbari, Arlov, Andersson (2026). Heat Exchanger Network Optimization and Cleaning Scheduling under Fouling: Application to UHT Dairy Heat Recovery. Preprint SSRN, belum peer-review. https://doi.org/10.2139/ssrn.7088317
- [K25] Page (1954). Continuous Inspection Schemes. Biometrika 41(1–2):100–115. https://doi.org/10.1093/biomet/41.1-2.100
- [K26] Adams, MacKay (2007). Bayesian Online Changepoint Detection. https://arxiv.org/abs/0710.3742
- [K27] Song, Lanka, Yue, Dilkina (2020). A General Large Neighborhood Search Framework for Solving Integer Linear Programs. https://arxiv.org/abs/2004.00422 (status NeurIPS 2020 hanya dari komentar arXiv)
- [K28] Sonnerat, Wang, Ktena, Bartunov, Nair (2021). Learning a Large Neighborhood Search Algorithm for Mixed Integer Programs. https://arxiv.org/abs/2107.10201
- [K29] OR-Tools v9.15, `sat_parameters.proto` (`use_lns`, `solution_pool_size`, `solution_pool_diversity_limit`, `fill_additional_solutions_in_response`). https://github.com/google/or-tools/blob/v9.15/ortools/sat/sat_parameters.proto
- [K30] Raissi, Perdikaris, Karniadakis (2019). Physics-informed neural networks. J. Comput. Phys. 378:686–707. https://doi.org/10.1016/j.jcp.2018.10.045

**Hari-H, opsi & penjelasan**
- [K31] Church, Uzsoy (1992). Analysis of periodic and event-driven rescheduling policies in dynamic shops. IJCIM 5(3):153–163. https://doi.org/10.1080/09511929208944524
- [K32] Sabuncuoglu, Kizilisik (2003). Reactive scheduling in a dynamic and stochastic FMS environment. IJPR 41(17):4211–4231. https://doi.org/10.1080/0020754031000149202
- [K33] Bean, Birge, Mittenthal, Noon (1991). Matchup Scheduling with Multiple Resources, Release Dates and Disruptions. Oper. Res. 39(3):470–483. https://doi.org/10.1287/opre.39.3.470
- [K34] Fox, Long, Magazzeni (2017). Explainable Planning (Q1–Q6, termasuk "Why can't you do that?" dan "Why do I (not) need to replan at this point?"; §5.2: sisipkan keputusan manusia lalu rencanakan ulang). https://arxiv.org/abs/1709.10256
- [K35] Hebrard, Hnich, O'Sullivan, Walsh (2005). Finding Diverse and Similar Solutions in Constraint Programming. AAAI-05, 372–377. https://cgi.cse.unsw.edu.au/~tw/hhowaaai05.pdf
- [K36] Petit, Trapp (2015). Finding Diverse Solutions of High Quality to Constraint Optimization Problems. IJCAI, 260–267. https://ijcai.org/proceedings/2015/43
- [K37] OR-Tools v9.15, `cp_model.proto` (`assumptions`, `sufficient_assumptions_for_infeasibility`) + contoh resmi `assumptions_sample_sat.py`. https://github.com/google/or-tools/blob/v9.15/ortools/sat/cp_model.proto · https://github.com/google/or-tools/blob/stable/ortools/sat/samples/assumptions_sample_sat.py
- [K38] Junker (2004). QUICKXPLAIN: Preferred Explanations and Relaxations for Over-Constrained Problems. AAAI-04, 167–172. https://mlanthology.org/aaai/2004/junker2004aaai-quickxplain
- [K39] Miller (2019). Explanation in artificial intelligence: Insights from the social sciences. Artif. Intell. 267:1–38. https://doi.org/10.1016/j.artint.2018.07.007
- [K40] Čyras, Letsios, Misener, Toni (2019). Argumentation for Explainable Scheduling. AAAI 33:2752–2759. https://doi.org/10.1609/aaai.v33i01.33012752

**Traceability**
- [K41] Dupuy, Botta-Genoulaz, Guinet (2005). Batch dispersion model to optimise traceability in food industry. J. Food Eng. 70(3):333–339. https://doi.org/10.1016/j.jfoodeng.2004.05.074 (isi dari abstrak sekunder)
- [K42] Rong, Grunow (2010). A methodology for controlling dispersion in food production and distribution. OR Spectrum 32(4):957–978. https://doi.org/10.1007/s00291-010-0210-7 (isi dari metadata repositori)
- [K43] Comba, Belforte, Dabbene, Gay (2013). Methods for traceability in food production processes involving bulk products. Biosyst. Eng. 116(1):51–63. https://doi.org/10.1016/j.biosystemseng.2013.06.006
- [K44] Skoglund, Dejmek (2007). Fuzzy Traceability: A Process Simulation Derived Extension of the Traceability Concept in Continuous Food Processing. Food Bioprod. Process. 85(4):354–359. https://doi.org/10.1205/fbp07044

**LLM**
- [K45] Patil et al. (2025). The Berkeley Function Calling Leaderboard (BFCL): From Tool Use to Agentic Evaluation of LLMs. ICML, PMLR 267:48371–48392. https://proceedings.mlr.press/v267/patil25a.html · kode: https://pypi.org/project/bfcl-eval/
- [K46] Susanto et al. (2025). SEA-HELM: Southeast Asian Holistic Evaluation of Language Models. Findings ACL 2025, 12308–12336. https://aclanthology.org/2025.findings-acl.636
- [K47] Kartu model AI Singapore: https://huggingface.co/aisingapore/Qwen-SEA-LION-v5-9B · https://huggingface.co/aisingapore/Apertus-SEA-LION-v4-8B-IT-GGUF · README lisensi ("MIT as much as possible", cek tiap kartu): https://github.com/aisingapore/sealion
- [K48] Halaman Ollama (dicek 27 Nov 2026): https://ollama.com/library/qwen3.5 · https://ollama.com/library/gemma4 · https://ollama.com/aisingapore · https://ollama.com/Supa-AI/llama3-8b-cpt-sahabatai-v1-instruct
- [K49] Kartu model pemilik di Hugging Face (tag lisensi lewat API): https://huggingface.co/Qwen/Qwen3.5-9B (Apache-2.0) · https://huggingface.co/google/gemma-4-E4B-it (Apache-2.0) · https://huggingface.co/google/gemma-3-12b-it (Gemma) · https://huggingface.co/meta-llama/Llama-3.1-8B-Instruct (Llama 3.1) · https://huggingface.co/GoToCompany/llama3-8b-cpt-sahabatai-v1-instruct (Llama 3) · https://huggingface.co/GoToCompany/gemma2-9b-cpt-sahabatai-v1-instruct (Gemma)
- [K50] Hugging Face docs, Use Ollama with any GGUF Model on Hugging Face Hub. https://huggingface.co/docs/hub/ollama
- [K51] Ji et al. (2023). Survey of Hallucination in Natural Language Generation. ACM Comput. Surv. 55(12). https://doi.org/10.1145/3571730
- [K52] Rashkin et al. (2023). Measuring Attribution in Natural Language Generation Models. Comput. Linguist. 49(4):777–840. https://doi.org/10.1162/coli_a_00486
- [K53] Ollama docs, Structured outputs. https://docs.ollama.com/capabilities/structured-outputs
- [K54] AhmadiTeshnizi, Gao, Udell (2024). OptiMUS: Scalable Optimization Modeling with (MI)LP Solvers and Large Language Models. ICML, PMLR 235:577–596. https://proceedings.mlr.press/v235/ahmaditeshnizi24a.html

**Lintas tahap**
- [K55] Kennedy, O'Hagan (2001). Bayesian Calibration of Computer Models. JRSS-B 63(3):425–464. https://doi.org/10.1111/1467-9868.00294
- [K56] Beaumont, Zhang, Balding (2002). Approximate Bayesian Computation in Population Genetics. Genetics 162(4):2025–2035. https://doi.org/10.1093/genetics/162.4.2025
- [K57] McFadden (1989). A Method of Simulated Moments for Estimation of Discrete Response Models Without Numerical Integration. Econometrica 57(5):995–1026. https://doi.org/10.2307/1913621
- [K58] Cranmer, Brehmer, Louppe (2020). The frontier of simulation-based inference. PNAS 117(48):30055–30062. https://doi.org/10.1073/pnas.1912789117
- [K59] Sargent (2013). Verification and validation of simulation models. J. Simul. 7(1):12–24. https://doi.org/10.1057/jos.2012.20
- [K60] Morris (1991). Factorial Sampling Plans for Preliminary Computational Experiments. Technometrics 33(2):161–174. https://doi.org/10.1080/00401706.1991.10484804
- [K61] Saltelli (2002). Making best use of model evaluations to compute sensitivity indices. Comput. Phys. Commun. 145(2):280–297. https://doi.org/10.1016/S0010-4655(02)00280-1
- [K62] Gama, Žliobaitė, Bifet, Pechenizkiy, Bouchachia (2014). A survey on concept drift adaptation. ACM Comput. Surv. 46(4):44. https://doi.org/10.1145/2523813
- [K63] Bifet, Gavaldà (2007). Learning from Time-Changing Data with Adaptive Windowing. SIAM SDM, 443–448. https://doi.org/10.1137/1.9781611972771.42

**Pustaka**
- [K64] PyPI JSON API `https://pypi.org/pypi/<paket>/json`, 27 Nov 2026 (pola sama dengan [S95]): ngboost 0.6.1 (Apache-2.0) · quantile-forest 1.5.0 (Apache-2.0) · river 0.27.0 (BSD-3) · SALib 1.6.0 (MIT) · pyabc 0.13.1 (BSD-3) · sbi 0.27.0 (Apache-2.0) · filterpy 2.0.0 (MIT) · ruptures 1.1.10 (BSD-2) · statsmodels 0.15.0 (BSD-3) · pymc 6.4.0 (Apache-2.0) · highspy 1.16.0 (MIT) · ortools 9.15.6755 (Apache-2.0) · simpy 4.1.2 (MIT) · ollama 0.6.3 (MIT) · pydantic 2.14.4 (MIT) · bfcl-eval 2026.3.23 (Apache-2.0). Tidak ada GPL/AGPL. **Hindari** `bayesian-changepoint-detection` 0.2.dev1 (2019, tanpa lisensi).
