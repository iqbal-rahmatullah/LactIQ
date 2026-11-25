# Model CP-SAT penjadwalan

Rincian model penjadwal di [`backend/app/solver/generate_schedule.py`](../../backend/app/solver/generate_schedule.py). Gambaran umum: [case2-jadwal-produksi.md](case2-jadwal-produksi.md).

**CP-SAT** adalah solver dari Google OR-Tools. Kita memberi **pilihan** (order bisa di mesin mana, mulai jam berapa), **aturan** yang tidak boleh dilanggar, dan **tujuan**; CP-SAT mencari jadwal terbaik dalam batas waktu.

## 1. Variabel keputusan

Untuk setiap order (potongan target SKU, lihat [case2-jadwal-produksi.md](case2-jadwal-produksi.md) bagian 2):

| Variabel | Artinya |
|---|---|
| `present` (ya/tidak) | order masuk blok ini atau dibawa ke blok berikutnya |
| `on_line[mesin]` (ya/tidak) | order jalan di mesin mana (hanya mesin yang boleh) |
| `start`, `end` (menit sejak blok mulai) | jam mulai dan selesai |
| interval opsional per mesin | lama = pack ÷ kecepatan mesin; hanya aktif di mesin yang dipilih |

Order yang sudah dikunci (sedang jalan / dalam 2 jam) menjadi interval tetap.

## 2. Batasan (aturan yang tidak boleh dilanggar)

| # | Batasan | Cara di model | Sumber |
|---|---|---|---|
| 1 | Satu order di tepat satu mesin yang boleh | jumlah `on_line` = `present` | `line_finished_sku_compatibility.csv` |
| 2 | Satu mesin satu order dalam satu waktu | `add_no_overlap` per mesin (termasuk order terkunci dan blokir) | — |
| 3 | Urutan dan waktu ganti produk | `add_circuit` per mesin: kalau B setelah A, maka mulai B ≥ selesai A + waktu ganti | `changeover_rules.csv`, `cip_rules.csv` |
| 4 | Dua mesin satu aseptic tank: produk cair beda tidak bersamaan | pasangan order beda produk di FL-01/02, 03/04, 05/06, 07/08, 09/10 harus berurutan | `line_dedication.csv` |
| 5 | Susu cukup | `add_reservoir_constraint`: stok awal + susu truk masuk di jam siapnya, order mengurangi susu saat mulai; isi tidak boleh di bawah 0 | receiving |
| 6 | Blokir (mesin rusak, CIP kerak) | interval tetap di mesin terdampak | kejadian hari H |
| 7 | *(rencana)* Langkah awal 11 menit | ditambahkan di awal setiap order dan setelah blokir | master downtime |

**Waktu ganti produk** (yang terbesar yang berlaku):

| Dari → ke | Menit |
|---|---|
| beda rasa | 45 |
| beda ukuran kemasan | 60 |
| beda market (lokal / ekspor) | 15 |
| + CIP: Cokelat/Stroberi → Full Cream, Cokelat ↔ Stroberi | + 60 |
| SKU sama berurutan | 0 |

## 3. Tujuan

Saat ini satu rumus berbobot:

```
maksimalkan  10 × pack yang masuk blok  −  50 × menit ganti produk  −  jumlah jam selesai
```

Artinya: utamakan pack sebanyak mungkin, lalu kurangi ganti produk, lalu selesai secepatnya.

## 4. Cara mencari

| Langkah | Isi |
|---|---|
| Jadwal awal | **greedy**: order diurutkan per produk cair, ditaruh di mesin yang paling cepat selesai; mematuhi susu (grid 30 menit), aseptic tank, blokir |
| CP-SAT | cari bebas, `max_time_in_seconds = 30`, 8 worker |
| Pilih | yang pack-nya paling banyak (greedy atau CP-SAT); catatan hasil menyebut mana yang menang |

## 5. Susun ulang di hari H

Dipakai saat ada kejadian. Prinsip: **perubahan sekecil mungkin**.

| Aturan | Isi |
|---|---|
| Freeze | order yang sedang jalan atau mulai < 2 jam tidak digeser |
| Titik awal | jadwal lama jadi petunjuk (`hint`) untuk CP-SAT |
| Lingkup | hanya mesin terdampak yang dihitung ulang; mesin lain dikunci |
| Hasil | usulan → PPIC setujui |

**Mesin terdampak dihitung dari jalur pipa** (`asset_connections.csv`): sterilizer → aseptic tank → 2 filler.

```
ST-01 → AT-01 → FL-01, FL-02
ST-02 → AT-02 → FL-03, FL-04
ST-03 → AT-03 → FL-05, FL-06
ST-04 → AT-04 → FL-07, FL-08
ST-05 → AT-05 → FL-09, FL-10
```

### Pindah mesin, tidak selalu menunggu *(rencana)*

Saat sebuah mesin berhenti, order tidak selalu harus menunggu mesin itu pulih. Kalau aturan memungkinkan, order **pindah ke mesin lain** (lini penolong).

1. **Cari lini penolong:** mesin lain yang boleh membuat SKU order terdampak, dan jalurnya tidak ikut berhenti.
2. **Susun ulang mesin terdampak + lini penolong.** Order di lini penolong yang belum jalan boleh bergeser, tapi diberi **penalti geser** supaya perubahannya kecil.
3. **Tampilkan 2 usulan ke PPIC:** **A. Pindah** (order pindah, beberapa order lain bergeser sedikit) vs **B. Tunggu** (order mundur sampai mesin pulih).

```
ST-01 berhenti 4 jam (Senin 08.00) → FL-01/02 tidak dapat produk
  A. Pindah ke jalur ST-02 (FL-03/04)
     3 order dipindah · 2 order FL-03 bergeser 40 menit · target tetap
  B. Tunggu ST-01 pulih
     5 order mundur 4 jam · 1 order masuk blok 2
  [Pilih A]   [Pilih B]
```

Dari data: SKU yang biasa jalan di FL-01/02, **12 SKU** boleh di FL-01–04 (bisa pindah ke jalur ST-02); **4 SKU** kemasan 320 ml hanya boleh di FL-01 (harus menunggu).

Aturan aseptic tank bersama tetap berlaku di lini penolong. **Kode saat ini belum bisa pindah**: mesin lain dikunci, jadi order hanya bisa mundur.

### Kejadian dan cara masuk ke model

| Kejadian | Masuk ke model sebagai |
|---|---|
| Mesin rusak (centang PPIC) | blokir di mesin terdampak, lama dari master downtime |
| Kerak terkonfirmasi | blokir CIP di jalur terdampak |
| Susu hilang (lab gagal / truk tidak datang) | susu truk itu dihapus dari batasan susu |
| Truk terlambat | jam siap susu digeser di batasan susu |
| Truk datang lebih awal | jam siap susu dimajukan; tujuan "selesai secepatnya" menarik order yang menunggu susu jadi lebih awal |

## 6. Parameter

| Parameter | Nilai sekarang | Keterangan |
|---|---|---|
| Panjang blok | 3 hari (blok 1) / 4 hari (blok 2) | asumsi, belum diputuskan |
| Maks per order | 12 jam di mesin paling lambat | asumsi; riwayat ±40.000 pack |
| Efisiensi mesin | 100% kecepatan nameplate | `line_efficiency` |
| Batas waktu solver | 30 detik | `time_limit_s` |
| Freeze | 120 menit | order yang tidak digeser |
| Susu: tiba → siap | 97 menit (kode masih 109) | receiving, koreksi data pompa |
| Susu: tangki mentah → filler | 120 menit | asumsi |
| Stok pengaman | 0 L | sesuai keputusan receiving |
| Langkah awal filler | 11 menit *(rencana)* | master downtime |

## 7. Rencana perbaikan

| # | Perbaikan | Hasil yang diharapkan |
|---|---|---|
| 1 | **Tujuan dua tahap**: pack terbanyak dulu, kunci angkanya, lalu ganti produk + CIP paling sedikit | pack tidak turun, ganti produk minimum |
| 2 | **Urutan rasa per mesin**: Full Cream dulu, lalu Cokelat *atau* Stroberi, CIP di ujung | CIP 1× per mesin per blok |
| 3 | **Ukuran order ditentukan solver** (pack per potongan jadi variabel) | SKU sama jalan sekali panjang |
| 4 | **Penalti SKU tersebar** ke banyak mesin | SKU tetap di 1–2 mesin |
| 5 | **Produk terakhir blok 1 dibawa ke blok 2** | tidak ada ganti produk tersembunyi di batas blok |
| 6 | **Dipecah per kelompok mesin** (FL-01–04, FL-05/06, FL-07, FL-08–10), susu dibagi dulu | model kecil, CP-SAT bisa optimal dalam hitungan detik |
| 7 | **Langkah awal 11 menit** per order | jadwal sesuai pola riwayat |
| 8 | **Lini penolong** (pindah mesin) + penalti geser + 2 usulan | kejadian tidak selalu membuat order mundur |

## 8. Belum dimodelkan

- CIP berkala sterilizer, SFP, dan aseptic tank (di riwayat ±4×/hari × 110 menit untuk ST/AT).
- Batas simpan (holding) di aseptic tank dan SFP.
- Kapasitas sterilizer (mis. ST-02 24.000 L/jam vs FL-03 + FL-04 ±22.000 L/jam).
- Sisa isi aseptic tank saat sterilizer berhenti (filler sebenarnya masih bisa jalan beberapa jam).
