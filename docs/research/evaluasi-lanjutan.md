# Evaluasi lanjutan: menutup celah rapor evaluasi + dampak ke neraca susu

Rapor cara evaluasi (slide TD 14) menandai 6 celah: pembanding belum yang terkuat, metode hari H dipilih setelah melihat hasil uji, ketahanan saat tombol tidak lengkap belum diuji, rentang hari H belum diuji di data baru, uji lab kalah di ≤ 15 mnt, dan dampak ke keputusan belum diukur. Dokumen ini menjalankan **simulasi per indikator** untuk menutup celah itu, lalu menambah 3 indikator dampak dari mesin kecukupan susu mingguan.

Skrip: `backend/research/run_lanjutan.py` (subperintah `antrean`, `lab`, `hari_h`, `mingguan`). Keluaran angka: `backend/research/out/lanjutan_*.json` (tidak di-commit, turunan data mitra).

```bash
cd backend
uv run --group research python -m research.run_lanjutan <antrean|lab|hari_h|mingguan> /path/ke/dataset
```

## Aturan uji yang dipakai di semua indikator

- **Data:** riwayat 9.200 truk Mei–Okt 2026 (file 03 + 04).
- **Pembagian waktu:** model/metode dipilih dari validasi Jul+Agu, lalu diuji **sekali** di Sep+Okt (3.051 truk) yang tidak pernah dilihat. Model dilatih ulang tiap bulan dengan data sebelumnya.
- **Tebakan dibulatkan ke menit** (sama dengan tampilan aplikasi).
- **Uji statistik:** rentang 95% dan p dari undi ulang per hari (3.000×); koreksi Holm bila ada beberapa uji utama.
- **Dampak (D1–D3):** 25 minggu riwayat (3 Mei – 25 Okt) diputar ulang dengan **mesin produk** (`predict_frame` + aturan neraca), hanya memakai jam asli yang sudah terjadi pada tiap titik waktu. Lama tahap = median farm (tanpa model), supaya tidak ada kebocoran dan hasilnya konservatif.

## Ringkasan hasil

| # | Indikator | Hasil | Arti |
|---|---|---|---|
| U1 | Tahap antrean vs pembanding terkuat | **simulasi antrean menang di 3 dari 3 tahap** melawan juara ML (p Holm ≤ 0,006) | produk sudah benar memakai simulasi untuk antrean; "−82% antre bay" sebaiknya dikutip sebagai keunggulan **simulasi** (−84% vs median per farm) |
| U2 | Metode hari H dipilih dari validasi | Berangkat → **Hibrida**; Tiba & Lab lolos → **ML + simulasi**. Semua tetap nyata lebih baik dari median + simulasi: −6,5% / −3,6% / −17,6% | klaim aman turun dari "−7…−22%" menjadi "−4…−18%"; produk sekarang memakai hibrida di ketiganya |
| U3 | Ketahanan tombol telat / terlewat | tombol telat 5–30 mnt: meleset naik ≤ 2,3 mnt. Truk berhenti dicatat (10%): saat Tiba ML + simulasi 14,1 → **17,0** mnt, hibrida 14,3 → **15,1** mnt | hibrida lebih tahan → tetap pakai hibrida; truk yang "macet" di aplikasi perlu ditangani |
| U4 | Rentang hari H di bulan baru + undi ulang per minggu | dikalibrasi September, diuji Oktober: cakupan **81–84%** (target 80%); undi ulang per minggu tidak mengubah kesimpulan | rentang "± menit" boleh dikutip |
| U5 | Uji lab di ≤ 15 mnt | median **nyata lebih baik** dari XGBoost di ≤ 15 mnt (+1,2 poin), rata-rata sama | uji lab sebaiknya median |
| D1 | Ketepatan neraca mingguan | rencana statis meleset **2,80%** (±257 ribu L/minggu); LactIQ + faktor volume **0,14%** sejak awal minggu | sumber meleset utama = volume, bukan jam |
| D2 | Deteksi kekurangan (lab gagal 3%) | LactIQ + faktor volume menangkap **92,8%** minggu yang kurang (alarm palsu 1,8%); cek sekali sehari 40,7%; rencana H-3 0% | cek otomatis tiap kejadian + faktor volume +2,88% |
| D3 | Susu dihitung di minggu yang benar | truk salah minggu: rencana **12** → saat Tiba **6** → saat Lab lolos **2** (25 minggu, 8.756 truk) | kasus K4 jarang; setelah Tiba hampir semua tepat |

## Temuan sampingan: simulator membuat truk yang belum tiba menyalip

Saat menguji U1, "median + simulasi" untuk tunggu timbang ternyata **lebih buruk** (1,14 mnt) dari median per farm (0,97 mnt), padahal simulasi memutar ulang riwayat 100% tepat. Penyebabnya: truk yang sudah lewat perkiraan tiba tapi belum menekan Tiba diberi jam tiba = "sekarang", jadi seri dengan truk yang baru menekan Tiba. Urutan seri mengikuti ETA, sehingga truk yang **belum datang** bisa mendahului di antrean timbang (+4 mnt untuk truk yang sudah datang).

**Perbaikan (produk + riset):** di antrean, truk yang belum tiba paling cepat tiba menit berikutnya (`predict_frame`, `sim_remaining`). Jam perkiraan tiba yang ditampilkan tidak berubah. Tes: `test_truk_belum_tiba_tidak_menyalip_truk_yang_sudah_tiba`. Setelah perbaikan, tunggu timbang "median + simulasi" turun dari 1,14 ke **0,10 mnt**.

## U1 · Tahap antrean melawan pembanding terkuat

**Pertanyaan.** Keunggulan ML di tahap antrean (−82% antre bay, −68% tunggu timbang) diukur melawan median per farm yang **tidak tahu antrean**. Apakah ML masih menang melawan cara yang sadar antrean?

**Cara simulasi.** Untuk tiap truk uji, pada jam tahap itu mulai (tiba / timbang / lab lolos), simulasi antrean diputar dari kondisi nyata saat itu: jam asli semua truk yang sudah terjadi, lama tahap yang belum terjadi = median farm bulan-bulan sebelumnya. Tebakan = jam selesai tahap menurut simulasi − jam mulai.

**Pembanding.** Median per farm (pembanding lama), median + simulasi (pembanding terkuat), juara ML (dipilih dari validasi).

| Tahap (hari H) | Median per farm | **Median + simulasi** | Juara ML | ML − simulasi [95%] | p Holm |
|---|---|---|---|---|---|
| Tunggu timbang (saat tiba) | 0,97 | **0,10** | CatBoost 0,31 | +0,21 [+0,17; +0,25] | 0,000 |
| Jalan + antre titik sampel (saat timbang) | 1,21 | **0,47** | CatBoost 0,61 | +0,14 [+0,11; +0,18] | 0,000 |
| Antre bay (saat lab lolos) | 21,83 | **3,47** | Gabungan boosting 3,92 | +0,45 [+0,14; +0,73] | 0,006 |

Satuan: meleset rata-rata (menit), 3.051 truk Sep+Okt. Positif = ML lebih buruk.

**Kesimpulan.** Di tahap antrean, aturan antrean yang diputar dari kondisi nyata lebih tepat daripada model mana pun. Produk sudah memakai simulasi untuk antrean (timbang, titik sampel, bay), jadi pilihan itu terbukti. Kutipan yang aman: "simulasi antrean LactIQ menebak lama antre bay meleset 3,5 mnt, dibanding 21,8 mnt dengan median per farm (−84%)".

## U2 · Metode hari H dipilih dari validasi, bukan dari hasil uji

**Pertanyaan.** Di riset awal, juara tiap metode dipilih dari validasi, tapi *metode* yang dipakai produk (hibrida) dipilih setelah melihat hasil uji. Kalau metode juga dipilih dari validasi, apa yang terpilih, dan apakah tetap menang?

**Cara.** Untuk tiap tombol, 4 metode menebak sisa menit sampai susu siap:
- **Median + simulasi:** simulasi antrean dari kondisi nyata, lama tahap = median farm (pembanding terkuat).
- **ML + simulasi:** sama, lama tahap = juara ML per tahap.
- **Langsung:** model menebak sisa menit dari status antrean.
- **Hibrida:** seperti langsung + hasil median + simulasi sebagai fitur.

Metode dipilih dari meleset rata-rata **Jul+Agu** (model dilatih ulang tiap bulan), lalu diuji **sekali** di Sep+Okt. Simulator yang dipakai sudah diperbaiki (lihat "Temuan sampingan").

| Tombol | Validasi Jul+Agu: median+sim · ML+sim · langsung · hibrida | Terpilih | Uji Sep+Okt: median+sim → terpilih | Selisih [95%, undi per hari] | Selisih [95%, undi per minggu] |
|---|---|---|---|---|---|
| Berangkat | 25,53 · 25,22 · 24,64 · **24,07** | Hibrida | 25,29 → **23,65** (−6,5%) | −1,64 [−2,06; −1,22] | −1,64 [−2,00; −1,26] |
| Tiba | 14,22 · **13,83** · 14,58 · 14,23 | ML + simulasi | 14,60 → **14,08** (−3,6%) | −0,52 [−0,69; −0,36] | −0,52 [−0,69; −0,38] |
| Lab lolos | 6,36 · **5,14** · 5,89 · 5,19 | ML + simulasi | 6,48 → **5,34** (−17,6%) | −1,14 [−1,27; −1,01] | −1,14 [−1,27; −1,03] |

Semua p < 0,001. Di Tiba, metode terpilih juga lebih sering meleset ≤ 15 mnt (+2,3 poin); di Lab lolos +1,2 poin.

Pembanding "rencana lama 97 mnt" saat Tiba meleset 30,98 mnt, jadi metode terpilih **−55%**.

**Kesimpulan.** Dipilih secara jujur pun, ML tetap nyata lebih baik dari pembanding terkuat di ketiga tombol, tapi selisihnya lebih kecil dari klaim lama (−4% s/d −18%, bukan −7% s/d −22%). Penyebabnya: perbaikan simulator membuat pembandingnya sendiri lebih kuat (median + simulasi saat Tiba 15,44 → 14,60 mnt). Hibrida hanya terpilih di Berangkat. Di Lab lolos hibrida sebenarnya sedikit lebih tepat di uji (5,06), tapi itu baru terlihat setelah melihat hasil uji, jadi tidak boleh jadi dasar memilih. Alasan yang sah untuk tetap memakai hibrida datang dari U3 (ketahanan), bukan dari hasil uji ini.

## U3 · Ketahanan saat tombol telat ditekan atau terlewat

**Pertanyaan.** Semua uji sebelumnya memakai jam tombol yang sempurna. Di pabrik, PPIC kadang menekan tombol terlambat atau lupa. Seberapa turun ketepatannya?

**Cara simulasi.** Catatan tombol **truk lain** di data uji diganggu (truk yang ditebak tetap memakai jam aslinya), lalu tebakan sisa menit sampai susu siap dihitung ulang:
- **Telat ditekan:** tiap catatan, dengan peluang 10/20/30%, tercatat 5–30 mnt setelah kejadian (jam = jam klik, seperti di produk).
- **Terlewat:** tiap truk, dengan peluang 10/20/30%, berhenti dicatat setelah tombol acak; tombol sisanya tidak pernah ditekan.
- Seperti di produk, jam yang belum tercatat diisi jam rencana sebelum fitur hibrida dihitung. Model dilatih dengan data bersih (tidak tahu ada gangguan).

Meleset rata-rata (mnt), uji Sep+Okt:

| Tombol | Gangguan | Median + simulasi | ML + simulasi | Hibrida |
|---|---|---|---|---|
| Tiba | lengkap | 14,60 | **14,08** | 14,29 |
| | telat 10 / 20 / 30% | 15,09 / 15,41 / 15,84 | 14,59 / 15,06 / 15,41 | 14,63 / 14,77 / 15,12 |
| | terlewat 10 / 20 / 30% | 17,47 / 21,99 / 27,31 | 17,04 / 21,61 / 26,88 | **15,05 / 16,40 / 18,16** |
| Lab lolos | lengkap | 6,48 | 5,34 | **5,06** |
| | telat 10 / 20 / 30% | 7,16 / 8,03 / 8,59 | 6,04 / 6,97 / 7,63 | 5,90 / 6,71 / 7,32 |
| | terlewat 10 / 20 / 30% | 7,83 / 8,90 / 10,15 | 6,86 / 7,96 / 9,27 | **6,15 / 6,86 / 7,62** |
| Berangkat | lengkap | 25,29 | 24,97 | **23,65** |
| | telat 30% | 25,42 | 25,12 | 23,59 |
| | terlewat 30% | 26,83 | 26,50 | **23,81** |

**Kesimpulan.**
- **Tombol telat ditekan** hanya sedikit mengganggu: meleset naik paling banyak ±2,3 mnt (Lab lolos, 30% catatan telat).
- **Tombol terlewat** merusak metode berbasis simulasi: truk yang berhenti dicatat dianggap masih di antrean (menempati timbangan, titik sampel, atau bay), jadi antrean semu menumpuk. Saat Tiba, 10% truk terlewat sudah menaikkan meleset ML + simulasi dari 14,1 ke 17,0 mnt.
- **Hibrida jauh lebih tahan** (14,3 → 15,1 mnt pada 10% terlewat), karena model belajar mengoreksi hasil simulasi dengan status antrean.
- Jadi walau validasi U2 memilih ML + simulasi untuk Tiba dan Lab lolos (selisih 0,2–0,3 mnt saat tombol lengkap), **hibrida lebih aman untuk pabrik nyata**. Produk sekarang memakai hibrida, jadi tidak perlu diubah.
- Produk juga perlu menangani truk yang "macet": kalau langkah berikutnya sudah lewat jauh dari perkiraan, tandai di halaman Penerimaan dan jangan dihitung sebagai antrean di simulasi (seperti aturan "anggap sesuai rencana" untuk truk tanpa catatan).

## U4 · Rentang "± menit" hari H di bulan baru + undi ulang per minggu

**Pertanyaan.** Rentang P10–P90 hari H dulu dihitung dari data uji sendiri. Apakah rentang itu tetap memuat 8 dari 10 truk di bulan yang belum pernah dilihat? Dan apakah rentang 95% berubah kalau undian ulang dilakukan per minggu (antrean bisa menyambung lewat tengah malam)?

**Cara.** Sisa tebakan metode terpilih di **September** dipakai untuk menetapkan batas P10 dan P90. Batas itu lalu diuji di **Oktober**: berapa persen truk jatuh di dalamnya. Uji keunggulan U2 diulang dengan undian per minggu (9 minggu uji, dibanding 62 hari), selain per hari.

| Tombol | Rentang dari September | Cakupan Oktober (target 80%) |
|---|---|---|
| Berangkat | −36 / +40 mnt | **82,2%** |
| Tiba | −17 / +29 mnt | **80,9%** |
| Lab lolos | −8 / +7 mnt | **83,8%** |

**Kesimpulan.** Rentang tetap tepat di bulan baru (81–84%, sedikit lebih lebar dari perlu). Undian per minggu menghasilkan rentang 95% yang hampir sama dengan undian per hari (tabel U2), jadi anggapan "antar hari saling bebas" tidak mengubah kesimpulan. Catatan: 9 minggu adalah sampel kecil, jadi rentang per minggu hanya pemeriksaan arah, bukan pengganti.

## U5 · Uji lab: median, regresi kuantil, atau ML?

**Pertanyaan.** Rapor mencatat ML uji lab seri di rata-rata tapi kalah di "% meleset ≤ 15 mnt". Apakah lebih baik kembali ke median, atau memakai regresi kuantil?

**Cara.** Tebakan uji Sep+Okt dari riset per tahap (sudah tersimpan), dibandingkan dengan median per farm pada dua ukuran: rata-rata meleset dan % truk meleset ≤ 15 mnt; undi ulang per hari, Holm untuk 4 uji.

| Mode | Model | Meleset rata-rata | ≤ 15 mnt | Selisih ≤ 15 mnt vs median [95%] | p Holm |
|---|---|---|---|---|---|
| Rencana H-1 | Median per farm | 9,75 | 90,7% | | |
| | Regresi kuantil | 9,77 | 90,2% | −0,49 [−1,02; +0,03] | 0,152 |
| | XGBoost (juara) | 9,75 | 89,5% | **−1,15** [−1,72; −0,59] | **0,000** |
| Hari H | Median per farm | 9,75 | 90,7% | | |
| | Regresi kuantil | 9,77 | 90,5% | −0,23 [−0,71; +0,26] | 0,397 |
| | XGBoost (juara) | 9,74 | 89,4% | **−1,25** [−1,82; −0,73] | **0,000** |

**Kesimpulan.** Lama uji lab di data diundi acak (22–105 mnt), jadi tidak ada model yang lebih tepat dari median, dan XGBoost nyata lebih sering meleset jauh. **Usul:** uji lab memakai median farm (rata-rata sama, ≤ 15 mnt +1,2 poin). Ini menyimpang dari aturan pemilik "ML kecuali median menang nyata" yang hanya melihat rata-rata, jadi perlu keputusan pemilik.

## D1 · Ketepatan neraca mingguan sepanjang minggu

**Pertanyaan.** Seberapa tepat angka "susu tersedia minggu ini" yang dilihat PPIC, dari awal sampai akhir minggu?

**Cara simulasi.** Tiap minggu riwayat diputar ulang tiap 3 jam. Pada tiap titik, mesin produk hanya diberi jam asli yang sudah terjadi, lalu menghitung pasokan minggu itu:
`volume resmi truk yang sudah timbang keluar + volume rencana truk lain yang perkiraan susu siapnya jatuh di minggu itu`.
Dibandingkan dengan pasokan sebenarnya (volume resmi semua truk yang susunya siap di minggu itu).

**Pembanding.**
- **Rencana statis:** angka H-3 dari jadwal saja, tidak berubah sepanjang minggu (cara cek sekali sebelum minggu mulai).
- **LactIQ:** mesin produk sekarang.
- **LactIQ + faktor:** sama, tapi volume truk yang belum timbang dikali 1,0288 (volume resmi rata-rata +2,88% dari rencana; stabil tiap bulan: +2,86% s/d +2,93%).

Galat mutlak rata-rata pasokan mingguan (%), 25 minggu (rata-rata 350 truk, ±9,19 juta L per minggu):

| Hari ke- (06.00) | 0 | 1 | 2 | 3 | 4 | 5 | 6 | 7 (akhir) |
|---|---|---|---|---|---|---|---|---|
| Rencana statis | 2,80 | 2,80 | 2,80 | 2,80 | 2,80 | 2,80 | 2,80 | 2,80 |
| LactIQ | 2,81 | 2,42 | 2,01 | 1,61 | 1,21 | 0,80 | 0,41 | 0,00 |
| **LactIQ + faktor** | **0,14** | **0,14** | **0,14** | **0,14** | **0,13** | **0,13** | **0,12** | **0,00** |

Semua galat bertanda negatif (pasokan diremehkan): truk selalu membawa ±2,9% lebih banyak dari rencana.

**Kesimpulan.** Jam susu siap sudah cukup tepat untuk neraca mingguan; yang membuat meleset adalah **volume**. Dengan faktor volume, neraca meleset ±0,14% (±12,5 ribu L ≈ ½ truk per minggu) sejak hari pertama, dibanding ±257 ribu L (±10 truk) dengan rencana statis.

## D2 · Deteksi kekurangan susu (Monte Carlo lab gagal)

**Pertanyaan.** Kalau truk gagal lab, apakah LactIQ memberi tahu bahwa susu minggu ini akan kurang, seberapa awal, dan seberapa sering alarmnya palsu?

**Cara simulasi.**
1. Kebutuhan tiap minggu disetel seperti minggu 1 November: rencana H-3 = **lebih 111.329 L** dengan stok awal 204.900 L.
2. Tiap truk gagal lab dengan peluang *q* (1% atau 3%; riset E4 memakai 3%), diketahui pada jam lab aslinya; susunya = 0 L.
3. **Kurang nyata** = stok + volume resmi truk yang lolos dan siap minggu itu < kebutuhan.
4. Status LactIQ dihitung tiap 3 jam (mendekati "setiap tombol"; mesin produk, hanya data yang sudah terjadi). "Merah" = selisih < 0. Titik Minggu 06.00 berikutnya tidak dihitung (sudah terlambat).
5. Pembanding cek manual: mesin yang sama, tapi hanya dilihat sekali sehari pukul 06.00.
6. 25 minggu × 400 undian = **10.000 skenario** per *q*.

**Ukuran.** Terdeteksi = minggu yang benar-benar kurang dan sempat merah sebelum Minggu 06.00. Alarm palsu = minggu yang akhirnya cukup tapi sempat merah. Jam peringatan = sisa jam sampai akhir minggu saat pertama kali merah.

Hasil untuk gagal lab 3% (kurang nyata di **14,2%** skenario):

| Cara | Terdeteksi | Alarm palsu | Jam peringatan (median · P10) |
|---|---|---|---|
| Rencana H-3 saja | 0% | 0% | — |
| LactIQ tanpa faktor, tiap 3 jam | 97,7% | 11,6% | 75 jam · 18 jam |
| LactIQ tanpa faktor, sekali sehari | 75,9% | 6,4% | 72 jam · 24 jam |
| **LactIQ + faktor volume, tiap 3 jam** | **92,8%** | **1,8%** | 21 jam · 6 jam |
| LactIQ + faktor volume, sekali sehari | 40,7% | 0,2% | 24 jam · 24 jam |

Gagal lab 1%: kurang nyata hanya 1 dari 10.000 skenario (kelebihan volume +2,9% menutupinya), jadi tidak bermakna untuk diukur.

**Kesimpulan.**
- Cek sekali di H-3 tidak pernah tahu kejadian di dalam minggu. LactIQ menangkap 93–98% minggu yang kurang.
- **Cek otomatis setiap kejadian adalah sumber dampak terbesar:** dengan mesin yang sama dan akurat (pakai faktor), cek sekali sehari hanya menangkap 41%, karena kekurangan sering baru pasti di hari terakhir.
- Tanpa faktor volume, LactIQ terlalu pesimis: 1 dari 9 minggu yang sebenarnya cukup sempat merah. Dengan faktor, alarm palsu turun ke 1,8%, tapi peringatan datang lebih dekat ke akhir minggu (median 21 jam), karena kekurangan memang baru pasti setelah cukup banyak truk gagal.
- Apakah 21 jam cukup untuk minta truk tambahan bergantung pada waktu tanggap farm: belum ada di data, perlu ditanyakan ke mentor.

## D3 · Susu dihitung di minggu yang benar (kasus K4)

**Pertanyaan.** Seberapa sering susu satu truk dihitung di minggu yang salah karena siap dekat batas Minggu 06.00?

**Cara.** Untuk 8.756 truk yang susunya siap di 25 minggu uji, minggu tebakan dibandingkan dengan minggu sebenarnya pada 4 titik: rencana H-3, saat Berangkat, saat Tiba, saat Lab lolos (simulasi antrean dari kondisi nyata, median farm).

| Saat | Truk salah minggu | Liter |
|---|---|---|
| Rencana H-3 | 12 | 318 ribu |
| Saat Berangkat | 14 | 377 ribu |
| Saat Tiba | 6 | 156 ribu |
| Saat Lab lolos | 2 | 57 ribu |

**Kesimpulan.** Salah minggu jarang (±½ truk per minggu di rencana). Setelah truk tiba dan lolos lab, hampir semuanya tepat. Saat Berangkat belum lebih baik dari rencana karena lama perjalanan dan telat berangkat di data acak.

## Kalimat aman untuk juri

- "Metode hari H kami pilih dari bulan validasi, lalu diuji sekali di 2 bulan berikutnya. Tebakan jam susu siap tetap nyata lebih tepat dari simulasi berbasis median: 4% sampai 18%, dan 55% lebih tepat dari rencana lama 97 menit."
- "Di tahap antrean kami membandingkan ML dengan simulasi antrean yang sadar kondisi nyata. Simulasi menang di semua tahap, jadi produk memakai simulasi: lama antre bay meleset 3,5 mnt, dibanding 21,8 mnt dengan cara median."
- "Kami juga menguji kalau PPIC lupa menekan tombol: dengan 10% truk tidak tercatat lengkap, tebakan susu siap saat Tiba hanya bergeser dari 14,3 ke 15,1 menit."
- "Neraca susu mingguan LactIQ meleset ±0,14% sejak awal minggu, dibanding ±2,8% kalau hanya memakai rencana."
- "Dalam 10.000 skenario lab gagal 3%, LactIQ menangkap 93% minggu yang kekurangan susu dengan alarm palsu 1,8%. Cek sekali sebelum minggu mulai tidak menangkap satu pun, dan cek manual sekali sehari hanya 41%."

## Batasan

- Data mitra terlihat dibangkitkan (pola rapi, jeda tetap). Angka dampak perlu dibuktikan di pabrik lewat uji coba bayangan.
- D2 memakai kebutuhan buatan (lebih rencana 111.329 L, seperti minggu 1 November) karena riwayat tidak punya plan mingguan. Efek truk gagal pada antrean truk lain diabaikan.
- D1–D3 memakai median farm (bukan ML) di mesin produk; ML hari H hanya memperkecil meleset jam beberapa menit, jadi pengaruhnya ke neraca mingguan kecil.
- Dampak ke jadwal produksi (order telat, mesin menganggur) belum diuji di sini: butuh penjadwal CP-SAT (prototipe E16/E17 belum ada di repo).

## Usulan ke produk (menunggu keputusan pemilik)

1. **Faktor volume +2,88%** untuk truk yang belum timbang keluar di neraca mingguan: neraca meleset 2,8% → 0,14%, alarm palsu 11,6% → 1,8% (deteksi 97,7% → 92,8%).
2. **Uji lab memakai median farm**: rata-rata sama, ≤ 15 mnt +1,2 poin.
3. **Tetap memakai hibrida** di ketiga tombol: saat tombol lengkap selisihnya dengan ML + simulasi hanya 0,2–0,3 mnt, tapi hibrida jauh lebih tahan saat tombol terlewat (U3).
4. **Tangani truk yang macet:** truk yang langkah berikutnya sudah lewat jauh dari perkiraan diberi tanda di Penerimaan dan tidak dihitung sebagai antrean di simulasi.
5. **Latih ulang model hibrida** setelah perbaikan simulator (`uv run --group research python -m app.ml.train`), karena fitur simulasinya sedikit berubah.
