# Deteksi kerak (fouling): rencana

Sub-bahasan [case2-jadwal-produksi.md](case2-jadwal-produksi.md). Status: **rencana, belum dikerjakan. Data sensor belum ada di dataset.**

## Tujuannya

Kerak (endapan susu) menempel di pipa pemanas sterilizer. Panas jadi sulit pindah ke susu, mesin bekerja lebih berat, dan pada akhirnya harus CIP (cuci) di luar jadwal.

LactIQ ingin **memberi peringatan sebelum kerak parah**, supaya CIP bisa direncanakan:

```
Sensor (tiap 1 menit) → LactIQ hitung indikator kerak
   → ⚠ alert di atas jadwal: "Indikasi kerak ST-03, perkiraan melewati batas ±14.20"
   → [Uji lapangan] → operator cek
        ├─ Ya, ada kerak  → CIP sterilizer → jadwal mesin terdampak bergeser (usulan → PPIC setujui)
        └─ Tidak ada      → dicatat; jadwal tetap
```

Angka di jadwal (kapan CIP, order mana bergeser) tetap dihitung penjadwal (CP-SAT). ML hanya memberi **sinyal kapan perlu dicek**.

## Data sensor

Menurut mitra (wawancara TB2, TB4): *"Semua ada sih data-data itu."*

| Sensor | Dipakai untuk |
|---|---|
| Suhu (produk masuk / keluar, medium pemanas) | inti hitungan kerak |
| Flow rate | menghitung panas yang pindah ke susu |
| Sensor suhu di mesin | suhu titik pemanas |
| Level tangki | konteks (mesin jalan / kosong) |
| Holding time | konteks proses |
| Kaustik CIP | kualitas CIP terakhir |
| Efisiensi CIP | seberapa bersih setelah CIP (titik awal hitungan) |

**Status:** data ini **tidak ada** di dataset mitra. Perlu diminta (lihat [pertanyaan-mentor.md](pertanyaan-mentor.md) bagian 9). Sampai datanya ada, kita memakai **dataset publik** (data sensor penukar panas / fouling susu) untuk menguji hitungan dan demo, dengan label jelas bahwa itu bukan data mitra.

**Pengambilan data:** penjadwal latar (APScheduler) menarik data sensor **tiap 1 menit** per mesin, disimpan sebagai riwayat per mesin, lalu indikator dihitung ulang.

## Cara mendeteksi: bertahap

### Tahap 1: hitungan fisika, diuji dengan dataset publik

Acuan: Tarapata et al. 2025, *Approaches for Measuring and Predicting Fouling During Thermal Processing of Dairy Solutions* (Comprehensive Reviews in Food Science and Food Safety, 24:e70209), di `dataset/refrence/`.

| Indikator | Rumus sederhana | Artinya kalau naik / turun |
|---|---|---|
| **Selisih suhu** | suhu medium pemanas − suhu produk keluar | **naik** → perlu panas lebih untuk hasil sama → ada kerak |
| **Kemampuan pindah panas relatif** | U ÷ U₀; U dihitung dari flow dan suhu masuk/keluar; U₀ = nilai sesaat setelah CIP | **turun** (mis. di bawah 85%) → ada kerak |
| **Hambatan kerak** | Rf = 1/U − 1/U₀ | **naik** → kerak menebal |

**Perkiraan "pukul berapa":** kerak biasanya tumbuh cepat di awal lalu melambat (kurva Kern–Seaton: Rf(t) = Rf∞ × (1 − e^(−βt))). Kurva ini dicocokkan ke data sejak CIP terakhir, lalu diperpanjang untuk menebak **kapan Rf melewati batas** → jam itulah yang muncul di alert.

### Tahap 2: machine learning (setelah ada data asli + hasil uji lapangan)

| Model | Fungsi | Data latih |
|---|---|---|
| **Peramal suhu keluar** (LSTM, atau gradient boosting yang lebih ringan) | meramal suhu produk keluar / Rf beberapa jam ke depan → jam peringatan lebih tepat | riwayat sensor per menit |
| **Penilai kerak** (Random Forest / gradient boosting) | memberi skor "kemungkinan kerak sungguhan" supaya alert palsu berkurang | fitur: tren Rf, selisih suhu, flow, holding time, jam sejak CIP, produk yang diproses, kaustik & efisiensi CIP terakhir. **Label**: hasil uji lapangan (Ya/Tidak) + catatan CIP |

Tahap 2 baru dipakai kalau **terbukti lebih baik** dari tahap 1 pada data uji. Kalau tidak, tahap 1 tetap dipakai.

**Label tumbuh sendiri:** setiap kali operator menjawab uji lapangan (Ya/Tidak), jawaban itu disimpan sebagai data latih.

## Tampilan di halaman Jadwal

```
⚠ Indikasi kerak ST-03 · kemampuan pindah panas 82% · perkiraan melewati batas ±14.20
   Mesin terdampak: FL-05, FL-06 (lewat AT-03)
   [Uji lapangan]

→ Hasil uji lapangan:  [Ya, ada kerak]   [Tidak ada]
   Ya    → usulan: CIP ST-03 110 menit mulai 13.30, order FL-05/06 bergeser → PPIC setujui
   Tidak → dicatat; alert ditutup
```

Kode penyusun ulang untuk kerak sudah ada: `reschedule_for_fouling` di [generate_schedule.py](../../backend/app/solver/generate_schedule.py). CIP sterilizer = blokir 110 menit di 2 filler yang disuplai sterilizer itu.

## Kenapa ini bernilai

Di riwayat Mei–Oktober (file 02), sterilizer **CIP ±4× per hari × 110 menit**, yaitu **37,5% waktu sterilizer habis untuk CIP**, lebih banyak dari waktu sterilizing (34,6%). Kemungkinan CIP dilakukan terjadwal, bukan berdasarkan kondisi. Kalau deteksi kerak andal, ke depan CIP bisa dilakukan **saat memang perlu**, sehingga waktu produksi bertambah. *(Ini potensi; perlu data sensor asli untuk membuktikan.)*

## Cara mengukur berhasil

| Ukuran | Target awal |
|---|---|
| Alert yang benar (uji lapangan = Ya) | ≥ 70% |
| Waktu peringatan sebelum melewati batas | ≥ 1–2 jam |
| Alert palsu | ≤ 1 per sterilizer per minggu |

## Yang perlu dari mitra

1. Data 7 sensor di atas, **per menit**, minimal 2–4 minggu, per sterilizer.
2. Catatan CIP (mulai, selesai, alasan: terjadwal atau karena kerak).
3. Catatan kapan kerak benar-benar ditemukan (untuk label).
4. Apakah ada **sensor tekanan** (selisih tekanan masuk/keluar)? Jurnal menyebut ini indikator kerak yang kuat, tapi tidak ada di daftar sensor.

## Belum diputuskan

1. Batas alert: U/U₀ < 85%? Dicocokkan setelah ada data asli.
2. Tahap 2 dikerjakan untuk hackathon, atau cukup tahap 1 + dataset publik?
4. Dataset publik mana yang dipakai (perlu dicari dan dicek lisensinya).
3. Cakupan: sterilizer saja dulu, atau juga thermizer?
