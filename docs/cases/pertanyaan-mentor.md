# Pertanyaan untuk mentor

Daftar hal yang perlu dikonfirmasi ke mentor / mitra sebelum receiving dan penjadwalan dibuat final. Urut dari yang paling penting.

## 1. Jadwal truk: sebulan penuh atau tidak?

**Yang ada di dataset:** `04_Milk_Receiving_Plan.xlsx`, sheet **Future Supply**, berisi **448 truk** untuk **1–14 November saja (2 minggu)**: minggu 1 219 truk, minggu 2 225 truk, ditambah 4 truk dini hari 15 Nov.

**Rencana LactIQ:** jadwal truk di-upload **sekali di awal bulan** untuk 1 bulan.

**Pertanyaan:**
1. Di pabrik, jadwal truk dari farm dikirim **untuk berapa lama sekaligus**: 1 bulan, 2 minggu, atau per minggu?
2. **Kapan** dikirim (tanggal berapa / H-berapa), dan **oleh siapa** (farm atau bagian pembelian susu)?
3. Kalau jadwal truk **berubah di tengah bulan** (tambah / kurang trip), apakah dikirim ulang file penuh, atau hanya perubahannya?

## 2. Plan produksi mingguan: formatnya sama dengan dataset?

**Yang ada di dataset:** `06_Future_Production_Planning.xlsx`, sheet **Proposed Planning**, berisi **2 minggu** (minggu 1 dan 2 November). Setiap minggu 44 baris: **produk (SKU) + target pack seminggu**. **Tidak ada order**, tidak ada jam, tidak ada mesin.

**Rencana LactIQ:** PPIC meng-upload plan **per minggu** dengan format yang sama persis (SKU + target pack). LactIQ yang memecah target menjadi **order** (mesin + jam mulai/selesai).

**Pertanyaan:**
1. Apakah plan mingguan di pabrik memang **hanya target per SKU per minggu**, persis seperti file 06?
2. Apakah pemecahan target menjadi order selama ini dikerjakan **PPIC secara manual**? Jadi wajar kalau LactIQ yang membuat order?
3. Apakah ada **tenggat atau prioritas** per SKU (misalnya ekspor harus selesai hari tertentu)? Di file 06 tidak ada.
4. Plan mingguan biasanya diterima **hari apa**? (usulan kami: Kamis, H-3 sebelum minggu mulai hari Minggu)

## 3. Kalau susu tidak cukup untuk produksi

**Contoh kasus:** minggu 1 November, susu dari truk 6.056.583 L, kebutuhan 6.150.154 L → truk saja **kurang 93.571 L**. Kalau stok awal tidak menutup (atau ada truk gagal lab / tidak datang), susu seminggu kurang.

**Yang sudah dibuat (27 Nov):** cek mingguan `sisa minggu lalu + diterima + akan datang − kebutuhan`, dihitung ulang setiap tombol truk. Kalau kurang, banner merah di semua halaman → halaman **Rencana › Kecukupan susu**, PPIC memilih:
- **A. Minta pasokan susu.** LactIQ menghitung jumlah truk (kekurangan ÷ ±27.400 L) di jam ETA paling sepi; PPIC mengonfirmasi ke farm.
- **B. Mundurkan order ke minggu depan.** Potong rata, pack yang dipotong tampil sebagai "hasil mundur" di minggu depan (target asli tetap terlihat).
- **C. Kurangi target.** Potong rata, tidak dipindah.

Yang menyetujui: **PPIC langsung** (keputusan owner, sementara).

**Pertanyaan:**
1. Di pabrik, kalau susu kurang, **biasanya ditangani bagaimana**: tambah truk / beli susu dari luar, kurangi target, atau keduanya?
2. Kalau **tambah truk**: bisa di minggu yang sama? Berapa lama dari minta sampai truk datang?
3. Kalau **target dikurangi**: sisa target **dibawa ke minggu berikutnya**, atau **hilang** (tidak diproduksi)?
4. Produk mana yang **dikurangi duluan**? Ada prioritas (misalnya ekspor didahulukan, atau produk tertentu tidak boleh kurang)? Apakah aturan kami (semua SKU turun dengan persen yang sama) masuk akal?
5. Siapa yang **memutuskan**: PPIC sendiri, atau perlu persetujuan atasan / bagian sales? *(prototipe: PPIC langsung)*

## 4. Jadwal produksi: pembagian blok dan ukuran order

**Pembagian blok.** Jadwal dikunci per blok 3 hari, tapi seminggu 7 hari tidak terbagi rata. Pilihan yang kami pertimbangkan:

| Pilihan | Isi |
|---|---|
| 3 + 4 hari *(prototipe sekarang)* | Blok 1 Minggu–Selasa, Blok 2 Rabu–Sabtu |
| 3 + 3 + 1 hari | sisa 1 hari jadi blok kecil |
| Blok 3 hari bergulir | tidak terikat minggu: Min–Sel, Rab–Jum, Sab–Sen, dst. |

**Pertanyaan:**
1. Di pabrik, jadwal produksi biasanya **dikunci per berapa hari**? Kapan dikunci (H-1 jam berapa)?
2. Dari pilihan di atas, mana yang paling sesuai dengan cara kerja PPIC?

**Ukuran order.** Plan dari industri hanya berisi **target per SKU per minggu**, tidak ada aturan cara memecahnya menjadi order. Prototipe kami memecah sendiri:
- target blok ÷ (kecepatan mesin paling lambat × **12 jam**), dibulatkan ke atas, lalu dibagi sama besar;
- contoh: ESL Cokelat 1 L blok 1 = 121.053 pack → 2 order @ ±60.500 pack.

Di riwayat (file 05), satu order rata-rata **±40.000 pack (±1,5–4 jam)**, ±5,8 order per SKU per minggu.

**Pertanyaan:**
3. Di pabrik, **bagaimana PPIC memecah target SKU menjadi order**? Ada aturan baku (per batch, per jumlah pack, per lama jalan)?
4. **Apa yang membatasi ukuran satu order**: kapasitas sterilizer / aseptic tank per batch, batas simpan, jadwal CIP, atau kebiasaan saja?
5. Lebih baik kami ikut riwayat (±40.000 pack per order) atau batas waktu (mis. maks 12 jam)?

**Langkah awal filler 11 menit.** Di riwayat (file 01), "Downtime - Machine Stop" muncul **7.053 kali, tepat 1× setiap kali filler mulai jalan**: selalu sesudah "Waiting Transfer", selalu ±11 menit (maks 13), lalu langsung "Running". Penyebab yang tercatat: conveyor macet, cardboard packer, sealing, paper, robot, sensor. Polanya terlalu teratur untuk kerusakan acak, jadi kami menganggapnya **langkah awal rutin** dan memasukkannya ke setiap order sebagai aturan tetap (bukan downtime).

6. Apakah benar setiap kali filler mulai jalan ada **langkah awal ±11 menit** (misalnya setting, pemanasan, buang kemasan awal)?
7. Kalau benar, apakah juga berlaku **setelah ganti produk / CIP**, atau hanya saat mulai dari kondisi berhenti?
8. Kalau sebenarnya **bukan** langkah rutin (memang macet sungguhan), apakah pola "selalu sebelum jalan" di data ini hanya karena data sintetis?

## 5. Stok awal tiap minggu

**Yang ada di dataset:** stok awal (Opening Inventory) hanya **satu kali**, 1 Nov 06.00 (204.900 L setara susu segar).

**Sudah diputuskan (owner):** minggu 2 dst. **dihitung LactIQ dari neraca volume** (aliran susu dilacak: masuk − terpakai − loss per tangki, format sama dengan sheet Opening Inventory). Neraca produksi masuk tahap berikutnya (#54, #55); sampai itu, prototipe memakai **tersedia − kebutuhan minggu lalu** (minimal 0) dengan tanda "perkiraan".

## 6. Angka yang kami simpulkan sendiri dari data riwayat

| Angka | Nilai yang kami pakai | Pertanyaan |
|---|---|---|
| Timbangan | 1 timbangan, 4 menit per truk | benar hanya 1 timbangan? |
| Titik ambil sampel | 2 titik (2 truk bersamaan) | benar 2? |
| Bay dibereskan | ±10 menit setelah pompa selesai | wajar? |

## 7. Asumsi yang kami buat sendiri

| Asumsi | Nilai | Pertanyaan |
|---|---|---|
| Batas mundur yang cukup "alert" (bukan susun ulang) | 30 menit | wajar? |
| Order yang tidak boleh digeser | yang mulai < 2 jam lagi | wajar? |

## 8. Truk gagal lab / tidak datang

1. Kalau **lab tidak lolos**, susunya dikembalikan ke farm atau dibuang? Bisa minta **truk pengganti** di hari yang sama?
2. Kalau truk **tidak datang** (mogok / kecelakaan), biasanya bagaimana pabrik menutup kekurangan susunya?

## 9. Data sensor (untuk deteksi kerak)

Data sensor (suhu, flow, level tangki, dan lainnya) **tidak ada** di dataset. Apakah datanya bisa diberikan, walaupun contoh beberapa hari saja? Rencananya: [case2-deteksi-kerak.md](case2-deteksi-kerak.md).

1. Data 7 sensor (suhu, flow rate, level tangki, holding time, kaustik CIP, efisiensi CIP, suhu di mesin) **per menit**, per sterilizer, minimal 2–4 minggu.
2. Catatan CIP sterilizer: kapan, dan alasannya (terjadwal atau karena kerak)? Di riwayat CIP sterilizer ±4× per hari × 110 menit.
3. Catatan kapan kerak benar-benar ditemukan.
4. Apakah ada sensor **tekanan** (selisih tekanan masuk/keluar)?

## 10. Bay dan degasser

**Yang terlihat di data:** di master (`asset_connections.csv`) keempat bay masuk satu pipa kumpul (`RECEIVING-HDR`) yang bercabang ke DG-01 dan DG-02. Tetapi di riwayat 9.200 truk pasangannya selalu tetap: UB-01/02 → DG-01 (lalu ke tangki RMT), UB-03/04 → DG-02 (langsung ke thermizer). Selain itu, 114 truk (1,2%) menunggu bay tertentu ±16 menit padahal bay lain sudah kosong lebih dulu.

1. Apakah pasangan bay–degasser itu **aturan pipa/valve**, atau hanya kebiasaan?
2. Kenapa truk kadang **menunggu bay tertentu** walaupun ada bay lain yang kosong (misalnya tangki tujuan penuh, atau thermizer sedang berhenti)?
3. **Kapan susu boleh langsung ke thermizer lewat UB-03/04 (DG-02), dan kapan harus disimpan dulu di tangki susu mentah?** Data tidak mencatat aliran ke tangki/thermizer; di riwayat DG-02 hanya dipakai saat UB-01/02 penuh (akibat ketersediaan bay, bukan keputusan proses). *Prototipe: bay dipesan nomor terkecil yang kosong; DG dan tujuan mengikuti bay.*

*Lab tidak perlu ditanyakan:* tidak ada di master/riwayat, dan riwayat menunjukkan lab tidak pernah antre (sampai 10 sampel bersamaan, lama uji tetap ±39 mnt). Dimodelkan 1 lab tanpa batas antrean.
