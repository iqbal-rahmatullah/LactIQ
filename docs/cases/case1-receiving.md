# Receiving LactIQ: keputusan final (untuk tim)

Ringkasan hasil diskusi receiving. Jadwal produksi: [case2-jadwal-produksi.md](case2-jadwal-produksi.md).

## Inti dalam 5 poin

1. **Jadwal truk dari industri itu tetap.** LactIQ tidak memajukan atau memundurkan truk. **Jadwal produksi yang menyesuaikan** dengan kedatangan susu.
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
- **Data asli mitra baru 2 minggu:** `dataset/04_Milk_Receiving_Plan.xlsx`, sheet **Future Supply**, 448 truk (3 farm), berangkat 1 Nov 04.18 – 15 Nov 03.48.
- **File impor bulanan yang kita pakai:** [dataset/import/jadwal_truk_november.xlsx](../../dataset/import/jadwal_truk_november.xlsx) (sheet `Jadwal_Truk`). Karena data sebulan belum ada, **minggu 3–4 = salinan minggu 1–2 digeser +14 hari**. Kolom `source` menandai mana yang asli dan mana yang salinan. Dibuat dengan `backend/scripts/make_truck_schedule_month.py`.

| Minggu | Tanggal berangkat | Truk | Liter | Data |
|---|---|---|---|---|
| 1 | 1–7 Nov | 219 | 6.001.773 | asli |
| 2 | 8–14 Nov | 225 | 6.215.444 | asli |
| 3 | 15–21 Nov | 223 | 6.112.294 | salinan minggu 1 (+ 4 truk asli dini hari 15 Nov) |
| 4 | 22–28 Nov | 225 | 6.215.444 | salinan minggu 2 |
| — | dini hari 29 Nov | 4 | 110.521 | salinan |
| **Total** | | **896** | **24.655.476** | |

*Tanggal 29–30 November belum tercakup. Nomor truk asli tidak diubah; truk salinan bernomor FUT-RDLV-00449 dst.*
- LactIQ menambahkan **ETA LactIQ** ke tiap truk.

**Perkiraan tiba dihitung dua tahap:**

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

### ② H-3: upload plan produksi 1 minggu + cek susu cukup

**Langkahnya:**
1. PPIC memilih **minggu ke berapa** (dropdown), misalnya Minggu 1 = 1–7 November.
2. PPIC meng-upload **Excel plan produksi 1 minggu**. Excel dianggap bersih; ada baris salah → tidak ada yang disimpan.
3. LactIQ menampilkan ringkasan dan mengecek susu.

**File yang di-upload (contoh minggu 1):** [dataset/import/import_minggu1.xlsx](../../dataset/import/import_minggu1.xlsx)

| Sheet | Isi | Sumber data mitra |
|---|---|---|
| `Plan_Mingguan` | 44 produk (SKU) + target pack seminggu | `06_Future_Production_Planning.xlsx`, minggu 1 |
| `Stok_Awal` | sisa susu di tangki saat minggu mulai (1 Nov 06.00) | `02_Processing_Transactions.xlsx`, sheet Opening Inventory |
| `Jadwal_Truk` | truk minggu itu, diambil dari jadwal truk November (untuk prototipe; di alur asli sudah ada dari upload bulanan ①) | `04_Milk_Receiving_Plan.xlsx`, sheet Future Supply |

*Folder `dataset/` tidak di-commit (data mitra rahasia); file dibuat dengan `backend/scripts/make_import_minggu1.py`.*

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

**Kasus gagal: kalau stok awal tidak ada (0 L)**

```
⚠ Susu minggu 1 kurang ±93.571 L
  Kebutuhan 6.150.154 L · susu truk 6.056.583 L · stok awal 0 L
  [A. Tambah truk / ambil susu]   [B. Kurangi target pack]   [Aman, lanjut]
```

| Pilihan | Yang dilakukan | Rekomendasi LactIQ |
|---|---|---|
| **A. Tambah truk** | PPIC mengatur dengan farm, menambah trip di jadwal truk, lalu dicek ulang | 93.571 L ÷ ±27.400 L per truk ≈ **4 truk** |
| **B. Kurangi target pack** | target beberapa produk diturunkan | produk yang paling banyak memakai susu per pack dulu (kemasan 1 L), **maks 10% per produk** → 6 produk kemasan 1 L, total **93.571 pack** (lihat tabel di bawah) |
| **Aman, lanjut** | misalnya ada susu dari luar jadwal | hanya dicatat |

A dan B boleh digabung: tambah truk sebisanya, sisanya kurangi target.

```
B. Kurangi target pack (rekomendasi LactIQ)
   Produk              Target     Dikurangi        Jadi
   ESL-FC-1000-EXP     270.564    −27.056 (10%)    243.508
   ESL-FC-1000-LOCAL   243.408    −24.340 (10%)    219.068
   UHT-FC-1000-EXP     162.684    −16.268 (10%)    146.416
   UHT-FC-1000-LOCAL   146.016    −14.601 (10%)    131.415
   UHT-WC-1000-LOCAL    84.756     −8.475 (10%)     76.281
   UHT-WC-1000-EXP      84.300     −2.831 (3%)      81.469
   Total: −93.571 pack · 38 produk lain tetap ✅
   [Pakai rekomendasi]   [Satu produk saja]   [Ubah manual]
```

**PPIC bebas memilih cara mengurangi:**

| Pilihan | Isi | Contoh minggu 1 (kurang 93.571 L) |
|---|---|---|
| **Pakai rekomendasi** (default) | disebar ke beberapa produk kemasan 1 L, maks 10% per produk | 6 produk, total −93.571 pack, tiap produk turun ≤ 10% |
| **Satu produk saja** | seluruh kekurangan diambil dari 1 produk. LactIQ menyarankan produk 1 L dengan target terbesar | ESL-FC-1000-EXP: 270.564 → 176.993 pack (−93.571, ±35%) |
| **Ubah manual** | PPIC memilih sendiri produk dan jumlahnya | sisa kekurangan dihitung ulang setiap angka diubah, sampai ✅ |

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

Rencana ini **perkiraan**. Di hari H, jam asli dari tombol menggantikannya.

**Seberapa tepat?** November belum punya data asli, jadi diuji ke minggu terakhir Oktober (25–31 Okt, 340 truk). Cara yang sama, dibandingkan dengan jam asli:

| Perkiraan dari | Tiba: rata-rata meleset | Susu siap: rata-rata meleset | Susu siap meleset ≤ 30 menit |
|---|---|---|---|
| ETA surat jalan saja | 61 menit (selalu terlalu cepat ±1 jam) | 65 menit | 24% truk |
| **ETA LactIQ** (rencana H-1) | **30 menit, tidak berat sebelah** | **43 menit** | **43% truk** |
| Setelah tombol **Berangkat** (hari H) | 14 menit | 23 menit | 73% truk |

Artinya: rencana H-1 **tidak tepat per truk**, tapi **tidak condong terlalu cepat atau terlalu lambat**, jadi cukup untuk menyusun jadwal blok. Ketepatan per truk didapat di hari H dari tombol Berangkat dan Tiba. Selisih kecil per truk tertutup stok susu.

### ④ Hari H: kelola truk, lalu jadwal menyesuaikan

Hari H punya dua sisi: **PPIC mengelola truk** (tombol), dan **penjadwal (CP-SAT) menyesuaikan jadwal produksi** kalau ada yang meleset.

#### 1. Tombol per truk

Semua tombol pakai konfirmasi dan ditekan berurutan:

```
Berangkat → Tiba → Timbang → Sampel → Lab lolos / tidak → Masuk bay → Selesai pompa
```

| Tombol | Yang terjadi |
|---|---|
| **Berangkat** | perkiraan tiba diganti: jam berangkat asli + tempuh (109 / 169 / 208 menit) |
| **Tiba** | jam tiba pasti; truk antre timbang |
| **Timbang** | isi berat truk → volume asli dihitung dan jadi angka resmi |
| **Sampel** | sampel dikirim ke lab |
| **Lab lolos** | truk antre bay |
| **Lab tidak lolos** | susu ditolak → **susu hilang** (lihat bagian 4) |
| **Masuk bay** | LactIQ menyarankan bay dan tangki (lihat bagian 2) |
| **Selesai pompa** | susu masuk tangki, siap dipakai |

Tombol tambahan, **hanya muncul di truk bertanda 🔴 Terlambat**:

| Tombol | Yang terjadi |
|---|---|
| **Ubah perkiraan tiba** | PPIC mengisi jam tiba baru (mis. setelah menelepon sopir) → jadwal dicek ulang |
| **Tidak datang** | susu truk dihapus dari hitungan → **susu hilang** |

#### 2. Bongkar (unload): bay dan tangki

**Bay:** truk yang lolos lab duluan masuk duluan, ke bay kosong yang paling lama kosong. Status bay: 🟢 kosong · 🔵 memompa (±42 menit) · 🟡 dibereskan (±10 menit). Kalau semua penuh, truk menunggu.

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
09.15  PPIC menelepon sopir: ban pecah, tiba ±10.30
       → [Ubah perkiraan tiba] 10.30 → cek dampak ulang → usulan diperbarui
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
| Truk terlambat jauh | 🔴 **Terlambat** otomatis, lalu **Ubah perkiraan tiba** | aman / **mundur** |
| Truk tidak datang | **Tidak datang** | aman / **mundur** / kurang total |
| Truk datang lebih awal | Berangkat / Tiba | **maju** (order yang menunggu susu) |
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
