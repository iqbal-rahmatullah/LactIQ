# Case 2: Jadwal produksi (PPIC)

Gambaran umum cara LactIQ menyusun jadwal produksi. Detail model penjadwalan: **[Model CP-SAT](case2-model-cpsat.md)**.

Receiving (Case 1, [case1-receiving.md](case1-receiving.md)) memberi **jam susu siap** dari tiap truk. Jadwal produksi memakai jam itu untuk menentukan **order mana jalan di mesin mana, jam berapa**.

## 1. Input

| Input | Isi | Dari mana |
|---|---|---|
| Plan mingguan | target pack per SKU per minggu (44 SKU) | Excel plan, upload H-3 (`06_Future_Production_Planning.xlsx`) |
| Susu | stok awal + jam siap susu tiap truk. Susu baru bisa dipakai filler ±2 jam setelah siap di tangki mentah (proses thermizer → sterilizer → aseptic tank; angka asumsi) | receiving |
| Master mesin & aturan | mesin filler, kecepatan, SKU yang boleh per mesin, aturan ganti produk & CIP, aseptic tank bersama | CSV master mitra |
| Master downtime | lama langkah awal mesin + lama kerusakan per penyebab | data riwayat (lihat bagian 5) |

## 2. Dari target SKU ke order

Excel hanya berisi **target per SKU per minggu**. LactIQ memecahnya menjadi **order**: satu order = **satu kali jalan di satu mesin**, lengkap dengan jam mulai dan selesai.

**Langkah 1: bagi minggu ke blok.** Order dikunci per blok, H-1 sebelum blok mulai (blok 1 dikunci Sabtu, blok 2 dikunci Selasa).

| Blok | Waktu | Target yang dipecah |
|---|---|---|
| Blok 1 | Minggu 06.00 – Rabu 06.00 (3 hari) | 3/7 target mingguan tiap SKU |
| Blok 2 | Rabu 06.00 – Minggu 06.00 (4 hari) | sisa target (termasuk yang tidak muat di blok 1) |

**Langkah 2: pecah per SKU.** Satu order maksimal **12 jam di mesin paling lambat** yang boleh membuat SKU itu. Jumlah order = target blok ÷ (kecepatan mesin paling lambat × 12 jam), dibulatkan ke atas, lalu dibagi sama besar.

```
ESL Cokelat 1 L ekspor: 282.456 pack seminggu
 → Blok 1 = 3/7 × 282.456 = 121.053 pack
 → mesin yang boleh: FL-01 (12.000/jam), FL-02 (10.000), FL-03 (12.000), FL-04 (10.000)
 → mesin paling lambat 10.000 × 12 jam = 120.000 pack per order
 → 121.053 > 120.000 → dipecah 2 order: 60.527 + 60.526 pack

UHT Full Cream 250 ml lokal: Blok 1 = 218.736 pack
 → mesin paling lambat 24.000 × 12 jam = 288.000 → cukup 1 order
```

**Langkah 3: penjadwal memilih mesin dan jam** untuk tiap order (bagian 3). Order yang tidak muat di blok dibawa ke blok berikutnya.

*Catatan: batas 12 jam dan pembagian 3/7 adalah asumsi prototipe. Di riwayat, satu order rata-rata ±40.000 pack (±1,5–4 jam).*

## 3. Cara menyusun jadwal

Penyusun jadwal memakai **CP-SAT** (OR-Tools), yaitu solver yang mencari jadwal terbaik sambil mematuhi semua aturan.

1. **Jadwal awal cepat (greedy):** order diurutkan per produk, ditaruh di mesin yang paling cepat selesai, dengan aturan susu, aseptic tank, dan blokir dipatuhi.
2. **CP-SAT mencari jadwal yang lebih baik** dalam batas waktu (30 detik).
3. **Dipakai yang terbaik** di antara keduanya.

**Urutan tujuan:** pack terbanyak masuk blok → waktu ganti produk sedikit → selesai secepatnya.

**Aturan yang selalu dipatuhi:**

| Aturan | Sumber |
|---|---|
| SKU hanya ke mesin yang boleh (mis. 320 ml hanya FL-01; 200/250 ml hanya FL-08–10) | `line_finished_sku_compatibility.csv` |
| Kecepatan mesin 10.000–30.000 pack/jam | `line_dedication.csv` |
| Ganti produk: rasa 45 · ukuran 60 · market 15 menit (yang terbesar yang berlaku) | `changeover_rules.csv` |
| CIP filler 60 menit: Cokelat/Stroberi → Full Cream, Cokelat ↔ Stroberi | `cip_rules.csv` |
| Dua mesin satu aseptic tank tidak boleh jalan bersamaan dengan produk cair berbeda | `line_dedication.csv` |
| Order tidak mulai sebelum susunya cukup | stok awal + jam siap truk (receiving) |
| Langkah awal 11 menit setiap order mulai *(rencana)* | master downtime |

Rincian variabel, batasan, dan parameter: **[Model CP-SAT](case2-model-cpsat.md)**.

## 4. Kapan jadwal berubah

| Kapan | Jadwal |
|---|---|
| Sebelum kunci blok | bebas di-generate ulang |
| Setelah kunci blok (H-1) | berlaku, tidak diedit manual |
| Hari H | berubah **hanya karena kejadian** → usulan → PPIC setujui |

Kejadian yang bisa mengubah jadwal:

| Kejadian | Dari | Akibat |
|---|---|---|
| Mesin rusak | PPIC centang mesin + penyebab (lama otomatis dari master) | order di mesin itu disusun ulang: **pindah ke mesin lain kalau aturan memungkinkan** *(rencana; kode sekarang hanya bisa mundur)*, kalau tidak mundur |
| Kerak terdeteksi | tombol deteksi kerak → cek lapangan benar *(cara deteksi: [case2-deteksi-kerak.md](case2-deteksi-kerak.md); data sensor belum ada)* | aset di-CIP, order terdampak disusun ulang |
| Susu hilang / terlambat | receiving (lab gagal, truk tidak datang / terlambat) | order yang kekurangan susu mundur |
| Truk datang lebih awal | receiving | order yang menunggu susu bisa maju |

Semua perubahan berupa **usulan**; jadwal yang berlaku tidak berubah sampai PPIC menyetujui. Supervisor hanya melihat. **Satu kejadian = satu usulan**, disetujui masing-masing; usulan berikutnya antre dan dihitung ulang otomatis setelah usulan sebelumnya diputuskan.

### Ringkasan setiap perubahan jadwal (LLM)

Setiap **usulan** perubahan jadwal (dari kejadian apa pun: mesin rusak, kerak, susu hilang, truk terlambat / lebih awal) disertai **ringkasan dalam bahasa sehari-hari**, supaya PPIC cepat paham tanpa membaca tabel.

```
Usulan #12 · ST-03 kerak terkonfirmasi
"ST-03 perlu dibersihkan 110 menit mulai 13.30. Akibatnya 3 order di FL-05 dan FL-06
 mundur sekitar 2 jam. Target blok tetap tercapai 96%. Tidak ada mesin lain yang terkena."
[Setujui]   [Tolak]
```

| Aturan | Isi |
|---|---|
| Model | **Ollama self-host** di server pabrik (model awal `qwen3:8b`). Tidak ada API LLM eksternal; data tidak keluar pabrik |
| Tugas LLM | **hanya merangkum** usulan: apa yang terjadi, order mana berubah, dampaknya ke target |
| Angka | **selalu dari penjadwal** (CP-SAT). LLM menerima angka jadi dan tidak boleh menghitung atau mengubahnya |
| Kalau LLM mati / lambat / jawaban aneh | dipakai **kalimat template** dengan angka yang sama. Layar tidak pernah kosong |
| Panjang | 2–3 kalimat, Bahasa Indonesia sederhana, tanpa singkatan yang tidak dijelaskan |

Aturan lengkap: [docs/rules/platform.md](../rules/platform.md).

## 5. Downtime: tanpa machine learning

**Keputusan:** downtime **tidak** diprediksi dengan machine learning. Data riwayat hanya dipakai untuk tahu **jenis downtime apa saja dan berapa lama**, lalu dijadikan **master**.

**Kenapa tidak pakai ML?** Hasil pengecekan data riwayat (Mei–Oktober 2026):

| Jenis | Temuan | Kesimpulan |
|---|---|---|
| "Machine Stop" filler (7.053 kejadian) | **tepat 1× setiap kali filler mulai jalan**, selalu 11 menit, langsung disusul jalan. Muncul di jam 02/08/14/20 hanya karena di riwayat filler mulai jalan tiap 6 jam | ini **langkah awal rutin**, bukan kerusakan → cukup jadi aturan tetap |
| "Equipment Fault" filler (383) dan kerusakan mesin proses (±600) | **merata di semua jam dan hari**, lamanya mirip di semua penyebab | jamnya **tidak bisa ditebak** → prediksi jam rusak hampir pasti salah |

Jadi yang berguna dari data adalah **lamanya**, bukan jamnya.

**Master downtime:**

| Jenis | Penyebab | Lama default (median riwayat) |
|---|---|---|
| **Langkah awal filler** | setiap order / setiap mesin jalan lagi | **11 menit** (otomatis di jadwal) |
| Kerusakan filler | Sensor filling error | 60 menit |
| | Cardboard packer macet | 55 menit |
| | Robot nyangkut / posisi tidak pas | 55 menit |
| | Sealing bermasalah | 50 menit |
| | Conveyor macet / kemasan menumpuk | 48 menit |
| | Paper nyangkut / mark meleset | 46 menit |
| | Suhu filling tidak masuk setpoint | 37 menit |
| Kerusakan mesin proses | Sterilizer | 54 menit |
| | Thermizer | 52 menit |
| | Tangki (SFP, aseptic, mentah, mixing, cream) | ±30 menit |

**Cara pakai:**
- **Langkah awal 11 menit** langsung dimasukkan ke setiap order saat jadwal dibuat. Tanpa konfirmasi.
- **Tidak ada cadangan waktu untuk kerusakan.** Jadwal diisi penuh; kalau mesin rusak, baru disusun ulang. Alasannya: mesin filler di jadwal blok 1 hanya terpakai ±39%, jadi jam kosong yang ada sudah cukup menampung kerusakan (±30 menit per mesin per blok). Cadangan baru dipertimbangkan kalau pemakaian mesin di atas ±85%.
- **Kerusakan** tidak dipasang di jadwal sebelumnya. Saat terjadi, PPIC mencentang **mesin + penyebab**; lama default terisi dari master (bisa diubah) → LactIQ menyusun usulan → PPIC setujui.
- Data riwayat juga dipakai untuk ringkasan supervisor (penyebab yang paling banyak makan jam: conveyor 93 jam, sealing 75, packer 64 jam dalam 6 bulan) dan demo (29 kerusakan asli 1–7 November di file 02).

## 6. Hasil minggu 1 (prototipe, 30 detik)

*Persentase blok 1 berubah tiap kali dijalankan, karena CP-SAT berhenti di batas 30 detik sebelum menemukan jadwal terbaik.*

| Blok | Target | Terjadwal | Order |
|---|---|---|---|
| Blok 1 | 4.492.230 pack | 89,9–97,9% | 43–47 |
| Blok 2 | 6.262.590 pack | 93,9% | 56 |
| Kerak ST-01, Minggu 18.00, 110 menit | — | tetap 93,9% | hanya FL-01/02 disusun ulang |
| FL-08 rusak, Senin 08.00, 4 jam | — | tetap | 1 order digeser, 0,2 detik |

## 7. Belum diputuskan / belum dibuat

1. Pembagian blok: **3 + 4 hari dipakai dulu** (pilihan lain tetap ditanyakan ke mentor, [pertanyaan-mentor.md](pertanyaan-mentor.md) bagian 4).
2. Ukuran order: **bebas, bisa diatur di Pengaturan** (default prototipe maks 12 jam; riwayat ±40.000 pack).
3. Langkah awal 11 menit: benar langkah rutin? → **ditanyakan ke mentor** (bagian 4).
4. Langkah awal 11 menit, pindah mesin saat rusak, dan "jadwal lebih rapi" belum ada di kode (lihat [Model CP-SAT](case2-model-cpsat.md) bagian Rencana perbaikan).
5. Kode masih memakai receiving 109 menit; seharusnya 97 menit (koreksi data pompa).
6. Tombol "Setujui" usulan, dan migrasi database (Alembic) belum dibuat.

## Cara menjalankan (developer)

```bash
cd backend && uv run python scripts/make_import_minggu1.py   # Excel impor minggu 1
uv run python scripts/seed.py                                # tabel + master + minggu 1
uv run fastapi run --port 8000                               # API: http://localhost:8000/api/docs
cd ../frontend && npm run dev                                # Rencana → Simulasi CP-SAT
```

| Endpoint | Fungsi |
|---|---|
| `POST /api/import/weekly` | impor plan + truk + stok (semua baris dicek) |
| `GET /api/plan/summary?week=1` | ringkasan plan, truk, mesin |
| `POST /api/schedule/generate` `{week, block, time_limit_s}` | susun jadwal blok |
| `POST /api/schedule/event` `{run_id, kind: downtime\|fouling, asset_id, at, duration_min}` | susun ulang karena kejadian |
| `GET /api/schedule/latest?week=1&block=1` | ambil jadwal terakhir |
