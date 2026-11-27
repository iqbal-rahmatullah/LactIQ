# Kamus dataset Greenfields (paket final)

Lokasi data: `bootcamp2/greenfields_data/final/` (di luar repo, **jangan di-commit**).
Semua rumus dan angka di bawah sudah dicek langsung ke data (26 Nov 2026), bukan ditebak dari nama kolom.

---

## 0. Gambaran 1 menit

Isi folder: 16 file data, 1 PDF brief, dan 1 file sampah. `~$03_Milk_Receiving_History.xlsx` adalah file kunci Excel yang tertinggal, jadi abaikan.

Datanya terbagi menjadi tiga dunia:

| Dunia | Untuk apa | File |
|---|---|---|
| **Master** (tanpa waktu) | aturan dan peta pabrik | 10 CSV |
| **Riwayat** 1 Mei – 31 Okt 2026 (184 hari) | belajar: kalibrasi durasi, ETA, pola tunggu | `01`, `02` sheet *Processing Transactions*, `03`, `04` sheet *Receiving Plan*, `05` |
| **Masa depan** 1 – 14 Nov 2026 | soal yang harus dijadwalkan LactIQ | `06`, `04` sheet *Future Supply*, `02` sheet *Opening Inventory* |

> **Jebakan pertama:** file `02` dan `04` masing-masing berisi **dua dunia sekaligus**. Satu sheet berisi riwayat, sheet lainnya berisi masa depan. Inilah sumber utama kesan "timeline tidak sinkron".

---

## 1. Urutan belajar

Urutannya dari kecil ke besar dan dari kamus ke transaksi. ID dari master dipakai di semua file lain, jadi master harus dipahami dulu.

| Tahap | File | Kenapa di urutan ini | Waktu | Setelahnya kamu bisa menjawab |
|---|---|---|---|---|
| 0 | PDF brief: slide *Milk Incoming Process*, *Batasan*, *Configuration/Operational Constraint* + `docs/domain.md` | konteks dan batasan resmi: 1 kg = 1 L, Full Cream memakai 100% susu, rasa 90%, kerusakan dihitung sebagai % utilisasi | 20 mnt | "Apa yang boleh diasumsikan?" |
| 1 | `product_catalog` → `pack_size_codes` → `finished_sku_catalog` | **tata nama ID produk**. Semua file transaksi memakai ID ini. | 20 mnt | "ESL-CH-320-EXP itu apa?" |
| 2 | `asset_configuration` → `asset_connections` → `line_dedication` → 2 file `line_*_compatibility` | peta mesin dan pipa, serta jalur tetap ST → AT → filler | 60 mnt | "Produk X bisa lewat mesin mana saja?" |
| 3 | `changeover_rules`, `cip_rules` | aturan yang memakan waktu di antara order | 20 mnt | "FC → Cokelat butuh CIP?" |
| 4 | **Masa depan**: `06`, `04` *Future Supply*, `02` *Opening Inventory* | input persis yang akan dimakan LactIQ. Kecil (88 + 448 + 28 baris). | 45 mnt | "Apa soal yang harus diselesaikan solver?" |
| 5 | Riwayat receiving: `04` *Receiving Plan* + `03` (join `delivery_id`) | kalibrasi ETA, antre bay, lama lab. Ini yang dipakai branch `feat/cpsat-receiving`. | 60 mnt | "Truk farm 3 biasanya telat berapa?" |
| 6 | Riwayat produksi: `05` → `01` → `02` *Processing* | file paling besar dan paling rumit. Butuh semua pemahaman sebelumnya. | 2–3 jam | "Ke mana waktu filler hilang?" |

**Cara belajar paling cepat:** jangan baca kolom satu per satu. Ikuti **satu contoh** dari ujung ke ujung: satu truk (bagian 4.5) dan satu kampanye (bagian 4.6). Setelah satu contoh paham, 100 ribu baris lainnya hanya pengulangan.

---

## 2. Kenapa timeline antar file tidak sinkron

```
              30 Apr │ 1 Mei ──────────── RIWAYAT ──────────── 31 Okt │ 1 Nov 06:00 ── MASA DEPAN ── 15 Nov 06:00
03/04 truk     ▐(berangkat)█████████████████████████████████████████│
05 order              │█████████████████████████████████████████████│
01 filler             │█████████████████████████████████████████████▌ s.d. 1 Nov 01:16
02 SFP/ST/AT        ▐ │█████████████████████████████████████████████▌
02 kerusakan  ·  ·  · │·  ·  ·  ·  ·  ·  ·  ·  ·  ·  ·  ·  ·  ·  ·  │·  ·  ·  · s.d. 7 Nov
02 Opening Inv.       │                                             │ ◆ 1 Nov 06:00
04 Future Supply      │                                             │ ├───────── 06:00 → 06:00 ─────────┤
06 plan mingguan      │                                             ├─ Minggu 00:00 ─┼─ Minggu 00:00 ─┤
```

Ada 7 penyebab. Semuanya **disengaja atau wajar**, bukan data rusak, kecuali nomor 4 dan 6 yang perlu ditanyakan.

### 2.1 Riwayat dan masa depan memang tidak bertemu

Riwayat (Mei–Okt) adalah bahan belajar. Masa depan (1–14 Nov) adalah soal yang harus dijawab. **Tidak ada data aktual November**, karena itulah yang harus dihasilkan LactIQ.

Jembatan keduanya hanya satu: **Opening Inventory** (isi 28 tangki pada 1 Nov 06:00).

### 2.2 Batas hari berbeda: 00:00 vs 06:00

| Data | Batas hari | Bukti |
|---|---|---|
| Riwayat `05` | 00:00–24:00 | `production_date` = tanggal kalender `planned_start_time` (cocok 100%) |
| Riwayat `01` | 00:00 | log filler mulai 1 Mei 00:00 |
| `04` *Future Supply* | **06:00–06:00** | tepat **32 truk per hari** kalau dihitung 06:00–06:00. Kalau dihitung 00:00–24:00, hasilnya tidak rata: 24, 32, …, 32, 8. Truk pertama tiba 1 Nov 06:03, terakhir 15 Nov 05:18. |
| `02` *Opening Inventory* | 06:00 | snapshot 1 Nov 06:00 |
| `06` plan | Minggu 00:00 | `week_start_sunday` = 1 Nov & 8 Nov 00:00 |

Kesimpulannya, **horizon masa depan = 1 Nov 06:00 → 15 Nov 06:00** (14 hari pabrik). Ini cocok dengan neraca harian mitra 06.00–06.00. Plan `06` hanya bicara "per minggu" tanpa jam. Usul: anggap minggu 1 = 1 Nov 06:00 → 8 Nov 06:00, lalu **konfirmasi ke mentor**.

### 2.3 Kepala dan ekor yang menjorok (wajar)

Ini hanya efek batas periode, bukan ketidaksinkronan:

- Truk berangkat 30 Apr malam (mulai 21:25) supaya tiba 1 Mei. Lab terakhir rilis 1 Nov 00:07.
- 10 baris SFP *Storage Filled* mulai 30 Apr 23:31, supaya kampanye pertama bisa jalan 1 Mei 00:08.
- Order terakhir 31 Okt baru selesai filling 1 Nov 01:16.

**Aturan praktis:** potong periode berdasarkan kolom jangkar, bukan semua kolom waktu:

- receiving → `actual_arrival_time`;
- produksi → `planned_start_time` / `production_date`.

### 2.4 Log kerusakan hulu: terpisah, hanya saat menganggur, dan menjorok ke November ⚠️

**Faktanya.** Di `02` ada **706 baris `Downtime - Equipment Fault`**. Tidak satu pun punya `production_group_id`, produk, atau proses. Jamnya tersebar dari 30 Apr 09:08 sampai 7 Nov 17:47.

| Aset | Jumlah | Durasi median / maks (menit) | Alasan tercatat |
|---|---|---|---|
| Sterilizer (ST) | 207 | 54 / 120 | Sterilizer stop, instrumen / utilitas |
| SFP | 179 | 29 / 60 | Valve / level tank bermasalah |
| Thermizer (TH) | 92 | 52 / 119 | Mesin proses stop |
| Separator (SEP) | 83 | 47 / 120 | Mesin proses stop |
| Aseptic tank (AT) | 61 | 28 / 60 | Valve / level tank bermasalah |
| RMT, MIX, CRT, PREMIX | 30, 23, 22, 9 | 30–46 / ≤ 60 | Valve / level tank bermasalah |

**Kerusakan ST/SFP/AT menyatu di timeline dan memperpanjang kampanye.** Barisnya tidak pernah tumpang tindih dengan aktivitas lain di mesin yang sama. Itu wajar untuk timeline yang rapi, dan **bukan** berarti kerusakan terjadi saat mesin menganggur. Untuk RMT, TH, SEP, MIX, CRT, dan PREMIX, cek tumpang tindih ini tidak bermakna karena aset-aset itu memang tidak punya log aktivitas.

Polanya (431 kerusakan ST/SFP/AT yang punya aktivitas di kedua sisinya):

- 59–71% terjadi **di tengah kampanye**: aktivitas sebelum dan sesudahnya milik kampanye yang sama;
- sesudah kerusakan selesai, aktivitas berikutnya **langsung** mulai (ST 86%, AT 83%, SFP 59%). Mesin berhenti, lalu lanjut;
- kerusakan jatuh di **pergantian aktivitas**, misalnya sesudah *Sterilizing*, sebelum/sesudah CIP, atau di tengah *Waiting Transfer*. Kerusakan tidak pernah memotong *Sterilizing* di tengah jalan;
- kampanye yang kena kerusakan median **412 menit**, yang tidak **361 menit**. Selisih ±50 menit ≈ lama kerusakannya;
- jam mulai jalan filler tidak ikut mundur (84 vs 87 menit dari rencana). Tambahan waktunya terserap di bagian akhir kampanye.

Bandingkan dengan kerusakan filler di `01` (383 baris). Yang ini benar-benar masuk ke timeline: memotong *Running* menjadi 2–3 baris, lalu diikuti *Machine Stop*. Timeline filler tidak pernah tumpang tindih.

**Kenapa ada baris sampai 7 Nov?** Pola kerusakannya acak dan stabil:

- rata-rata 3,7 per hari, 106–124 per bulan;
- jarak antar kerusakan per aset median 5,7 hari, rata-rata 9,5 hari. Simpangannya hampir sama dengan rata-ratanya (CV 1,05), ciri kejadian acak murni (pola Poisson);
- 1–7 Nov: 4,1 per hari dengan campuran aset yang sama.

Jadi baris November paling mungkin hanya **lanjutan generator yang sama**, yang jendela waktunya kebetulan lebih panjang (30 Apr – 7 Nov). Itu bukan jadwal gangguan yang dirancang. Totalnya 29 baris di November; 28 di antaranya jatuh setelah 1 Nov 06:00, dan satu lagi (PREMIX-01) pukul 01:27.

**Yang relevan ke jadwal November** (sterilizer, aseptic tank, thermizer):

| Aset | Mulai | Durasi |
|---|---|---|
| ST-02 | 1 Nov 16:34 · 3 Nov 20:04 · 5 Nov 21:23 | 45 · 11 · 56 menit |
| ST-04 | 6 Nov 15:56 | 64 menit |
| AT-03 | 4 Nov 04:33 | 14 menit |
| TH-02 | 2 Nov 17:00 · 3 Nov 09:18 | 48 · 97 menit |
| TH-01 | 4 Nov 03:46 · 7 Nov 06:04 | 99 · 41 menit |

**Artinya untuk LactIQ:**

| Pertanyaan | Jawaban |
|---|---|
| Bisakah riwayat dipakai untuk belajar dampak kerusakan hulu ke jadwal? | **Sebagian.** Satu kerusakan memperpanjang kampanye kira-kira sebesar durasinya. Konsekuensi nyata yang lebih berat, misalnya sterilizer berhenti saat produksi sehingga harus sterilisasi ulang atau CIP, **tidak** tergambar di data. |
| Lalu dipakai untuk apa? | Frekuensi dan durasi per jenis aset, sebagai parameter simulasi atau % utilisasi. Ini sesuai *Batasan* di PDF: kerusakan dihitung sebagai % utilisasi. |
| Bagaimana dengan 28 kerusakan November? | Boleh dipakai sebagai **contoh skenario** untuk demo "mesin berhenti" (misal ST-02, 1 Nov 16:34). Sebut sebagai contoh, bukan jadwal kerusakan yang pasti. Konfirmasi ke mentor. |

### 2.5 Rencana vs aktual: grid tetap + waktu tunggu, sisa didorong ke order berikutnya

#### A. Truk

ETA surat jalan vs tiba aktual: rata-rata **+61 menit** (−23 … +145).

- Waktu tempuh rencana tetap 90 / 150 / 190 menit per farm. Aktualnya ±108 / 168 / 208 menit.
- Ditambah telat berangkat ±43 menit, sebaran seragam −15 … +100 menit.
- Tidak bergantung pada jam, hari, bulan, tanker, atau farm.

#### B. Rencana produksi adalah grid slot tetap

Setiap filler punya **4 slot per hari**. Contoh FL-01: order direncanakan mulai ±00:58, 06:58, 12:58, 18:58.

```
FL-01 1 Mei     rencana            aktual Running
HPO-000001      00:13–03:09        01:07–03:29
HPO-000003      06:58–09:51        08:19–10:38
HPO-000005      12:58–15:36        14:21–16:28
HPO-000007      18:58–23:04        00:33–02:41 (2 Mei)
```

- Aktual mulai jalan median **+87 menit**, selesai **+53 menit**, dan selesai packing **+16–21 menit** setelah `due_time`.
- **Lag tidak menumpuk.** Median tiap bulan selalu 85–88 menit. Slot 6 jam cukup lebar untuk menyerap waktu tunggu, sehingga hanya 0,7% order yang mulainya tertahan oleh order sebelumnya.
- Jadi rencana `05` dan aktual `01` memang selalu tidak sinkron, tapi selisihnya **konstan**. Penyebabnya, rencana tidak menghitung tunggu susu, CIP hulu, dan setup.

#### C. `01` dan `02` sinkron satu sama lain

Aseptic tank mulai *Supplying* **tepat** saat filler mulai *Running* (cocok 100%). Dua log aktual ini berasal dari simulasi yang sama. Ketidaksinkronan hanya terjadi antara **rencana** (`05`, `required_ready_time`) dan **aktual** (`01` + `02`).

Contohnya `required_ready_time`: SFP selalu selesai diisi 15–275 menit setelahnya, **tidak pernah tepat waktu**.

#### D. Koreksi penting: target order memuat sisa order sebelumnya

`target_packs` sebuah order = **permintaan asli + sisa order sebelumnya** (SKU dan filler sama, lewat `rescheduled_to_po_id`). Korelasinya 0,965.

```
FL-01 · ESL-FC-950-LOCAL   target = asli   + sisa masuk   → baik     sisa keluar
HPO-000001                 33.108 = 33.108 +     0        → 28.166   4.942 ─┐
HPO-000331                 32.544 = 27.602 + 4.942  ◄──────────────────────┘ → 27.638   4.906 ─┐
HPO-000365                 31.248 = 26.342 + 4.906  ◄─────────────────────────────────────────┘ …
```

- Sisa dikirim ke order tujuan median **2 hari** kemudian (0,7–30 hari).
- Per order hanya ±84% target tercapai, **persis sama tiap bulan** (0,838–0,839). Ini angka buatan generator, bukan hasil kejadian.

| | Juta liter (6 bulan) |
|---|---|
| Σ `target_volume_l` (sisa terhitung berulang) | 164,0 |
| Σ permintaan asli (target − sisa masuk) | **138,1** |
| Σ output baik | 137,6 → **99,7% permintaan asli terpenuhi** |
| Sisa yang benar-benar tidak terkirim (order terakhir tiap SKU-filler, 14–31 Okt) | ±0,45 |

> ⚠️ `arah-pengembangan-final.md` §3.1 ("26,4 juta L tidak terpenuhi") dan §3.5 ("target historis 6,24 juta L/minggu") **menghitung sisa dua kali**. Permintaan asli sebenarnya ±5,25 juta L/minggu, hampir sama dengan output 5,24. Kesimpulan §3.5 justru makin kuat: plan November 6,56 juta L/minggu = **+25%** di atas kemampuan historis.

### 2.6 Rantai hulu putus: truk tidak tersambung ke tangki ⚠️

**Faktanya:**

- Log `03` berhenti di degasser → timbang keluar.
- Log `02` mulai di SFP dengan `source_asset_id = "Prepared Product Release"`, yaitu sumber virtual.
- RMT, thermizer, separator, premix, mixing, dan cream tank hanya punya baris kerusakan.
- Tidak ada kunci `delivery_id` ↔ SFP.

**Bukti bahwa kedua data dibangkitkan terpisah** (per hari pabrik 06:00–06:00):

| | Rata-rata | Rentang |
|---|---|---|
| Susu diterima dari truk | 1.311 ribu L/hari | 1.097–1.583 |
| Masuk SFP, setara susu segar (rasa × 0,9) | 705 ribu L/hari | 656–749 |

- **Korelasi harian −0,01.** Hari dengan banyak truk tidak membuat produksi lebih banyak, dan sebaliknya.
- Hanya **54%** susu segar yang diterima tercatat terpakai (57% kalau dihitung volume produk). Sisanya ±111 juta L tidak tercatat di mana pun.
- **1 Mei sebelum 06:00:** SFP sudah diisi setara 195.596 L susu segar, padahal susu truk yang selesai degassing baru 73.097 L. Berarti ada stok awal Mei yang tidak diberikan.
- **Skala tidak cocok dengan profil di PDF.** PDF menyebut kapasitas 320 ton/hari (maks 450). Data: diterima 1.311, dipakai 705, rencana November 881 ton/hari. Jangan membandingkan angka data dengan angka profil perusahaan.

**November justru dirancang pas.** Per minggu 06:00–06:00:

| | Minggu 1 | Minggu 2 |
|---|---|---|
| Truk | 6,139 juta L | 6,189 juta L |
| Kebutuhan susu segar plan `06` | 6,150 juta L | 6,145 juta L |
| Selisih | −11 ribu L (ditutup stok awal 0,205 juta L) | +44 ribu L |

Riwayat kelebihan susu 86%, sedangkan November pas-pasan. Artinya data truk November disusun **dari** plan, sedangkan riwayat tidak.

> ⚠️ Batas minggu mengubah kesimpulan cukup/kurang. Volume truk minggu 1 berkisar **5,92–6,17 juta L**, tergantung batasnya (00:00 vs 06:00) dan kolom yang dipakai (ETA vs berangkat). Ini alasan pertanyaan mentor no 1 (bagian 6) penting. Angka di `pertanyaan-mentor.md` §3 perlu dihitung ulang setelah batasnya pasti.

**Artinya untuk LactIQ:**

1. Pelajari riwayat receiving dan riwayat produksi **secara terpisah**:
   - receiving → ETA, antre bay, lama lab;
   - produksi → durasi, tunggu, CIP.

   Jangan mencari sebab-akibat di antara keduanya.
2. Untuk November, **silsilah susu dibangun LactIQ sendiri**. LactIQ yang mengalokasikan truk → RMT → SFP → kampanye, jadi jejaknya tercatat sejak awal. Untuk riwayat, jejak hanya bisa diperkirakan (misal FIFO).
3. Celah 46% **jangan disebut loss** sebelum dikonfirmasi.

### 2.7 Skala dan presisi berbeda

| | Riwayat | November |
|---|---|---|
| Truk per hari | 50 | 32 |
| Volume rencana per truk | ±25.500 L (19.682–31.037) | ±27.500 L (hampir konstan) |
| Kolom ETA historis | ada | **tidak ada**, harus dihitung sendiri dari riwayat |
| Presisi jam | menit | ada milidetik (06:03:52.235) |

Milidetik juga muncul di `01`/`02` (contoh 01:07:19.200). Ini artefak data sintetis. **Bulatkan ke menit** sebelum join atau membandingkan.

---

## 3. Peta kunci join

```
product_catalog.sku_id ──1:N── finished_sku_catalog.liquid_sku_id
                                 └─ finished_sku_id ──1:N── 06.sku_id · 05.sku_id · 01.sku_id
pack_size_codes.pack_size_code ── finished_sku_catalog / line_* ; exact_size_ml = pack_size_ml di file transaksi

04(Receiving Plan).delivery_id ──1:1── 03.delivery_id          (9.200 = 9.200, farm & surat jalan cocok 100%)

05.production_order_id  ──1:N── 01.production_order_id
05.production_group_id  ──1:N── 01.production_group_id · 02.production_group_id   (CAM = kampanye)

asset_configuration.asset_id ── semua kolom *_id aset
    awas: SEP-01/02 (log) = 1-Sep/2-Sep (master); "SFP Storage" generik; daftar ber-";"

03 ✗ 02   tidak ada kunci (truk tidak bisa dilacak ke SFP)
02 tidak punya sku_id → pakai product_name, atau ambil lewat production_group_id → 05
```

---

## 4. Kamus field per file (urut tahap belajar)

Format: **arti** · contoh/rentang · ⚠️ jebakan.

### 4.1 Tahap 1: Produk

#### `product_catalog.csv`: 8 baris, 1 baris = 1 **cairan** (belum dikemas)

| Field | Arti dan contoh |
|---|---|
| `sku_id` | ID cairan `<FAMILY>-<RASA>`: ESL-FC, ESL-CH, ESL-ST, UHT-FC, UHT-CH, UHT-ST, UHT-WC, UHT-SK. ⚠️ Di file transaksi, kolom bernama sama (`sku_id`) berisi **produk jadi**, bukan cairan. |
| `product_name` | Nama tampil, contoh "ESL Full Cream". Satu-satunya pengenal produk di log `02`. |
| `product_family` | ESL / UHT / UHT Skim. Menentukan sterilizer & aseptic tank yang boleh dilewati. ESL (*Extended Shelf Life*) = umur simpan diperpanjang, rantai dingin. UHT (*Ultra High Temperature*) = tahan suhu ruang. |
| `flavour` | Full Cream, Chocolate, Strawberry, WC, Skim. Dasar aturan ganti rasa & CIP. ⚠️ Arti "WC" belum jelas (proses `WC Preparation`), tanyakan mentor. |
| `allowed_pack_size_codes` | Kemasan yang boleh, dipisah `;`. ESL-ST tidak punya 320 ml. WC & Skim hanya 1000 ml. |
| `market_variants` | LOCAL;EXP. Semua cairan punya keduanya. |

#### `pack_size_codes.csv`: 5 baris

| Field | Arti |
|---|---|
| `pack_size_code` | LARGE_A = 1000, LARGE_B = 950, ESL_320 = 320, SMALL_A = 250, SMALL_B = 200 |
| `description` | Teks bebas |
| `exact_size_ml` | ml per pack. Liter = pack × ml / 1000. ⚠️ File transaksi memakai angka (`pack_size_ml`), master memakai kode. |

#### `finished_sku_catalog.csv`: 44 baris, 1 baris = 1 **produk jadi** yang dijual

| Field | Arti |
|---|---|
| `finished_sku_id` | `<cairan>-<ml>-<market>`, contoh `ESL-FC-950-LOCAL`. **Inilah `sku_id` di `01`, `05`, `06`.** |
| `liquid_sku_id` | → `product_catalog.sku_id` |
| `pack_size_code` | → `pack_size_codes` |
| `market_variant` | LOCAL / EXP. Bedanya hanya kertas kemasan, jadi ganti market = *Paper Change* 15 menit. |

### 4.2 Tahap 2: Pabrik

#### `asset_configuration.csv`: 63 baris, 1 baris = 1 aset (mesin, tangki, header pipa, atau titik batas)

| Field | Arti, rentang, dan jebakan |
|---|---|
| `asset_id` | Awalan: UB (bay), DG (degasser), RMT (tangki susu mentah), TH (thermizer), `1-Sep`/`2-Sep` (separator), SFP, CRT (cream), PREMIX, MIX, ST (sterilizer), AT (aseptic tank), FL (filler), `*-HDR` (header pipa), FARM-SUPPLY / RT-INPUT / FG-OUTPUT (titik batas, bukan mesin). ⚠️ Separator ditulis `SEP-01/02` di log `02`. |
| `asset_type` | Jenis aset. *Logical Routing Header* = pipa induk bersama. *Boundary* = awal/akhir graf. |
| `compatible_product_family` | Family yang boleh lewat; kosong = semua. ST-01/02 & AT-01/02 khusus ESL. ST-05/AT-05 untuk UHT tanpa Skim. SFP-13..15 tidak untuk UHT Skim. |
| `capacity_l` | Isi maksimal tangki (L). RMT 60–80 rb, SFP 30–50 rb, AT 16–22 rb, CRT 15–18 rb, MIX 30 rb, PREMIX 10 rb. `N/A` untuk mesin alir. |
| `input_flow_lph` | Laju masuk maksimum (L/jam). Contoh SFP 33.000. |
| `output_flow_lph` | Laju keluar maksimum (L/jam). Contoh SFP 28.000. Untuk filler = L/jam pada kemasan acuan. |
| `process_speed_lph` | Laju proses mesin alir. ST 16–28 rb, TH 25–33 rb, separator 24 rb, DG 200 rb. |
| `holding_time_limit_hours` | Batas lama susu boleh diam di tangki: RMT 10–12, SFP 14–18 (SFP-11..15 = 14), CRT 10, PREMIX/MIX/AT 8 jam. |
| `cip_duration_minutes` | Lama satu kali CIP: UB 30, DG 45, header 45, RMT 75, SFP 80, TH 90, separator 90, CRT 90, ST 100 (ESL) / 110 (UHT), AT 100/110, FL 60. |
| `speed_packph` | Kecepatan filler (pack/jam). ⚠️ **Konstan dalam pack/jam** apa pun ukurannya (di log selalu persis sama). Jadi L/jam ikut ukuran: FL-08 = 30.000 pack × 0,25 L = 7.500 L/jam, tetapi kemasan 200 ml hanya 6.000 L/jam. |
| `asset_name` | Nama panjang. Untuk header, isinya deskripsi fungsi. |

> ⚠️ Teks `N/A` harus dibaca sebagai null. File CSV punya BOM (`﻿`) di awal header, jadi baca dengan `encoding="utf-8-sig"`.

#### `asset_connections.csv`: 118 baris, 1 baris = 1 pipa berarah

| Field | Arti |
|---|---|
| `connection_id` | `GCON-xxx` / `CON-xxx`. Dua seri penomoran, tidak punya makna lain. |
| `source_asset_id` → `destination_asset_id` | Arah aliran |
| `via_asset_id` | **Selalu kosong.** Abaikan. |
| `max_flow_lph` | Laju maksimum pipa (`N/A` ke FG-OUTPUT) |
| `flow_type` | main_milk 60, mixed_product 17, aseptic_supply 10, finished_goods 10, cream 9, to_sterilization 5, sterilized_product 5, premix 2 |

Hal penting dari graf ini:

- DG-01 → RMT-01/02/03 → TH. **DG-02 → TH langsung**, tanpa RMT.
- Produk rasa memutar: SFP-OUT-HDR → PREMIX-01 → MIX-01/02 (+ cream dari CREAM-OUT-HDR) → MIXED-OUT-HDR → **kembali ke SFP mana pun**.
- ST → AT → FL **tetap** (CON-012..026): ST-01→AT-01→FL-01/02, ST-02→AT-02→FL-03/04, ST-03→AT-03→FL-05/06, ST-04→AT-04→FL-07|FL-08, ST-05→AT-05→FL-09/10. **Memilih filler berarti memilih ST & AT.** Di `05`, pasangan ini cocok 100%.

#### `line_dedication.csv`: 10 baris, 1 baris = 1 filler

| Field | Arti |
|---|---|
| `line_id` | FL-01..10 |
| `allowed_sku_ids` | Cairan yang boleh (`;`) |
| `pack_size_codes` | Ukuran yang boleh (`;`) |
| `source_aseptic_tank_id` | AT pemasok (tetap) |
| `speed_packph` | Sama dengan `asset_configuration` |

> ⚠️ Cairan × ukuran **tidak** otomatis sah. FL-01 boleh ESL-ST dan boleh 320, tetapi ESL-ST-320 tidak ada. Pakai tabel kompatibilitas di bawah.

#### `line_product_compatibility.csv` (58 baris) & `line_finished_sku_compatibility.csv` (116 baris)

Daftar kombinasi yang sah: line × cairan × ukuran (× market). `eligible` **selalu Y**; kombinasi yang tidak sah memang tidak ditulis. 116 = 58 × 2 market.

Kolom: `line_id`, `sku_id` (⚠️ cairan) atau `finished_sku_id` + `liquid_sku_id`, `pack_size_code`, `market_variant`, `eligible`.

### 4.3 Tahap 3: Aturan

#### `changeover_rules.csv`: ganti produk di filler

Aturan dicek berurutan, dan **yang pertama cocok dipakai** (durasi tidak dijumlah):

| `rule_id` | `precedence` | `condition` | `activity` | `duration_minutes` |
|---|---|---|---|---|
| VARIANT | FIRST | rasa berubah | Variant Changeover | 45 |
| SIZE | SECOND | rasa sama, ukuran beda | Size Change | 60 |
| PAPER | THIRD | rasa & ukuran sama, market beda | Paper Change | 15 |
| NONE | LAST | semua sama | None | 0 |

- `additional_note`: "override" = aturan atas menggantikan aturan bawah. **CIP dihitung terpisah** (independen).
- ⚠️ *Size Change* **tidak pernah muncul** di log `01`. Di riwayat, rasa selalu berganti tiap order (rotasi FC → CH → ST), sehingga VARIANT selalu menang.

#### `cip_rules.csv`: kapan CIP wajib (durasinya dari `asset_configuration`)

| `rule_id` | `trigger` → `requirement` |
|---|---|
| CIP_FLAVOUR | Cokelat/Stroberi → Full Cream: CIP wajib di aset yang dilalui |
| CIP_CH_ST | Cokelat ↔ Stroberi: CIP wajib |
| CIP_END_PRODUCTION | Akhir run/kampanye: aset diblokir sampai CIP selesai |
| CIP_EMPTY | Tangki kosong wajib CIP sebelum diisi lagi, **walau produknya sama** |
| CIP_DEDUP | Satu siklus CIP boleh menutup beberapa pemicu; jangan hitung durasinya dua kali |

Kolom lain: `asset_scope` (aset yang terkena).

Konsekuensinya, **FC → rasa tidak wajib CIP**; urutan terbaik adalah FC dulu. Di riwayat, filler tetap CIP 1× per order (6.624 CIP), karena setiap kampanye berakhir dan memicu END_PRODUCTION.

### 4.4 Tahap 4: Masa depan (input LactIQ)

#### `06_Future_Production_Planning.xlsx` › *Proposed Planning*: 88 baris = 44 SKU × 2 minggu

| Field | Arti |
|---|---|
| `proposal_id` | WPP-0001.. |
| `week` | 1 / 2 |
| `week_start_sunday` | 2026-11-01 / 2026-11-08 (hari Minggu) |
| `sku_id` | Produk jadi |
| `product_name`, `pack_size_ml`, `market` | Turunan dari `sku_id` |
| `target_packs` | Target pack seminggu (24 rb – 510 rb) |
| `target_volume_l` | = `target_packs` × ml / 1000. ⚠️ Ini liter **produk**, bukan liter susu segar. Untuk rasa, kalikan 0,9. |

Tidak ada filler, jam, tenggat, atau order. Target minggu 1 ≠ minggu 2 untuk setiap SKU.

#### `04_Milk_Receiving_Plan.xlsx` › *Future Supply*: 448 truk

| Field | Arti |
|---|---|
| `delivery_id` | FUT-RDLV-xxxxx |
| `delivery_note_no` | Nomor surat jalan: `SJ-<farm>-<tanggal>-F<no>` |
| `farm_id` | FARM-01..03 |
| `planned_departure_time` | Jam berangkat rencana (ada milidetik) |
| `planned_volume_l` | 27.405–27.634 L |
| `eta_delivery_note` | = berangkat + waktu tempuh tetap (FARM-01 90, FARM-02 150, FARM-03 190 menit) |

⚠️ Tidak ada `eta_historical` / `historical_prior_trip_count`. Kolom itu harus dihitung sendiri dari riwayat. Jarak antar truk per farm: 90–225 menit.

#### `02_Processing_Transactions.xlsx` › *Opening Inventory*: 28 tangki, snapshot 1 Nov 06:00

| Field | Arti |
|---|---|
| `opening_inventory_id` | OPEN-01..28 |
| `snapshot_time` | Selalu 1 Nov 06:00, yaitu titik awal horizon |
| `storage_id`, `storage_type` | 3 RMT, 15 SFP, 2 CRT, 5 AT, 1 PREMIX, 2 MIX |
| `liquid_sku_id`, `product_name` | Isi tangki. RMT berisi "Raw Milk" tanpa SKU. Tangki kosong = null. |
| `opening_volume_l` | Isi saat ini. Total 210.000 L: RMT 105 rb + 8 SFP 105 rb (satu SFP per cairan). |
| `capacity_l` | Sama dengan master |
| `opening_level_pct` | = volume / kapasitas × 100 |
| `filled_time` | Kapan diisi: RMT 04:00, SFP 04:30 |
| `material_age_hours` | = snapshot − `filled_time` |
| `holding_limit_hours` | Sama dengan master |
| `holding_deadline` | = `filled_time` + batas. **Paling cepat RMT-03 jam 14:00**: susunya harus sudah terpakai sebelum itu. |
| `last_cip_end_time` | CIP terakhir selesai (tangki kosong: 05:00) |
| `inventory_status` | `Available` (11) / `Empty - Clean Ready` (17, kosong dan sudah bersih) |
| `fresh_milk_fraction` | 1,0 untuk FC/WC/Skim/raw; 0,9 untuk rasa |
| `fresh_milk_equivalent_l` | = volume × fraksi. Total **204.900 L**. |

### 4.5 Tahap 5: Riwayat receiving

#### `04_Milk_Receiving_Plan.xlsx` › *Receiving Plan*: 9.200 truk (rencana dari truk yang sama dengan `03`)

| Field | Arti |
|---|---|
| `delivery_id` | RDLV-xxxxxx, kunci join 1:1 ke `03` |
| `delivery_note_no`, `farm_id` | Sama seperti di atas |
| `planned_departure_time` | Jam berangkat rencana |
| `planned_volume_l` | 19.682–31.037 L |
| `eta_delivery_note` | Berangkat rencana + waktu tempuh tetap per farm (90/150/190) |
| `eta_historical` | = berangkat rencana + **rata-rata tempuh aktual** semua trip farm itu yang sudah tiba sebelumnya. ⚠️ Tidak memasukkan telat berangkat, jadi rata-rata ±43 menit terlalu cepat. |
| `historical_prior_trip_count` | Jumlah trip farm itu yang **sudah tiba** sebelum truk ini dijadwalkan berangkat (cocok 99,5%), yaitu jumlah data di balik `eta_historical`. Nilai 0 → `eta_historical` = `eta_delivery_note`. |

#### `03_Milk_Receiving_History.xlsx` › *Receiving Actual*: 9.200 truk, 1 baris = 1 truk

Ikuti satu truk, **RDLV-000006** (FARM-03, TNK-003):

```
rencana berangkat 30 Apr 21:25, ETA surat jalan 1 Mei 00:35
berangkat 21:33 ─► tiba 01:11 (telat 36 mnt) ─4─► timbang masuk 01:15 (bruto 38.478 kg)
 ─3─► sampling 01:18–01:26 ─35─► lab rilis 02:01 ─0─► masuk bay UB-01 02:01
 ─8─► degassing DG-01 02:09–02:48 ─12─► timbang keluar 03:00 (tara 12.951 kg)
 → diterima 25.527 L (rencana 24.751, +776)
angka di panah = menit; median semua truk: 4 · 3 · 11 · 37 · 1 (antre 0–180) · 8 · 34 · 12
```

| Field | Arti dan jebakan |
|---|---|
| `delivery_id`, `delivery_note_no`, `farm_id` | Sama dengan rencana |
| `tanker_id` | TNK-xxx: 72 tanker, 24 per farm. Tiap tanker hanya milik satu farm. |
| `plate_no` | Plat nomor |
| `actual_departure_time` | Berangkat nyata: rencana −15 … +100 menit, sebaran seragam, tidak bisa diprediksi |
| `actual_arrival_time` | Tiba di pabrik. **Kolom jangkar** untuk memotong periode. |
| `weigh_in_time` | Timbang masuk (berat bruto) |
| `gross_weight_kg` | Berat truk + susu |
| `sampling_start_time`, `sampling_end_time` | Ambil sampel (8–14 menit) |
| `lab_release_time` | Lab lolos, boleh bongkar. Durasi 22–105 menit setelah sampel. ⚠️ Tidak ada kolom hasil lab; **semua lolos**. |
| `bay_id` | UB-01..04. Bay bernomor kecil diisi duluan (UB-01 2.985 truk … UB-04 1.716). |
| `bay_entry_time` | Masuk bay. Sama dengan `lab_release_time` bila bay kosong (50% truk). Sisanya antre 0–180 menit. |
| `weigh_out_time` | Timbang keluar, **setelah** keluar bay |
| `tare_weight_kg` | Berat truk kosong |
| `received_volume_l` | = gross − tare (1 kg = 1 L, cocok 100%). Rata-rata +2,9% di atas rencana. |
| `degassing_id` | DG-01 / DG-02. ⚠️ Satu degasser melayani **beberapa truk sekaligus** (50% tumpang tindih). |
| `degassing_active_hours` | = selesai − mulai degassing (jam) |
| `degassing_start_time`, `degassing_end_time` | Proses buang udara (22–59 menit) |
| `status` | Selalu `completed` |

> ⚠️ Bay sudah bebas **tepat 10 menit setelah `degassing_end_time`** dari truk sebelumnya, bukan saat `weigh_out_time`. Jadi lama bay terpakai = `bay_entry_time` → `degassing_end_time` + 10 menit.

### 4.6 Tahap 6: Riwayat produksi

#### `05_Production_Fulfillment.xlsx`: 6.624 baris, 1 baris = 1 **order produksi** (sisi rencana)

| Field | Arti dan jebakan |
|---|---|
| `production_order_id` | HPO-xxxxxx → join ke `01` |
| `production_date` | Tanggal kalender `planned_start_time`. ⚠️ Disimpan sebagai **teks**, bukan tanggal. |
| `sequence_no` | Urutan order **di filler itu** (1..736; FL-07/08 1..368). Bukan urutan global. |
| `sku_id` | Produk jadi |
| `product_name`, `flavour`, `pack_size_ml`, `market` | Turunan dari `sku_id` |
| `processing_type` | Proses hulu, ditentukan rasa: FC → *Thermization / Standardization*, CH → *Chocolate Blending*, ST → *Strawberry Blending*, Skim → *Separation / Standardization*, WC → *WC Preparation* |
| `production_group_id` | CAM-xxxxxx = **kampanye**: 1 run sterilizer → 1 AT → 1–2 filler, satu cairan. 2.944 kampanye berisi 2 order (filler berpasangan), 736 berisi 1 order (FL-07 / FL-08). |
| `filling_line_id`, `aseptic_tank_id`, `sterilizer_id` | Jalur tetap (lihat graf) |
| `planned_start_time`, `planned_end_time` | Rencana jalan filler. Durasi ≈ target / kecepatan × 1,06. Waktu tunggu & setup tidak dihitung. |
| `due_time` | Tenggat = `planned_end_time` + 30–100 menit |
| `target_packs` | 20 rb – 74 rb pack |
| `target_volume_l` | = pack × ml / 1000 |
| `rescheduled_to_po_id` | Order **berikutnya** (SKU & filler sama) yang menampung sisa target yang tidak tercapai. Kosong (116) = order terakhir SKU-filler itu. ⚠️ `target_packs` order tujuan **sudah termasuk** sisa ini, jadi jangan menjumlah target begitu saja (lihat §2.5 D). |
| `rescheduled_sequence_no`, `rescheduled_planned_start_time` | `sequence_no` & jam mulai order tujuan (cocok 100%) |

Polanya: 4 order per hari per filler (FL-07/08: 2 order).

#### `01_Filling_Machine_Transactions.xlsx`: 73.293 baris, 1 baris = 1 potongan waktu aktivitas 1 filler untuk 1 order

`stage` membedakan dua tahap:

- **Filling** = mesin isi.
- **Packing** = pengemasan karton sesudahnya.

⚠️ Satu run punya **2 baris Running** (Filling & Packing) dengan output yang sama. Untuk menghitung output, **pakai `stage = Filling` saja**.

| `activity` | Arti | Jumlah |
|---|---|---|
| Running | Jalan produksi. Bisa terpecah 2–3 baris kalau ada kerusakan. | 7.053 (+7.053 Packing) |
| Waiting Transfer | Filling: menunggu susu dari AT. Packing: menunggu hasil filling / sampel QC. | 10.338 + 14.535 |
| Waiting CIP Upstream | Menunggu CIP AT (kadang ST) selesai | 7.557 |
| Waiting Material | Menunggu susu SFP → ST (hulu belum siap) | 6.083 |
| CIP | CIP filler 60 menit, 1× per order | 6.624 |
| Variant Changeover | Ganti rasa 45 menit | 6.431 |
| Downtime - Machine Stop | ±11 menit, **selalu tepat sebelum Running**. Polanya terlalu rapi, jadi tanyakan mentor (sudah ada di `pertanyaan-mentor.md` §4). | 7.053 |
| Downtime - Equipment Fault | Kerusakan sungguhan | 383 |
| Paper Change | Ganti kertas LOCAL ↔ EXP, 15 menit | 183 |

| Field | Arti |
|---|---|
| `transaction_id` | FM-xxxxxxx |
| `machine_id` | FL-01..10 |
| `stage` | Filling / Packing |
| `production_order_id`, `production_group_id` | → `05` |
| `sku_id`, `product_name`, `pack_size_ml`, `market` | Produk jadi |
| `activity` | Lihat tabel di atas |
| `start_time`, `end_time`, `duration_hours` | `duration_hours` = selisih keduanya dalam jam |
| `running_hours` | = `duration_hours` jika Running, selain itu 0 |
| `output_good_packs` | Pack baik |
| `output_reject_packs` | Pack reject (±0,33%) |
| `output_volume_l` | Liter pack **baik saja** = good × ml / 1000 |
| `actual_speed_packph` | = kecepatan nameplate saat Running, selain itu 0. ⚠️ Selalu 100%: pack = kecepatan × jam, persis. |
| `related_asset_id` | Aset terkait: AT (Running, Waiting Transfer, Waiting CIP Upstream), **"SFP Storage"** generik (Waiting Material), FL sendiri (downtime). Kosong untuk CIP/changeover/paper. |
| `source_asset_id` | Asal aliran. Bisa berupa daftar, contoh `SFP-04;SFP-05;SFP-06` (526 variasi). |
| `destination_asset_id` | Tujuan: FL, atau ST untuk Waiting Material |
| `downtime_type` | Alasan dalam teks Indonesia (kosong saat Running). Ada 15 pola setelah ID aset dibuang, contoh "Conveyor macet / kemasan numpuk", "Nunggu susu … -> …". |
| `output_sampling_packs`, `output_sampling_volume_l` | Pack yang diambil QC (0–12) |
| `output_reject_volume_l` | Liter reject |
| `total_output_pcs` | = good + reject + sampling |
| `total_output_volume_l` | = jumlah ketiga volume |
| `sampling_minutes` | Waktu mesin untuk pack sampel = sampel / kecepatan × 60 (< 0,1 menit, abaikan) |

#### `02_Processing_Transactions.xlsx` › *Processing Transactions*: 122.248 baris

1 baris = 1 potongan waktu aktivitas 1 aset hulu dalam 1 kampanye, ditambah 706 baris kerusakan.

Ikuti satu kampanye, **CAM-000001** (ESL Full Cream, ST-01 → AT-01 → FL-01 & FL-02):

```
30 Apr 23:36–00:08  SFP-04/05/06  Storage Filled 16.844 L masing-masing (required_ready 23:43 → telat)
00:08–00:25         SFP           Holding
00:25:30–00:38      ST-01 Sterilizing 5.000 L   →  AT-01 Storage Filled 5.000 L (25%)
00:38–01:17         ST-01 Waiting Transfer (AT terisi, filler belum menarik)
                    FL-01: Waiting Material → Waiting Transfer → Machine Stop 00:55–01:07 → Running 01:07–03:29
01:07–03:29         AT-01 Supplying   |  01:17–03:10 ST-01 Sterilizing 45.532 L
03:29               semua CIP: ST-01 & AT-01 100 mnt (s.d. 05:09), SFP 80 mnt (s.d. 04:49)
neraca: 3 × 16.844 = 50.532 L = 5.000 + 45.532 L disterilkan
```

| Jenis aset | Urutan `activity` |
|---|---|
| SFP & AT | Storage Filled → Holding → Waiting Transfer → Storage Status - Supplying → … → CIP |
| ST | Waiting Material → Sterilizing → Waiting Transfer → … → CIP |
| Semua aset hulu | Downtime - Equipment Fault (tanpa kampanye) |

| Field | Arti dan jebakan |
|---|---|
| `transaction_id` | PR-xxxxxxx |
| `machine_id` | 37 aset. ⚠️ `SEP-01/02` = `1-Sep/2-Sep` di master. |
| `machine_type` | Kosong untuk SEP (83 baris) |
| `production_group_id` | CAM. Kosong untuk 706 baris kerusakan. |
| `product_name`, `processing_type` | ⚠️ **Tidak ada `sku_id`** |
| `filling_line_ids` | Filler yang dilayani, contoh `FL-01;FL-02` |
| `activity` | Lihat tabel di atas |
| `required_ready_time` | Jam tangki harus siap menurut rencana (hanya SFP/AT). Aktualnya selalu lebih lambat: SFP selesai diisi 15–275 menit sesudahnya. |
| `start_time`, `end_time`, `duration_hours` | Sama seperti `01` |
| `running_hours` | Hanya terisi untuk Sterilizing (= durasi) |
| `volume_l` | Hanya terisi untuk **Storage Filled** (liter yang diisi) dan **Sterilizing** (= laju ST × jam). Selain itu 0. ⚠️ AT *Storage Filled* hanya mencatat isi awal (7–35% volume kampanye); sisanya mengalir terus selama Supplying. |
| `start_level_pct`, `end_level_pct` | % isi tangki. Ada di Storage Filled dan sebagian Holding. |
| `holding_hours` | Lama produk diam di tangki = selesai diisi → mulai CIP (cocok 99,6%). Bandingkan dengan batasnya: SFP maks 6,6 jam (batas 14–18), AT maks 5,45 jam (batas 8). |
| `downtime_type` | Alasan dalam teks, contoh "Valve / level tank bermasalah", "Mesin proses stop", "CIP / cuci mesin" |
| `source_asset_id` | SFP: **"Prepared Product Release"** (sumber virtual). ST: daftar SFP. AT: ST. Kerusakan: aset itu sendiri. |
| `destination_asset_id` | SFP → ST, ST → AT, AT → daftar FL, kerusakan → "Next eligible process" |

> Per kampanye: volume isi SFP = volume disterilkan = total output filler ≈ **85% target** (77–86%). Artinya, sejak SFP diisi, hulu memang hanya menyiapkan susu sebanyak itu. Hati-hati menyimpulkan sebab-akibat: kemungkinan besar data ini dibuat mundur dari output.

---

## 5. Checklist jebakan (tempel di meja)

1. `sku_id` punya dua arti: cairan (master) vs produk jadi (transaksi).
2. Running ganda di `01` (Filling + Packing) → pakai Filling saja.
3. Kolom berisi daftar `;` (`source_asset_id`, `filling_line_ids`, `allowed_sku_ids`) → pecah dulu sebelum join.
4. Nama aset tidak konsisten: `SEP-0x` vs `x-Sep`, "SFP Storage" generik, "Prepared Product Release" virtual.
5. `production_date` berupa teks; milidetik di beberapa jam → bulatkan ke menit.
6. CSV: BOM di header, `N/A` sebagai teks.
7. `target_volume_l` = liter produk; susu segar = × 0,9 untuk rasa.
8. Batas hari 06:00 (masa depan) vs 00:00 (riwayat).
9. Kerusakan di `02` tidak terikat kampanye dan menjorok sampai 7 Nov.
10. Receiving tidak bisa di-join ke processing (korelasi harian 0).
11. `target_packs` memuat sisa order sebelumnya → Σ target menghitung ganda. Pakai permintaan asli = target − sisa masuk.
12. "0 tumpang tindih" ≠ "tidak berdampak". Kerusakan hulu menyatu di timeline dan memperpanjang kampanye ±durasinya.

---

## 6. Pertanyaan baru untuk mentor (dari analisis ini)

1. Hari produksi dihitung **06:00–06:00**? Minggu plan `06` mulai Minggu 00:00 atau 06:00?
2. 28 baris kerusakan tanggal 1–7 Nov di `02`: memang **skenario gangguan minggu 1**, atau sisa generator?
3. Riwayat 1 Mei mulai sebelum truk pertama tiba. Ada stok awal 1 Mei yang bisa diberikan?
4. Arti "WC" pada UHT-WC / *WC Preparation*?

---

## 7. Cek paham

Jawab dulu, baru buka jawabannya.

<details><summary>T1. <code>UHT-CH-200-EXP</code> bisa diisi di filler mana, dan lewat sterilizer mana?</summary>

FL-08, FL-09, FL-10 (kemasan SMALL_B). FL-08 lewat AT-04/ST-04; FL-09/10 lewat AT-05/ST-05.
</details>

<details><summary>T2. Filler selesai Cokelat 1 L LOCAL, berikutnya Full Cream 1 L LOCAL. Berapa menit changeover, dan wajib CIP?</summary>

Rasa berubah → VARIANT 45 menit. Cokelat → FC memicu CIP_FLAVOUR, jadi CIP wajib (filler 60 menit, plus aset hulu yang dilalui). CIP dihitung terpisah dari changeover.
</details>

<details><summary>T3. FL-08 jalan 2 jam untuk kemasan 200 ml. Berapa liter yang dipakai?</summary>

30.000 pack/jam × 2 × 0,2 L = 12.000 L, bukan 2 × 7.500.
</details>

<details><summary>T4. Kenapa jumlah truk Future Supply per tanggal kalender 24, 32, …, 8?</summary>

Jadwalnya disusun per hari pabrik 06:00–06:00 (32 truk per hari). Kalau dihitung per tanggal kalender, hari pertama dan terakhir terpotong.
</details>

<details><summary>T5. Kalau output 6 bulan dihitung dari semua baris Running di <code>01</code>, hasilnya ±168% target. Kenapa?</summary>

Setiap run tercatat dua kali (stage Filling & Packing). Pakai stage Filling saja.
</details>

<details><summary>T6. Kapan bay UB-01 bisa dipakai truk berikutnya?</summary>

10 menit setelah `degassing_end_time` truk sebelumnya, bukan setelah `weigh_out_time`.
</details>

<details><summary>T7. Stok mana yang harus dipakai paling dulu pada 1 Nov?</summary>

RMT-03: deadline 14:00, karena batasnya 10 jam sejak diisi 04:00. Setelah itu RMT-01/02 (16:00), lalu SFP (22:30).
</details>
