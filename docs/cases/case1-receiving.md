# Receiving LactIQ: keputusan final (untuk tim)

Ringkasan hasil diskusi receiving. Jadwal produksi: [case2-jadwal-produksi.md](case2-jadwal-produksi.md).

## Inti dalam 5 poin

1. **Jadwal truk dari industri dipakai apa adanya.** Satu pengecualian (disetujui mentor): truk yang belum berangkat boleh **dimajukan ke bay yang kosong** (paling banyak 60 menit, bisa diatur) atau **dimundurkan dari jam ramai** supaya tidak antre bay, setelah PPIC menyetujui (lihat [Atur jam berangkat](#atur-jam-berangkat-supaya-bay-tidak-bentrok)). Selebihnya **jadwal produksi yang menyesuaikan** dengan kedatangan susu.
2. **LactIQ memperkirakan kapan susu tiap truk siap dipakai**, dari kebiasaan nyata di data riwayat (truk rata-rata tiba ±1 jam setelah ETA surat jalan).
3. **Telat biasa tidak perlu ditangani**: selalu tertutup stok susu yang ada.
4. **Yang ditangani hanya kasus di luar perkiraan**: lab tidak lolos, truk tidak datang / terlambat jauh, susu seminggu kurang. Akibatnya order **mundur**. Kebalikannya, truk datang lebih awal bisa membuat order **maju**.
5. **Semua perubahan jadwal berupa usulan.** PPIC yang menyetujui. Supervisor hanya memantau.

## Siapa memakai apa

| Peran | Yang dilakukan |
|---|---|
| **PPIC** | semua: upload, kunci blok, tekan tombol truk, pilih bay & tangki, setujui usulan |
| **Supervisor** | hanya melihat + ringkasan eksekutif |

## Alurnya, 5 langkah

```mermaid
flowchart LR
    A["① Awal bulan<br/>Upload jadwal truk"] --> B["② H-3<br/>Upload plan + cek susu"]
    B --> C["③ H-1<br/>Kunci blok 3 hari"]
    C --> D["④ Hari H<br/>Kelola truk"]
    D --> E["⑤ Akhir hari<br/>Ringkasan"]
```

### ① Awal bulan: upload jadwal truk

- Upload Excel jadwal truk sebulan.
- **Format file = format mitra** (sheet `Future Supply`, 6 kolom): `delivery_id, delivery_note_no, farm_id, planned_departure_time, planned_volume_l, eta_delivery_note`. Jam di Excel = WIB, disimpan UTC. Satu baris salah → tidak ada yang disimpan; LactIQ menampilkan baris + kolom + alasan. Upload ulang mengganti jadwal di rentang hari yang sama, kecuali truk yang sudah punya jam asli dari tombol.
- **Data asli mitra baru 2 minggu:** `04_Milk_Receiving_Plan.xlsx`, sheet Future Supply, 448 truk (3 farm), 1–14 Nov.
- **File impor bulanan yang kita pakai** (dibuat `backend/scripts/make_truck_schedule_nov.py`, folder `dataset/import/` tidak di-commit):

| File | Isi | Truk |
|---|---|---|
| `jadwal_truk_november.xlsx` | 1–14 Nov asli; 15–30 Nov melanjutkan pola yang terbaca dari data asli (32 truk/hari, ETA tiap 45 menit, giliran FARM-01→02→03, volume per slot) | 960 |
| `jadwal_truk_november_padat.xlsx` | skenario demo antrean: hari-hari utuh riwayat Mei–Okt (±50 truk/hari) dipetakan ke 1–30 Nov | 1.491 |

*Dengan cara tim, file utama tidak pernah antre bay (susu siap 97 menit); file padat membuat 57% truk antre bay rata-rata 32 menit.*
- LactIQ menambahkan **ETA LactIQ** ke tiap truk.

**Perkiraan tiba dihitung dua tahap.** Sejak 27 Nov memakai **model ML per tahap** (juara riset, `backend/app/ml/champions.json`). Untuk ETA hasilnya seri dengan median karena telat berangkat di data acak; ML tetap dipakai sesuai keputusan pemilik (median hanya dipakai kalau median menang nyata). Bukti: [ml-vs-median-receiving.md](../research/ml-vs-median-receiving.md). Angka median di bawah tetap berlaku sebagai pembanding dan cadangan bila model belum dilatih.

| Kapan | Rumus | FARM-01 · FARM-02 · FARM-03 |
|---|---|---|
| Sebelum truk berangkat | ETA surat jalan + rata-rata telat farm | +62 · +63 · +61 menit |
| Setelah tombol **Berangkat** | jam berangkat aktual + rata-rata waktu tempuh | 109 · 169 · 208 menit |

*Catatan cara hitung (median 9.200 trip riwayat Mei–Oktober, per farm):*

| Angka | Rumus |
|---|---|
| Median telat (62 / 63 / 61) | tiba aktual − ETA surat jalan |
| Median tempuh (109 / 169 / 208) | tiba aktual − berangkat aktual |

Artinya, di kenyataan truk rata-rata tiba ±1 jam setelah ETA surat jalan.

Contoh FARM-01:

| | Jam | Dari mana |
|---|---|---|
| Rencana berangkat | 04.33 | Excel jadwal truk |
| ETA surat jalan | 06.03 | Excel jadwal truk |
| **ETA LactIQ** | **07.05** | 06.03 + 62 menit |
| Perkiraan setelah tombol Berangkat ditekan 05.03 | **06.52** | 05.03 + 109 menit tempuh |

**Selisih dari perkiraan menentukan dampaknya ke produksi:**

| Truk tiba | Contoh | Dampak ke produksi | Ditangani di |
|---|---|---|---|
| Sedikit lebih awal / lambat | contoh di atas: ±13 menit lebih awal | **aman**, jadwal tetap | — |
| Jauh lebih awal (mis. 60 menit) | susu siap lebih cepat | **maju**, hanya kalau ada order yang sedang menunggu susu truk ini | ④ hari H |
| Jauh lebih lambat (mis. 60 menit) | lewat 30 menit dari perkiraan → tanda 🔴 Terlambat | **mundur**, kalau susunya kurang saat order mulai | ④ hari H |

#### Atur jam berangkat supaya bay tidak bentrok

**Dasar:** mentor: truk yang **belum berangkat** boleh dimundurkan jam berangkatnya supaya antrean bay teratur ("hulu teratur, hilir ikut teratur"); 28 Nov mentor juga menyetujui truk **dimajukan** ke jam yang bay-nya kosong. Keputusan pemilik: yang dihindari antre truk di pabrik; sopir dianggap patuh; tidak ada batas mundur; batas maju = Pengaturan › Aturan & batas › **Batas truk dimajukan** (bawaan 60 menit, 0 = mundur saja).

**Masalahnya di riwayat Mei–Okt:** antre bay rata-rata 22 menit, 29% truk antre > 30 menit. Penyebabnya jadwal bergelombang: ±20 truk ber-ETA 06.00–08.00, padahal 4 bay hanya menerima ±1 truk tiap 13 menit (tiap truk memakai bay ±52 menit). Rata-rata bay hanya terpakai 45%, jadi masalahnya penumpukan, bukan kurang bay.

**Cara kerja** (`backend/app/services/bay_plan.py` + `backend/app/solver/bays.py`):

1. Perkiraan tiap truk memakai mesin yang sama dengan halaman Jadwal truk (ML per tahap + simulasi antrean, mode rencana).
2. CP-SAT memilih jam lolos lab baru tiap truk: **maju** ke bay yang masih kosong (paling banyak batas maju dari jadwal awal, tidak sebelum jam sekarang) atau **mundur** dari jam ramai, dengan total geser sekecil mungkin. Urutan masuk bay tetap (lolos lab duluan masuk duluan) dan bay dipakai bergiliran, jadi paling banyak 4 truk di bay bersamaan dan tidak ada yang menunggu.
3. Truk yang digeser mengubah antrean timbangan/titik sampel truk lain, jadi dihitung ulang (3 putaran) lalu sisa bentrok kecil dibereskan dengan geser mundur.
4. Truk yang sudah berangkat, tidak datang, atau jam berangkatnya sudah lewat (jam sekarang; di demo = jam demo) tidak digeser; truk lain diatur supaya truk itu tetap langsung dapat bay. Aturan ini dicek lagi saat **Terapkan**.

**Di aplikasi (Jadwal truk):**
- Setelah upload, kalau ada yang bentrok, usulan untuk seluruh rentang file langsung tampil. Setiap minggu juga punya banner antre bay dan tombol **Atur jam berangkat**.
- PPIC boleh menghapus centang atau mengubah jam per truk, lalu **Terapkan**. Jam berangkat dan ETA surat jalan bergeser bersama.
- Kartu truk menampilkan "Berangkat 04.06 (mundur 23 mnt)" atau "Berangkat 03.37 (maju 1 jam)", dan "Antre bay ≈ X mnt".
- Jam boleh maju paling banyak batas maju dari jadwal awal (dan tidak sebelum jam sekarang); mundur bebas. Mengembalikan ke jadwal awal = batal geser.
- Truk yang dimajukan sebelum 06.00 pindah ke hari produksi sebelumnya (susunya terhitung di hari itu; pabrik tetap jalan 24 jam).
- API: `GET /api/truck-schedule/bay-plan?mulai&sampai[&sekarang]` (usulan, belum mengubah apa pun) dan `POST /api/truck-schedule/bay-plan/apply[?sekarang]`. Halaman mengirim jam demo sebagai `sekarang`.

**Hasil (model ML asli, mode rencana):**

| File | Truk | Antre bay sekarang | Sesudah usulan | Dimajukan (median · p90 · maks) | Dimundurkan (median · p90 · maks) | Susu siap |
|---|---|---|---|---|---|---|
| `jadwal_truk_november.xlsx` | 960 | 0 truk | 0 | 0 | 0 | tetap |
| `jadwal_truk_november_padat.xlsx`, mundur saja | 1.491 | 847 truk · 777 jam | 0 | — | 848 (56 · 119 · 215 mnt) | rata-rata +1,6 mnt |
| `jadwal_truk_november_padat.xlsx`, dua arah (maju ≤ 60) | 1.491 | 847 truk · 777 jam | 0 | 460 (27 · 60 · 60 mnt) | 588 (29 · 75 · 166 mnt) | rata-rata −29,3 mnt |

Angka di atas = upload sebelum bulan berjalan (semua truk belum berangkat). Di demo, jam demo Rabu 11 Nov 10.30: upload file padat memajukan 280 truk dan memundurkan 376 truk (versi mundur saja: 532 truk dimundurkan); 316 truk sebelum jam demo tetap antre karena jam berangkatnya sudah lewat. Susu siap rata-rata −17,7 mnt.

**Benchmark Mei–Okt** (9.200 truk; rencana dari perkiraan ML, lalu diwujudkan dengan jam tiba dan lama tahap asli, detail di `docs/research/atur-jam-berangkat-dua-arah.md`): antre bay 22 → 5,4 mnt (mundur saja) dan 5,6 mnt (dua arah, maju ≤ 60). Mundur saja membuat susu siap rata-rata +20 mnt karena bay kadang menunggu truk; dua arah −11 mnt (31 mnt lebih awal dari mundur saja, rentang 95% 30–32), dengan total geser 34% lebih sedikit. Lewat 60 menit manfaatnya hampir tidak bertambah. Harganya: 30% truk berangkat rata-rata 30 menit lebih awal (farm harus siap), dan susu yang siap lebih awal diam lebih lama di tangki mentah kalau jadwal produksi tidak ikut maju. Saat hari H, usulan bisa dihitung ulang; truk yang sudah berangkat tidak ikut digeser.

### ② H-3: upload plan produksi 1 minggu + cek susu cukup

**Langkahnya:**
1. PPIC memilih **minggu ke berapa** (dropdown), misalnya Minggu 1 = 1–7 November.
2. PPIC meng-upload **Excel plan produksi 1 minggu**. Excel dianggap bersih; ada baris salah → tidak ada yang disimpan.
3. LactIQ menampilkan ringkasan dan mengecek susu.

**File yang di-upload:** satu file per minggu, format mitra (sheet `Proposed Planning`, 9 kolom: `proposal_id, week, week_start_sunday, sku_id, product_name, pack_size_ml, market, target_packs, target_volume_l`). Contoh: `dataset/import/target_sku_minggu1.xlsx` … `minggu4.xlsx` (minggu 1–2 asli dari file 06; minggu 3–4 dibuat dari pola minggu 1–2 oleh `backend/scripts/make_weekly_targets_nov.py`).

Jadwal truk minggu itu sudah ada dari upload bulanan ①. **Sisa minggu lalu:** minggu 1 = Opening Inventory 1 Nov 06.00 (file 02, 204.900 L setara susu segar). Minggu berikutnya dihitung LactIQ dari neraca volume; sampai neraca per tangki ada (#54, #55), dipakai **tersedia − kebutuhan minggu lalu** (minimal 0) dengan tanda **perkiraan**.

**Ringkasan yang ditampilkan LactIQ (minggu 1, data asli):**

| | Angka | Keterangan |
|---|---|---|
| Jumlah produk | 44 SKU | |
| Total target | 10.481.868 pack | |
| Volume produk | 6.564.465 L | total liter semua pack |
| **Kebutuhan susu segar** | **6.150.154 L** | Full Cream 100% susu; produk berperisa (cokelat, stroberi) hanya 90% susu |
| Susu dari truk minggu itu | 6.056.583 L | 221 truk yang susunya siap Minggu 06.00 – Minggu berikutnya 06.00 |
| Stok awal | 204.900 L | setara susu segar (isi tangki 210.000 L) |
| **Susu tersedia** | **6.261.483 L** | truk + stok awal |
| **Hasil** | ✅ **cukup, lebih ±111.300 L** | ≈ 4 truk cadangan |

Perhatikan: susu dari truk saja **kurang 93.571 L**. Yang menutup adalah **stok awal**.

**Neraca mingguan (halaman Rencana › Kecukupan susu):**

```
selisih = sisa minggu lalu + susu sudah diterima + susu akan datang − kebutuhan
          (volume resmi timbang keluar) (rencana truk lain)   (plan + mundur dari minggu lalu)
selisih ≥ 0 → cukup · selisih < 0 → tidak cukup (banner merah di semua halaman)
```

- **Jendela minggu:** Minggu 06.00 → Minggu berikutnya 06.00, menurut perkiraan jam susu siap tiap truk. Truk yang susunya siap lewat batas pindah ke minggu depan.
- **Truk lab tidak lolos / tidak datang** = 0 L.
- **Penyebab** ("Kenapa berubah sejak awal minggu"): rencana awal (jadwal + target yang diunggah), lalu tiap perubahan dengan liter dan daftar truk: selisih timbang, lab tidak lolos, tidak datang, susu siap lewat batas minggu, susu dari minggu lain, truk tambahan, target dikurangi / dimundurkan, mundur dari minggu lalu. Rencana awal + Σ penyebab = selisih sekarang.
- **Dihitung ulang** setiap tombol truk dan setiap keputusan.
- **Alert global:** satu banner merah untuk minggu berjalan (jam demo): "Susu minggu N kurang ±X L", penyebab terbesar, setara pack dan % kebutuhan, tombol **Lihat & atasi**. Tutup (×) menyembunyikannya sampai kekurangan bertambah. Kembali cukup → banner hilang + notifikasi hijau. Dialog Lab tidak lolos / Tidak datang menautkan ke halaman Kecukupan susu.

**Kalau tidak cukup**, PPIC memilih satu dari 3 cara (tanpa label "Disarankan"; tiap kartu menampilkan angka dampaknya):

| Pilihan | Yang dilakukan LactIQ |
|---|---|
| **Minta pasokan susu** | menghitung jumlah truk (kekurangan ÷ volume truk minggu itu, ±27.500 L) dan menaruhnya di jam ETA paling sepi minggu itu (berjarak ≥ 6 jam). PPIC boleh mengubah farm/jam lalu mengonfirmasi ke farm. Truk tambahan masuk Jadwal truk (`origin = tambahan`) dan memakai 10 tombol yang sama. |
| **Mundurkan order ke minggu depan** | potong rata (% sama tiap SKU), lalu pack yang dipotong ditambahkan ke minggu depan sebagai **hasil mundur** (`carried_packs`, `carried_from_week`, `decision_id`), terpisah dari target asli. Target minggu depan harus sudah diunggah. |
| **Kurangi target** | potong rata, tidak dipindah. |

Setiap keputusan dicatat (`milk_decision`: minggu, pilihan, jam, kekurangan, penyebab terbesar). **Hasil mundur terlihat di minggu berikutnya:** banner oranye "Termasuk X pack hasil mundur dari minggu N · keputusan PPIC [jam] · penyebab", kolom "+ Mundur dari minggu N" (chip oranye per SKU) di Plan mingguan, dan kotak kebutuhan yang dipecah (plan + mundur) di Kecukupan susu. Target asli tetap terbaca.

Di riwayat Mei–Oktober belum pernah ada susu kurang. Cek ini untuk berjaga-jaga.

### ③ H-1: kunci blok 3 hari

PPIC menekan **Kunci blok**. Di belakang layar LactIQ langsung membuat dua hal:
1. **Rencana tiap truk** (dijelaskan di bawah).
2. **Jadwal produksi:** target dipecah jadi **order yang dikunci per blok 3 hari**, dan order hanya ditaruh di jam yang susunya sudah siap. *Detailnya (pembagian blok, ukuran order) di dokumen jadwal produksi: [case2-jadwal-produksi.md](case2-jadwal-produksi.md).*

Setelah dikunci, jadwal **tidak diedit manual**. Perubahan hanya datang dari kejadian di hari H.

#### Rencana tiap truk

**Gambaran (data asli, blok 1, Minggu 1 November):**

| Truk | Farm | ETA surat jalan | Tiba | Timbang | Sampel | Lab lolos | Bay | Masuk bay | **Susu siap** |
|---|---|---|---|---|---|---|---|---|---|
| FUT-RDLV-00001 | FARM-01 | 06.04 | 07.06 | 07.06 | 07.13 | 08.01 | UB-01 | 08.01 | **08.43** |
| FUT-RDLV-00002 | FARM-02 | 06.49 | 07.52 | 07.52 | 07.59 | 08.47 | UB-02 | 08.47 | **09.29** |
| FUT-RDLV-00003 | FARM-03 | 07.34 | 08.35 | 08.35 | 08.42 | 09.30 | UB-03 | 09.30 | **10.12** |
| FUT-RDLV-00004 | FARM-01 | 08.19 | 09.21 | 09.21 | 09.28 | 10.16 | UB-04 | 10.16 | **10.58** |
| FUT-RDLV-00005 | FARM-02 | 09.04 | 10.07 | 10.07 | 10.14 | 11.02 | UB-01 | 11.02 | **11.44** |
| … | | | | | | | | | |

```
Rencana bay
UB-01 | 00001 08.01–08.43 | 00005 11.02–11.44 | 00009 ... |
UB-02 | 00002 08.47–09.29 | 00006 11.45–12.27 | ...
UB-03 | 00003 09.30–10.12 | 00007 ...
UB-04 | 00004 10.16–10.58 | 00008 ...
```

Blok 1 = 95 truk, **tidak ada antre** (truk November datang ±1 tiap 45 menit), bay terpakai merata (24 / 24 / 24 / 23 truk). Tangki tujuan (RMT) baru dipilih di hari H.

**Data master yang dipakai** (median riwayat 9.200 truk, file `03_Milk_Receiving_History.xlsx`, kecuali disebut lain):

| Tahap | Lama | Dihitung dari kolom | Kapasitas |
|---|---|---|---|
| Tiba | ETA surat jalan + 62 / 63 / 61 menit | `actual_arrival_time` − `eta_delivery_note` (file 04) | — |
| Ke timbangan | 4 menit | `weigh_in_time` − `actual_arrival_time` | 1 timbangan |
| Jalan ke titik sampel | 3 menit | `sampling_start_time` − `weigh_in_time` | — |
| Ambil sampel | 11 menit | `sampling_end_time` − `sampling_start_time` | 2 titik |
| Uji lab | 37 menit | `lab_release_time` − `sampling_end_time` | tidak antre |
| Pompa ke tangki | 42 menit | `degassing_end_time` − `bay_entry_time` | 4 bay (`asset_configuration.csv`) |
| Bay dibereskan | 10 menit | jarak pompa selesai → truk berikutnya masuk bay yang sama | — |

**Tiba sampai susu siap = 4 + 3 + 11 + 37 + 42 = 97 menit** (tanpa antre).

**Aturan bay:** lolos lab duluan, masuk duluan; pilih bay kosong yang paling lama kosong; kalau penuh, tunggu bay yang paling cepat selesai.

**Sejak 27 Nov (implementasi):** lama ambil sampel, uji lab, dan degassing ditebak model ML per tahap; antrean timbangan (1, 4 menit/truk), titik sampel (2), dan bay (4, bebas 10 menit setelah degassing) dihitung simulasi `backend/app/ml/simulate.py`. Simulasi ini memutar ulang riwayat 9.200 truk dengan tepat: timbang, sampel, dan lab 100% sama; masuk bay 93,4% sama (114 truk di riwayat menunggu bay tertentu ±16 menit tanpa aturan yang terbaca, lihat pertanyaan mentor). Degassing dibaca dari volume: meleset 3,3 menit vs 4,4 menit median.

Rencana ini **perkiraan**. Di hari H, jam asli dari tombol menggantikannya.

**Seberapa tepat?** Diuji ke September–Oktober 2026 (3.051 truk; model dilatih dengan bulan-bulan sebelumnya, dibandingkan dengan jam asli). Detail, rentang 95%, dan uji Holm: [ml-vs-median-receiving.md](../research/ml-vs-median-receiving.md).

| Saat perkiraan dibuat | Tiba: rata-rata meleset | Susu siap: rata-rata meleset |
|---|---|---|
| ETA surat jalan saja (cara lama) | 61,9 menit (selalu terlalu cepat ±1 jam) | — |
| Rencana H-1, median + simulasi | 31,2 menit | 46,5 menit |
| **Rencana H-1, ML + simulasi (sekarang)** | **31,2 menit** (seri) | **46,2 menit** (−0,3, belum nyata) |
| Setelah tombol **Berangkat** | lama perjalanan 13,4 menit (seri) | sisa 23,6 vs 25,3 menit median + simulasi (**−7%, nyata**) |
| Setelah tombol **Tiba** | — | 14,4 vs 15,4 menit (**−7%, nyata**); rencana lama 97 menit meleset 31,0 |
| Setelah **Lab lolos** | — | 5,1 vs 6,5 menit (**−22%, nyata**) |

Rentang P10–P90 yang ditampilkan ("± menit") cakupannya 79–83% di Oktober. Minggu 25–31 Okt dengan cara lama mereproduksi angka sebelumnya (tiba 29,8, susu siap 42,9 menit).

Artinya: rencana H-1 **tidak tepat per truk** (telat berangkat di data acak, tidak bisa ditebak model apa pun), tapi **tidak condong terlalu cepat atau terlalu lambat**, jadi cukup untuk menyusun jadwal blok. Ketepatan per truk didapat di hari H: setiap tombol membuat ML membaca antrean nyata saat itu, dan di sini ML terbukti lebih tepat dari median.

### ④ Hari H: kelola truk, lalu jadwal menyesuaikan

Hari H punya dua sisi: **PPIC mengelola truk** (tombol), dan **penjadwal (CP-SAT) menyesuaikan jadwal produksi** kalau ada yang meleset.

#### 1. Tombol per truk

10 tombol, ditekan berurutan (di luar urutan ditolak). **Jam = jam klik** (atau jam demo); tidak ada isian jam. Isian PPIC hanya berat, hasil lab, dan konfirmasi bay.

| # | Tombol | Isian | Yang terjadi |
|---|---|---|---|
| 1 | Berangkat | — | perkiraan tiba = jam berangkat + lama perjalanan (ML) |
| 2 | Tiba | — | bay **dipesan otomatis**; muncul pill "lebih awal X mnt" kalau tiba sebelum perkiraan |
| 3 | Timbang masuk | berat truk + susu (kg) | — |
| 4 | Sampel mulai | — | antre titik sampel (2 titik) |
| 5 | Sampel selesai | — | perkiraan hasil lab (±37 mnt) |
| 6 | Hasil lab | Lolos / Tidak lolos | tidak lolos → 0 L, cek kecukupan |
| 7 | Masuk bay | konfirmasi bay pesanan (bisa ganti bay kosong) | bay terisi; bay masih dipakai / < 10 mnt sejak degassing selesai → ditolak dengan saran bay kosong |
| 8 | Mulai degassing | — | degasser otomatis dari bay; susu siap = mulai + lama degassing (ML) |
| 9 | Selesai degassing | — | susu masuk pasokan; bay bebas 10 mnt kemudian |
| 10 | Timbang keluar | berat truk kosong (kg) | **volume resmi = timbang masuk − timbang keluar** (1 kg = 1 L) → cek kecukupan |

**Terlambat** (otomatis: sudah berangkat dan lewat 30 mnt dari perkiraan tiba, atau belum berangkat lewat 60 mnt dari rencana berangkat): tombol berikutnya jadi merah; PPIC cukup menekannya saat truk datang. Kalau truk batal: **Tidak datang** → 0 L.

**Lebih awal:** kalau truk tiba sebelum perkiraan dan ada bay kosong, muncul kartu **Rekomendasi: majukan susu** (Majukan / Abaikan). Majukan = bay kosong itu dipesan untuk truk ini dan keputusannya dicatat (`advanced_at`).

#### 2. Bongkar (unload): bay dan tangki

**Bay:** dipesan saat Tiba = bay **nomor terkecil** yang kosong saat perkiraan lab lolos (cocok 99,1% riwayat; ketepatan bay simulasi naik dari 25,0% ke 93,0%), dikonfirmasi di Masuk bay. Status bay di halaman Penerimaan: kosong · dipesan · terisi · bersih-bersih (10 menit setelah degassing). Kalau semua penuh, truk menunggu.

**Degasser & tujuan (master `asset_connections`, 100% riwayat):** UB-01/02 → DG-01 → tangki susu mentah (RMT-01/02/03); UB-03/04 → DG-02 → langsung thermizer (TH-01/02). Ditampilkan sebagai info jalur; tidak dipilih PPIC.

**Lab:** satu lab tanpa batas antrean (riwayat: lab tidak pernah antre). Tidak ada data master lab.

**Tangki susu mentah (RMT):** 3 tangki (80.000 / 70.000 / 60.000 L), semuanya tersambung ke kedua thermizer, jadi susu dari tangki mana pun bisa dipakai produksi apa pun.

| Aturan tangki | Isi |
|---|---|
| Batas simpan | RMT-01/02 12 jam, RMT-03 10 jam |
| **Umur susu campuran** | kalau susu baru dimasukkan ke tangki yang masih berisi, **umur seluruh isi tangki ikut susu yang lama** |
| Tangki kosong | wajib CIP 75 menit sebelum diisi lagi |

Karena umur ikut susu lama, LactIQ menyarankan tangki tujuan dengan urutan:
1. lewati tangki yang sedang CIP atau tidak muat 1 truk;
2. utamakan tangki yang isinya masih **muda** (umur < separuh batas simpan), supaya susu baru tidak "ikut tua";
3. kalau tidak ada, pakai tangki kosong yang sudah selesai CIP.

Produksi memakai tangki **paling tua** dulu. Alert muncul 2 jam sebelum isi tangki melewati batas simpan.

**Hitungan per tangki ada di receiving, hasilnya dipakai penjadwal:** receiving melacak isi, umur, dan CIP tiap tangki. Penjadwal menerima hasilnya sebagai jam siap tiap truk (sudah termasuk tunggu tangki) dan susu yang kedaluwarsa (dikurangi dari stok).

#### 3. Setiap kejadian → cek dampak → usulan

```mermaid
flowchart TD
    A["Tombol ditekan /<br/>truk ditandai Terlambat"] --> B["Hitung ulang kapan susu<br/>tiap truk siap"]
    B --> C{"Susu cukup saat<br/>tiap order mulai?"}
    C -- "ya" --> OK["✅ Aman<br/>jadwal tetap"]
    C -- "tidak" --> D["Penjadwal menyusun ulang<br/>order yang terdampak saja"]
    D --> U["Usulan + ringkasan LLM<br/>di halaman receiving"]
    U --> P{"PPIC"}
    P -- "Setujui" --> NEW["Jadwal baru berlaku"]
    P -- "Tolak" --> OLD["Jadwal lama tetap"]
```

Cara penjadwal menyusun ulang:
- hanya order yang **kekurangan susu** yang digeser; order lain tetap;
- order yang **sedang jalan atau mulai < 2 jam** tidak disentuh;
- jadwal lama dipakai sebagai titik awal, supaya perubahannya sekecil mungkin;
- setiap kejadian = **satu usulan**, disetujui masing-masing (lihat "Antrean usulan" di bawah).

**Antrean usulan.** Kalau usulan sebelumnya belum diputuskan, usulan berikutnya menunggu. Setiap kali satu usulan disetujui atau ditolak, usulan berikutnya **dihitung ulang otomatis** dari jadwal yang berlaku, supaya tidak memakai kondisi lama.

```
08.47  Lab gagal truk A → Usulan #4 (ORD-07 mundur 50 menit)      [Setujui] [Tolak]
09.05  Truk B terlambat → Usulan #5 antre (menunggu #4)
09.10  PPIC setujui #4  → #5 dihitung ulang dari jadwal baru
                        → #5: "ORD-09 mundur 30 menit"            [Setujui] [Tolak]
```

Jadwal yang berlaku **tidak berubah** sampai PPIC menekan **Setujui**. Supervisor hanya melihat.

#### 4. Kejadian satu per satu

**a. Truk telat sedikit / berangkat sedikit telat → aman**

Contoh FARM-01: Berangkat 05.03 → perkiraan tiba 06.52, malah 13 menit lebih awal dari ETA LactIQ 07.05. Hanya perkiraan truk yang diperbarui; jadwal produksi tetap.

**b. Lab tidak lolos → susu hilang → bisa mundur**

```
08.47  Lab tidak lolos: FUT-RDLV-00002 (27.405 L ditolak)
       Cek dampak: ORD-07 (FL-03, mulai 10.30) butuh susu ini, stok lain belum cukup
⚠ Usulan #4
  "Susu truk FARM-02 ditolak lab. ORD-07 di FL-03 mundur 50 menit, dari 10.30 ke 11.20,
   menunggu truk berikutnya. Order lain tidak berubah. Target blok tetap 96%."
  [Setujui]   [Tolak]
```

**c. Truk terlambat jauh → tanda Terlambat → mundur kalau berdampak**

```
09.05  FUT-RDLV-00003 sudah Berangkat, perkiraan tiba 08.35, belum Tiba
       → lewat 30 menit → 🔴 Terlambat
       Cek dampak dengan anggapan truk belum datang
       → tertutup stok?  ✅ hanya tanda merah, tidak ada usulan
       → tidak tertutup? ⚠ usulan mundur untuk order yang butuh susunya
10.31  Truk datang → PPIC menekan Tiba (merah) → jam klik jadi jam tiba → perkiraan dihitung ulang
```

Batas 30 menit dari data: setelah truk berangkat, truk normal paling telat 27 menit dari perkiraan. Truk yang **belum berangkat** ditandai Terlambat kalau sudah 60 menit lewat perkiraan berangkat.

**d. Truk tidak datang → susu hilang**

Tombol **Tidak datang** (dari truk bertanda Terlambat). Akibatnya sama dengan lab tidak lolos, bertingkat:

| Tingkat | Yang terjadi |
|---|---|
| 1. Masih tertutup stok | info saja, jadwal tetap |
| 2. Kurang di jam tertentu | order **mundur** ke jam susu cukup; yang tidak muat dibawa ke blok berikutnya |
| 3. Susu seminggu jadi kurang | sama seperti H-3: **truk pengganti** atau **kurangi target pack** |

Minggu 1 punya kelebihan susu ±4 truk. Jadi sampai 4 truk hilang, target minggu itu masih aman; paling hanya order yang mundur.

**e. Truk datang lebih awal → bisa maju**

```
07.40  FUT-RDLV-00002 Tiba (perkiraan 07.52) → susu siap ±09.17, bukan 09.29
       ORD-05 di FL-09 sedang menunggu susu ini (mulai 09.40)
⚠ Usulan #5
  "Truk FARM-02 datang 12 menit lebih awal. ORD-05 di FL-09 bisa maju 20 menit,
   dari 09.40 ke 09.20. Order lain tidak berubah."
  [Setujui]   [Tolak]
```

Hanya order yang **sedang menunggu susu** yang maju. Order yang menunggu mesin tetap.

**f. Celah setelah ada yang mundur → bisa maju**

Kalau satu order dipindah ke blok berikutnya atau dikurangi, mesinnya kosong. Order sesudahnya di mesin yang sama diusulkan maju mengisi celah.

**g. Susu di tangki mendekati batas simpan → bisa maju**

```
⚠ RMT-03 berisi 20.000 L, harus dipakai sebelum 15.00
  Usulan: ORD-11 di FL-06 maju dari 15.30 ke 14.10 supaya memakai susu RMT-03
```

#### 5. Jejak susu (traceability)

Setiap liter susu bisa ditelusuri dari farm sampai order produksi, dan sebaliknya.

```
Farm → Truk (surat jalan, tanker, plat) → Lab → Bay → Tangki (RMT, isian ke-n) → Order (mesin, SKU, pack)
```

| Ditelusuri dari | Yang terlihat |
|---|---|
| **Truk** | farm, jam berangkat/tiba, berat & volume, hasil lab, bay, tangki tujuan, lalu **order mana saja** yang memakai susunya |
| **Order** | tangki mana yang dipakai, lalu **truk dan farm mana** asal susunya |
| **Isian tangki** (dari CIP sampai kosong lagi) | daftar truk yang masuk, umur, dan order yang memakainya |

Cara mencatat: tiap **Selesai pompa** mencatat truk → tangki. Tiap order mencatat tangki yang dipakai sesuai aturan "paling tua dulu" pada jam order berjalan.

*Catatan: jalur sesudah tangki mentah (thermizer → SFP → sterilizer → aseptic tank) tidak dilacak per liter; susu dihubungkan ke order berdasarkan jam pemakaian tangki.*

#### 6. Demo: jam simulasi

November belum terjadi, jadi hari H didemokan dengan **jam simulasi**:

| Bagian | Isi |
|---|---|
| Jam | mulai Minggu 1 Nov 06.00; bisa dipercepat (60× = 1 jam terasa 1 menit) atau lompat ke jam tertentu |
| Truk biasa | jam tiba asli disimulasikan dari sebaran telat riwayat (9.200 truk), dengan "seed" supaya hasil demo selalu sama |
| Skenario | dipasang sebelum demo: truk lab gagal, truk tidak datang, truk datang lebih awal |
| Tombol | PPIC tetap bisa menekan tombol manual; tombol manual mengalahkan simulasi |
| Stok awal | data asli: 204.900 L |

#### Ringkasan: kapan jadwal berubah

| Kejadian | Tombol / tanda | Jadwal |
|---|---|---|
| Telat sedikit | Berangkat / Tiba | tetap |
| Lab tidak lolos | **Lab tidak lolos** | aman / **mundur** / kurang total |
| Truk terlambat jauh | 🔴 **Terlambat** otomatis, tombol Tiba merah | aman / **mundur** |
| Truk tidak datang | **Tidak datang** | aman / **mundur** / kurang total |
| Truk datang lebih awal | Tiba → kartu **Majukan susu** (bila ada bay kosong) | **maju** (order yang menunggu susu, menunggu #50) |
| Celah di mesin | otomatis setelah usulan mundur disetujui | **maju** |
| Susu mendekati batas simpan | alert tangki | **maju** |

Setiap usulan disertai **ringkasan 2–3 kalimat** dari LLM (Ollama, di server pabrik). Angkanya selalu dari penjadwal; kalau LLM mati dipakai kalimat template. Lihat [case2-jadwal-produksi.md](case2-jadwal-produksi.md) bagian 4.

*Di November, ±1 dari 3 order sebenarnya menunggu susu, dan 1 dari 4 truk di riwayat datang ≥ 30 menit lebih awal, jadi maju akan sering terjadi. Lab gagal dan truk batal 0 kali di riwayat; untuk demo, kejadiannya dibuat sendiri.*

### ⑤ Akhir hari

Ringkasan hari itu (susu masuk, jumlah truk, waktu tunggu, ketepatan perkiraan, susu hilang, order maju/mundur). Jam asli dari tombol ikut memperbarui angka rata-rata di data master.

## Yang sengaja tidak kita tangani

| Hal | Alasan singkat |
|---|---|
| Memajukan / memundurkan truk | jadwal truk tetap dari industri |
| Cek susu per jam di H-3 | order belum ada; diatur saat kunci blok |
| Cek antre truk & tangki penuh di H-3 | jam tiba asli acak; antre dipantau langsung di hari H |
| Penanganan khusus telat biasa | di riwayat tidak pernah membuat produksi menunggu |
| Kapasitas parkir | tidak ada di data |

## Angka penting

| Angka | Nilai | Asal |
|---|---|---|
| Truk tiba setelah ETA surat jalan | ±1 jam (62 / 63 / 61 menit per farm) | data riwayat |
| Lama perjalanan per farm | 109 / 169 / 208 menit | data riwayat |
| Tiba sampai susu siap (tanpa antre) | 97 menit | data riwayat |
| Bay | 4 bay, ±4 truk per jam | data mitra |
| Tangki susu mentah | 3 tangki; susu maks 10–12 jam; tangki kosong dibersihkan 75 menit | data mitra |
| Tanda Terlambat | 30 menit lewat perkiraan tiba | data riwayat (truk normal paling telat 27 menit) |

## Keputusan yang dibuat fleksibel

| Hal | Keputusan |
|---|---|
| Hari upload plan mingguan | **bebas**, asal sebelum blok dikunci |
| Pembagian blok | **3 + 4 hari** dipakai dulu |
| Ukuran order saat target dipecah | **bebas**, bisa diatur di Pengaturan (default prototipe: maks 12 jam per order) |

## Belum diputuskan

1. Angka asumsi kita (batas 10% per produk, batas mundur 30 menit, dll.) dikonfirmasi ke mentor.
