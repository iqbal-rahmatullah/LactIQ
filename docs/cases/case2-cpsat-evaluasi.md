# Evaluasi penjadwal CP-SAT (Case 1–3)

Hasil implementasi API dan backtest per 28 Nov 2026. Rencana dan aturan: [case2-cpsat-plan.md](case2-cpsat-plan.md). Semua angka berasal dari engine (`backend/app/solver/`) dengan data mitra di `dataset/`. Angka mesin sementara hard-code dari CSV master di `app/solver/master.py`; nanti diganti parameter dinamis. Solver dibatasi waktu dan memakai banyak thread, jadi angka bisa sedikit berbeda tiap kali dijalankan (bagian 4.3).

## Ringkasan

⟨RINGKASAN⟩

## 1. Yang sudah dibangun

### 1.1 Alur pemakaian

```mermaid
flowchart TD
  subgraph M["Mingguan (Case 1)"]
    G1["Sabtu: generate 7 hari<br/>blok 1 + rencana blok 2"] --> L1["kunci blok 1"] --> G2["Selasa: generate ulang blok 2<br/>dengan keadaan nyata"] --> L2["kunci blok 2"]
  end
  subgraph H["Hari H (halaman truk)"]
    B["Tombol truk (Case 3) atau<br/>keputusan susu kurang (Case 2)"] --> I{"Cek dampak susu"}
    I -- aman --> X["info saja"]
    I -- "mundur / maju / susu kurang" --> P["Usulan susun ulang + ringkasan"]
    P --> A{"PPIC"}
    A -- setujui --> J["jadwal berlaku diganti"]
    A -- tolak --> K["jadwal lama tetap"]
  end
```

### 1.2 Endpoint (`/api/schedule`)

| Endpoint | Kasus | Isi |
|---|---|---|
| `POST /weeks/{week}/generate` | 1 | susun 7 hari dari target + jam susu siap tiap truk (ML). Setelah blok 1 dikunci, hanya blok 2 yang disusun ulang |
| `GET /weeks/{week}` | – | jadwal berlaku: order per filler, kampanye per jalur, potongan + tangki simpan, ringkasan angka |
| `POST /weeks/{week}/lock` `{blok}` | 1 | kunci blok 1 (Sabtu) atau blok 2 (Selasa) |
| `GET /weeks/{week}/milk-impact` | 3 | cek cepat tanpa solver setelah tombol truk: aman / mundur / maju |
| `POST /weeks/{week}/proposals` `{alasan, catatan}` | 2, 3 | usulan susun ulang sisa blok berjalan; di blok 1 rencana blok 2 ikut disesuaikan |
| `GET /weeks/{week}/proposals` | – | daftar usulan |
| `POST /proposals/{id}/approve` · `/reject` | – | usulan jadi jadwal berlaku / ditolak |

Jadwal yang berlaku tidak berubah sampai usulan disetujui. Setiap run disimpan (`schedule_run`: aktif / usulan / ditolak / diganti) beserta potongan (`schedule_item`, termasuk tangki simpan) dan kampanye (`schedule_campaign`); migrasi `f6a2b9c3d7e8`.

### 1.3 Isi engine (`backend/app/solver/`, tanpa DB/FastAPI)

| Modul | Tugas |
|---|---|
| `master.py` | angka mesin dari CSV master mitra (sementara hard-code) |
| `split.py` | SKU → jalur (dibagi sebanding kecepatan filler) → potongan ≤ 30.000 L; tanda **wajib** (3/7) atau **boleh maju** |
| `greedy.py` | jadwal awal yang sah: rotasi rasa per jalur; saat susun ulang mengikuti urutan jadwal lama |
| `model.py` · `engine.py` | CP-SAT tahap 1 (pack terbanyak, wajib bobot 2) → tahap 2 (pack dikunci; kampanye sedikit, SKU tidak tersebar, selesai cepat, geser sedikit). Selalu ada cadangan: tidak pernah lebih buruk dari jadwal awal |
| `plan.py` | minggu 2 blok, generate ulang blok 2, susun ulang (freeze, tarik order blok berikutnya), pengaman |
| `impact.py` | cek cepat dampak susu: aman / mundur / maju |
| `tanks.py` | tangki simpan nyata untuk tiap potongan |
| `metrics.py` | angka pembanding: pack, CIP per jenis mesin, ganti produk, pemakaian filler, susu terendah |
| `validate.py` | pemeriksa independen untuk test dan backtest (bagian 2.3) |

### 1.4 Keputusan yang dipakai di kode (mohon dikonfirmasi owner)

| Keputusan | Di kode |
|---|---|
| 3/7 | **lantai lunak** per SKU di blok 1 (wajib bobot 2, boleh maju bobot 1), bukan batas: sisa waktu blok 1 diisi order blok 2 |
| Hasil mundur minggu lalu | semuanya masuk wajib blok 1 (pilihan a) |
| Opsi & prioritas | satu jadwal, tanpa SKU prioritas |
| Freeze | potongan yang sudah jalan atau tangkinya sudah terisi tidak berubah. Yang mulai < 2 jam lagi dijaga dengan penalti geser ×20, tidak dikunci mati |
| Pengaman | generate tidak lebih buruk dari jadwal awal; usulan tidak lebih buruk dari jadwal lama yang masih sah dengan data susu terbaru |

## 2. Cara uji

### 2.1 Data

| | Minggu 1 Nov (rencana nyata) | 25–31 Okt (backtest) |
|---|---|---|
| Target | file 06 week 1: 44 SKU, 10.481.868 pack (butuh 6,15 jt L susu) | order riwayat yang dijadwalkan mulai minggu itu (file 05): 44 SKU, 9.593.496 pack (butuh 5,57 jt L susu) |
| Susu masuk | file 04 *Future Supply*: 221 truk, 6.056.583 L. Jam siap = ETA surat jalan + median telat farm (62/63/61 mnt) + 97 mnt dari tiba sampai selesai degassing | file 03: 342 truk, 8.975.178 L, jam selesai degassing asli |
| Stok awal | 204.900 L (Opening Inventory 1 Nov) | 204.900 L (asumsi; stok 25 Okt tidak tercatat) |
| Pembanding | – | log asli file 01 (filler) dan 02 (proses), 25 Okt 06:00 – 1 Nov 06:00 |

Minggu Oktober kelebihan susu ±3,6 jt L, jadi backtest Oktober menguji **kapasitas mesin dan CIP**. Kecukupan susu diuji di minggu November.

### 2.2 Setelan

- Backtest: 30 detik per tahap, 8 thread. Satu generate = 2 blok × (cek jadwal awal + tahap 1 + tahap 2).
- Aplikasi: `SOLVER_MAX_SECONDS=10` (default `.env.example`), ikut diukur.
- Dijalankan di laptop pengembang (Windows), bukan server pabrik.

### 2.3 Pemeriksa independen (`validate.py`)

Setiap jadwal hasil backtest dan susun ulang diperiksa ulang di luar model:

- filler boleh untuk SKU itu; lama isi dan lama thermizer sesuai kecepatan;
- 1 filler 1 potongan sekali waktu, dengan jeda ganti ukuran 60 / market 15 mnt dan langkah awal 11 mnt;
- thermizer (58.000 L/jam) dan premix masing-masing satu antrean; produk siap ≥ 30 mnt sebelum diisi;
- diam di tangki simpan ≤ 14 jam; ≤ 15 tangki terpakai; tiap potongan dapat tangki nyata yang bebas (Skim tidak ke SFP-13..15);
- kampanye: 1 produk cair, ≤ 12 jam, CIP 100/110 mnt sebelum kampanye berikutnya, tidak ada kampanye kosong;
- aliran ke 2 filler ≤ laju keluar aseptic tank;
- susu di tangki mentah tidak pernah minus.

Batas fisik yang **belum dimodelkan** ikut diukur (dilaporkan, tidak ditolak): isi tangki susu mentah vs kapasitas RMT-01..03 (210.000 L) dan umur susu mentah (FIFO) vs batas diam 12 jam.

⟨HASIL⟩

## 5. Perbaikan yang dibuat dari evaluasi ini

| Temuan | Perbaikan |
|---|---|
| 1 potongan tidak dapat tangki simpan yang bebas (Okt, 30 dtk). Model hanya membatasi total 15 tangki; cara pilih tangki memakai tangki Skim untuk produk lain saat 15 tangki penuh | produk non-Skim mendahulukan SFP-13..15; kalau masih bentrok, penugasan dicari ulang dengan CP-SAT kecil. Potongan Skim paling banyak 3 bersamaan (batas 12), jadi tidak perlu aturan tambahan di model |
| Generate seminggu kalah dari jadwal awal saja (Okt 98,99% vs 100%): blok 1 dioptimasi tanpa melihat blok 2 | jadwal awal 7 hari (±2 dtk) ikut dihitung; yang pack-nya lebih banyak dipakai |
| Usulan setelah truk **lebih awal** malah mengurangi 38.565 pack (batas waktu solver) | usulan tidak boleh lebih buruk dari jadwal lama selama jadwal lama masih sah dengan data susu terbaru |
| Pemeriksa di test belum mengecek jeda ganti produk, langkah awal, aseptic tank, dan tangki nyata | `validate.py` dipakai di test dan backtest |

## 6. Belum ditangani dan masih harus divalidasi

⟨SISA⟩

## 7. Menjalankan ulang

```bash
cd backend
# backtest Case 1 (semua skenario) → JSON; tiap jadwal diperiksa validate.py
PYTHONPATH=. .venv/Scripts/python scripts/backtest_schedule.py ../dataset hasil.json 30
# satu/beberapa skenario saja, digabung ke JSON yang ada
PYTHONPATH=. .venv/Scripts/python scripts/backtest_schedule.py ../dataset hasil.json 30 nov_dasar,okt_dasar
# evaluasi susun ulang Case 2/3 (minggu 1 Nov, kejadian Senin 12:00)
PYTHONPATH=. .venv/Scripts/python scripts/eval_replan.py ../dataset susun_ulang.json 10
# test
TEST_DATABASE_URL=postgresql+psycopg://… uv run pytest tests/test_solver.py tests/test_schedule_api.py
```

Skenario backtest: `nov_dasar`, `nov_premix_24000`, `nov_kampanye_2_3_jam`, `nov_utilisasi_90`, `okt_dasar`, `okt_kampanye_2_3_jam`, `okt_utilisasi_97`. Hasil JSON berisi data mitra, jadi jangan di-commit.
