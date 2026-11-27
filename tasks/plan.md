# Rencana: Hari H receiving lengkap + Kecukupan susu mingguan

Sumber kebenaran: deck Pen `bootcamp2/Deck_Gambaran_Proyek.pen`, slide **HH 1–6** (sudah dikoreksi owner). Rencana lama (T1–T23, selesai): `tasks/arsip/`. Jangan commit tanpa diminta.

## Context

Receiving tahap awal sudah jalan:
- **Backend:** import jadwal truk, prediksi tiap tahap dengan ML, 7 tombol truk + Tidak datang, cek susu mingguan, keputusan kekurangan (mundur, kurangi, tambah truk, aman).
- **Frontend:** Penerimaan, Jadwal truk, Plan mingguan + `ShortageDialog`, semua memakai API.

**Kondisi halaman `/penerimaan` sekarang (dicek 27 Nov):**
- stepper masih 8 langkah, sampai "Selesai pompa";
- alur visual hanya: di jalan → gerbang & timbang → sampel & lab → 4 bay;
- belum ada degasser, tujuan susu, dan timbang keluar;
- 32 truk tampil dalam satu daftar panjang.

**Yang diminta owner:**
1. Alur tombol hari H yang lengkap (10 langkah).
2. Halaman Penerimaan menampilkan **seluruh proses receiving** dengan jelas.
3. Kasus penerimaan yang bisa membuat target mingguan tidak tercapai.
4. Alert saat susu minggu ini tidak cukup, plus halaman Rencana › Kecukupan susu.

**Keputusan owner:**
- **Scope** hanya dari truk berangkat sampai susu diterima pabrik. Downtime, CIP, tangki, dan penjadwal produksi masuk tahap produksi (#31, #36, #38, #47, #49, #50).
- **Jam = jam klik tombol.** Tidak ada input jam atau perkiraan tiba.
- **Volume resmi** = timbang masuk − timbang keluar.
- **Master data truk** berisi tanker, farm, dan plat, tanpa berat.
- **Bay dipesan otomatis saat Tiba**, lalu dikonfirmasi saat Masuk bay.
- **Cek kecukupan** hanya mingguan, dengan dua status (cukup / tidak cukup). Batas minggu = **Minggu 06.00**; aturan batas hitung 4 jam dibatalkan.
- **Pilihan PPIC** saat tidak cukup: Minta pasokan susu, Mundurkan ke minggu depan, Kurangi target. Tidak ada label "Disarankan". Hasil mundur harus terlihat jelas di minggu berikutnya.

---

## 1. Alur 10 tombol (HH 2)

Tombol harus berurutan; kalau di luar urutan, ditolak. Isian PPIC hanya berat, hasil lab, dan konfirmasi bay. Field jam di `TruckEventIn` dihapus; server memakai jam sekarang, atau jam simulasi saat demo.

| # | Tombol | Isian | Dicatat (kolom data mitra) | Dihitung ulang LactIQ | Status |
|---|---|---|---|---|---|
| 1 | Berangkat | — | `actual_departure_time` | perkiraan tiba (ML, ±21 mnt) | ada |
| 2 | Tiba di pabrik | — (bay dipesan otomatis) | `actual_arrival_time`, bay pesanan | jam susu siap (hibrida, ±14 mnt); pill "lebih awal X mnt" | ada; pesan bay **baru** |
| 3 | Timbang masuk | berat truk + susu (kg) | `weigh_in_time`, `gross_weight_kg` | — | ada |
| 4 | Sampel mulai | — | `sampling_start_time` | antre titik sampel (2 titik) | **baru** |
| 5 | Sampel selesai | — | `sampling_end_time` | perkiraan hasil lab (±37 mnt) | ada, ganti nama |
| 6 | Hasil lab | Lolos / Tidak lolos + alasan | `lab_release_time`, hasil | lolos → antre bay; tidak lolos → susu keluar pasokan, cek kecukupan | ada |
| 7 | Masuk bay | konfirmasi bay pesanan (bisa ganti) | `bay_entry_time`, `bay_id` | susu siap dari jam masuk | ada; bug 10 mnt bersih-bersih |
| 8 | Mulai degassing | — (degasser otomatis dari bay) | `degassing_start_time`, `degassing_id` | susu siap = mulai + lama degassing ML (±3 mnt) | **baru** |
| 9 | Selesai degassing | — | `degassing_end_time` | susu masuk pasokan; bay bebas 10 mnt kemudian | ada (`selesai_pompa`) |
| 10 | Timbang keluar | berat truk kosong (kg) | `weigh_out_time`, `tare_weight_kg`, `received_volume_l` | volume resmi = masuk − keluar → cek kecukupan | **baru** |

**Cabang:**
- **Lebih lambat dari ETA:**
  - otomatis Terlambat kalau sudah berangkat dan lewat 30 mnt dari perkiraan tiba, atau belum berangkat dan lewat 60 mnt dari rencana berangkat (aturan sudah ada);
  - tombol Tiba jadi merah, dan PPIC cukup menekan Tiba;
  - truk yang tidak datang sama sekali → tombol Tidak datang;
  - tiba lewat Minggu 06.00 → susunya pindah ke minggu berikutnya.
- **Lebih cepat dari ETA:**
  - pill "lebih awal X mnt" + kartu **Rekomendasi: majukan susu** (Majukan / Abaikan), hanya kalau ada bay kosong saat truk tiba;
  - Majukan = truk didahulukan masuk bay, dan jam susu siap baru dipakai di cek kecukupan;
  - memajukan order produksi menunggu #50.
- **Lab tidak lolos / Tidak datang:** volume truk = 0 di pasokan, lalu cek kecukupan.

## 2. Bay, degasser, lab (HH 6), tanpa ML

| | Aturan | Dasar |
|---|---|---|
| **Bay** | dipesan saat Tiba = bay dengan nomor terkecil yang kosong saat perkiraan lab lolos; dikonfirmasi di Masuk bay. Kalau bay pesanan masih terisi, LactIQ menawarkan bay kosong nomor terkecil berikutnya. Bay kosong = 10 mnt setelah degassing truk sebelumnya selesai | 99,1% riwayat; `BAY_EXCLUSIVE`; 60% truk masuk saat hanya 1 bay kosong |
| **Degasser** | otomatis dari bay: UB-01/02 → DG-01 → tangki susu mentah (RMT-01/02/03); UB-03/04 → DG-02 → langsung thermizer (TH-01/02). Jalur ditampilkan sebagai info | 100% riwayat; `asset_connections`. Data tidak mencatat aliran ke tangki/thermizer (log 02 hanya berisi kerusakan RMT/TH; SFP diisi dari "Prepared Product Release"). DG-02 dipakai hanya saat UB-01/02 penuh: akibat ketersediaan bay, bukan keputusan proses |
| **Lab** | tidak ada pilihan; bongkar hanya setelah lab lolos | tidak ada di master/riwayat; `RECEIVING_GATE`. Lab **tidak pernah antre**: sampai 10 sampel bersamaan, lama uji tetap ±39 mnt (korelasi 0,00). Titik sampel 2 (maks 2 truk bersamaan; tunggu median 3 mnt, P90 8) |

ML tidak dipakai untuk memilih. ML (simulasi antrean + hibrida) dipakai untuk memperkirakan kapan bay kosong dan jam susu siap.

**Antre bay di riwayat:** 50% truk antre; P90 71 mnt; maks 180 mnt. Penyebabnya jadwal bergelombang (±20 truk tiba di jam 06–08) melawan kapasitas ±4,6 truk/jam. November rata, tiap 45 mnt, jadi antre ±0. Untuk demo antre, pakai jadwal "padat".

## 3. Master data truk

- Tabel `tanker`: tanker_id, farm_id, plat. **Tanpa berat**, karena volume selalu dari timbang masuk − timbang keluar.
- Diisi sekali dari riwayat `03` (72 tanker, 24 per farm) lewat skrip seed. Data tidak di-commit.
- Dikelola di Pengaturan › Truk (lihat, tambah, ubah).
- Tidak ada isian plat di alur tombol (owner menghapusnya di Tiba).

## 4. Perkiraan ML per langkah (sudah ada)

| Bagian | Cara | Hasil uji Sep+Okt (3.051 truk) |
|---|---|---|
| Lama telat tiba, ambil sampel, uji lab | ML (XGBoost/LightGBM) | seri dengan median (tahap acak) |
| Lama perjalanan setelah Berangkat | ExtraTrees | seri (13,4 mnt) |
| Lama degassing | gabungan boosting, membaca volume | **menang**: 3,3 vs 4,4 mnt |
| Jam susu siap setelah Berangkat / Tiba / Lab lolos | **hibrida** (simulasi antrean + XGBoost) | **menang**: 23,6 / 14,4 / 5,1 vs 25,3 / 15,4 / 6,5 mnt |
| Antre timbang, titik sampel, bay | simulasi antrean | — |

**Penyesuaian:**
- setelah Masuk bay atau Mulai degassing, hibrida "Lab lolos" berhenti dipakai; susu siap = jam asli + lama degassing ML;
- perkiraan Timbang keluar = selesai degassing + median 12 mnt;
- aturan bay di simulasi diganti ke nomor terkecil.

## 5. Kasus penerimaan yang mengganggu target mingguan (HH 3)

**K1–K3 belum pernah terjadi di 9.200 truk**; untuk demo, kasusnya dibuat lewat tombol, dan frekuensinya tidak diklaim. Masalah kualitas input (stok awal, jadwal tidak lengkap) dikesampingkan, karena file unggahan sudah divalidasi.

| # | Kasus | Terlihat di | Dampak ke neraca mingguan | Data | Bukti |
|---|---|---|---|---|---|
| K1 | Truk tidak datang | Terlambat → Tidak datang | berkurang ±27.400 L | 0 dari 9.200 | M1 J1 7:08, M4 #3 |
| K2 | Lab tidak lolos | Hasil lab → Tidak lolos | berkurang ±27.400 L per truk | 0 dari 9.200 | R2 0:08:55; E4 (gagal 3% → peluang cukup minggu 2 tinggal 63%) |
| K3 | Volume timbang di bawah rencana | Timbang keluar | berkurang sebesar selisihnya | 0 dari 9.200; nyatanya +1,4…+4,3% | R2 0:10:24 |
| K4 | Truk telat, susu siap lewat Minggu 06.00 | Tiba / Selesai degassing | ±27.400 L pindah ke minggu depan | 5 truk dalam 27 minggu (maks 1/minggu) vs perkiraan LactIQ | R2 0:53:27; M1 7:58 |
| K5 | Lab lama atau antre bay di dekat batas minggu | Hasil lab · Masuk bay | mendorong K4 | lab 22–105 mnt; antre bay P90 71 mnt | data 03; R2 0:16:41 |
| K6 | Truk datang lebih awal | Tiba | susu masuk lebih cepat; dekat batas bisa masuk minggu sebelumnya | 1 dari 4 truk ≥ 30 mnt lebih awal | data 03 |

## 6. Kecukupan susu mingguan + alert (HH 1, HH 4)

```
selisih = sisa minggu lalu + susu sudah diterima + susu akan datang − kebutuhan plan minggu ini
selisih ≥ 0 → cukup (tidak ada alert) · selisih < 0 → tidak cukup (banner merah + rekomendasi)
```

- **Jendela minggu:** Minggu 06.00 → Minggu berikutnya 06.00, berdasarkan perkiraan jam susu siap tiap truk.
- **Sisa minggu lalu:**
  - minggu 1 = Opening Inventory 1 Nov 06.00 (204.900 L);
  - minggu 2 dst. = **dihitung LactIQ dari neraca volume** (aliran susu yang dilacak: masuk − terpakai − loss per tangki, format sama dengan sheet Opening Inventory). Neraca produksi masuk tahap berikutnya (#54, #55); sampai saat itu dipakai tersedia − kebutuhan minggu lalu, ditandai "perkiraan".
- **Sudah diterima** = Σ `received_volume_l` truk yang sudah timbang keluar.
- **Akan datang** = Σ `planned_volume_l` truk lain. Truk ditolak lab atau tidak datang = 0.
- **Kebutuhan** = target plan × porsi susu (Full Cream 100%, rasa 90%) + **mundur dari minggu lalu** (§7).
- **Penyebab:** daftar perubahan sejak awal minggu (rencana awal, selisih timbang, truk ditolak / tidak datang, pindah minggu), lengkap dengan liter dan truk.
- **Pemicu hitung ulang:** setiap tombol truk.
- **Alert** (global di `AppShell`):
  - satu banner merah per minggu: judul "Susu minggu N kurang ±X L", penyebab terbesar, setara pack / % target, tombol **Lihat & atasi** ke `/rencana/kecukupan-susu?minggu=N`;
  - muncul saat status berubah atau kekurangan bertambah; Tutup (×) menyembunyikan sampai ada kejadian baru;
  - saat kembali cukup: banner hilang + notifikasi hijau;
  - dialog Lab tidak lolos / Tidak datang menautkan ke halaman yang sama; opsi A/B/C lama di dialog lab dihapus.

## 7. Halaman Rencana › Kecukupan susu (HH 5)

- **Header:** pemilih minggu + status (Kurang ±X L / Cukup).
- **Neraca minggu ini** sebagai rumus kotak, dengan jumlah truk di kotak "sudah diterima" dan "akan datang".
- **Kenapa berubah sejak awal minggu** + tautan ke daftar truk minggu ini.
- **3 kartu pilihan** (memakai ulang isi `ShortageDialog` + `ReductionTable`), masing-masing dengan angka dampak, tanpa "Disarankan":

  | Pilihan | Isi | Backend |
  |---|---|---|
  | Minta pasokan susu | ⌈kurang ÷ volume truk⌉ truk di jam ETA paling sepi; farm/jam bisa diubah; PPIC mengonfirmasi ke farm | `tambah_truk` (label diganti) |
  | Mundurkan order ke minggu depan | potongan rata (% sama tiap SKU) ditambahkan ke target minggu berikutnya; plan minggu depan harus sudah diunggah | `mundur` |
  | Kurangi target | potongan rata, tidak dipindah | `kurangi` |

- **Bar aksi** menempel di bawah: pilihan + Simpan keputusan.
- **Setelah simpan:** hitung ulang → cukup → banner hilang. Truk tambahan muncul di Jadwal truk (asal: tambahan) dan memakai 10 tombol yang sama.
- **Hasil mundur terlihat jelas di minggu berikutnya:**
  - **Plan mingguan minggu N+1:** banner "Termasuk X pack hasil mundur dari minggu N · keputusan PPIC [tanggal jam] ([penyebab])", dan kolom "+ Mundur dari minggu N" berupa chip oranye per SKU.
  - **Kecukupan minggu N+1:** kotak kebutuhan dipecah jadi "Plan minggu N+1" + "Mundur dari minggu N" (oranye).
  - **Asal mundur bisa diklik:** minggu, waktu keputusan, dan penyebab.
  - Perlu data per SKU: `carried_from_week`, `carried_packs`, `decision_id`. Pisahkan dari `adjusted_packs`, supaya target asli tetap terlihat.

## 8. Halaman Penerimaan: seluruh proses receiving terlihat (permintaan owner)

- **Alur proses** (perluasan "Alur truk hari ini"): di jalan → gerbang & timbang masuk → sampel (2 titik) → lab QC → bay UB-01..04 → degasser DG-01/02 → tujuan (tangki susu mentah / langsung thermizer) → timbang keluar. Tiap stasiun menampilkan truk yang sedang ada di sana. Bay menampilkan status terisi / bersih-bersih / kosong / dipesan.
- **Daftar truk dikelompokkan per tahap:** Di jalan · Di pabrik · Selesai · Bermasalah (terlambat, ditolak, tidak datang), dengan jumlah per tab. Ini menggantikan satu daftar panjang.
- **Kartu truk:** stepper 10 langkah (jam asli vs perkiraan), bay pesanan, jalur degasser, volume resmi setelah timbang keluar, pill Terlambat / lebih awal + kartu Majukan.
- **KPI atas:** truk hari ini, susu sudah diterima (volume resmi), sedang di lab, bay terpakai, dan status kecukupan minggu ini (tautan ke halaman Kecukupan).
- Dicek di desktop dan 390 px; tidak ada teks terpotong.

## 9. Tugas

Urutan mengikuti dependensi. Semua cek backend dan frontend harus lulus. Tidak ada commit.

**T1. Alur 10 tombol + bay pesanan** · M · dep: —
- **Backend:**
  - `STEPS` = berangkat → tiba → timbang_masuk → sampel_mulai → sampel_selesai → lab → masuk_bay → degassing_mulai → degassing_selesai → timbang_keluar (+ tidak_datang);
  - hapus field jam di `TruckEventIn`; jam = sekarang / jam simulasi;
  - kolom `reserved_bay_id`, `degassing_id`, `weigh_out_time`, `tare_weight_kg`, `received_volume_l` + migrasi;
  - `tiba` mengisi bay pesanan (nomor terkecil yang kosong pada perkiraan lab lolos);
  - `masuk_bay` mengonfirmasi bay pesanan atau bay lain yang kosong;
  - `degassing_id` diisi dari bay;
  - cek bay sibuk = selesai degassing + 10 mnt;
  - `timbang_keluar`: volume = masuk − keluar.
- **Frontend:** `STAGES` + Stepper 10 langkah; dialog Masuk bay dengan 4 kartu bay (pesanan terpilih) dan info jalur; dialog Timbang keluar menampilkan volume dan selisih terhadap rencana.
- **Terima:**
  - tombol di luar urutan ditolak;
  - timbang keluar ≥ masuk → 422;
  - volume = masuk − keluar;
  - bay < 10 mnt sejak selesai degassing ditolak;
  - bay pesanan = nomor terkecil yang kosong;
  - `degassing_id` mengikuti bay;
  - tes API + `Stepper.test.tsx` diperbarui.

**T2. Master data truk** · S · dep: —
- Model `Tanker` (tanker_id, farm_id, plate_no) + migrasi.
- Skrip `scripts/seed_tankers.py` dari `03`.
- `GET/POST/PATCH /api/tankers`.
- Tab Pengaturan › Truk.
- **Terima:** seed menghasilkan 72 tanker; tambah/ubah tersimpan; tidak ada kolom berat.

**T3. Terlambat & lebih awal** · S · dep: T1
- Tombol Tiba merah untuk truk Terlambat.
- Pill "lebih awal X mnt" + kartu Majukan susu (bila ada bay kosong); Majukan = bay pesanan langsung untuk truk ini, dan keputusan dicatat.
- **Terima:** Tiba memakai jam klik dan langkah sesudahnya bergeser; Majukan muncul hanya kalau ada bay kosong.

**T4. ML hari H ke 10 tombol + aturan bay** · S · dep: T1
- Hibrida berhenti setelah Masuk bay / Mulai degassing.
- Perkiraan timbang keluar = selesai degassing + 12 mnt.
- Aturan bay di `ml/simulate.py` → nomor terkecil; jalankan ulang `research/audit.py` dan bandingkan ketepatan bay (sebelumnya 93,4%).
- **Terima:**
  - backtest `research/run_live.py`: setelah Mulai degassing meleset ≈ MAE degassing (3,3 mnt);
  - ketepatan bay naik dari 93,4%.

**T5. Halaman Penerimaan lengkap** · M · dep: T1, T3
- Isi §8: alur proses semua stasiun, tab per tahap, kartu truk 10 langkah, KPI dengan status kecukupan.
- **Terima:**
  - semua 10 langkah dan semua stasiun terlihat untuk 1 truk November yang diklik dari Berangkat sampai Timbang keluar;
  - tab menghitung truk dengan benar;
  - rapi di 390 px.

> **Checkpoint 1:** demo receiving lengkap di `/penerimaan`: 1 truk 10 tombol (bay pesanan → konfirmasi → degasser → volume resmi), 1 truk terlambat, 1 truk lebih awal dengan Majukan.

**T6. Mesin kecukupan susu mingguan** · M · dep: T1
- Perluas `weekly.milk_check`: rincian neraca, volume resmi, mundur dari minggu lalu sebagai bagian kebutuhan, status cukup / tidak_cukup, daftar penyebab.
- **Terima:**
  - minggu 1 tanpa kejadian = kebutuhan 6.150.154 L, lebih 111.329 L;
  - 8 truk lab gagal setelah 115 truk timbang keluar (+2,9%) → tidak_cukup −16.411 L, dengan penyebab benar;
  - truk siap lewat Minggu 06.00 → minggu depan.

**T7. Alert global** · S · dep: T6
- Store `milkAlert` + `Banner` di `AppShell`; tombol truk memicu ambil ulang; satu banner per minggu; notifikasi hijau saat kembali cukup.
- Dialog lab gagal / tidak datang menautkan ke halaman Kecukupan.
- **Terima:** tes store (tidak cukup → banner; cukup → hilang + toast; tidak ganda).

**T8. Halaman Kecukupan susu + hasil mundur** · M · dep: T6
- `features/rencana/KecukupanSusuPage.tsx` (§7); route + tab; Plan mingguan menautkan ke halaman ini.
- **Mundur:**
  - simpan `carried_from_week`, `carried_packs`, `decision_id` per SKU (migrasi);
  - Plan mingguan dan Kecukupan minggu N+1 menampilkan banner, chip oranye, dan kebutuhan terpecah;
  - asal mundur bisa diklik.
- **Terima:**
  - ketiga pilihan menyimpan keputusan dan menampilkan cek sesudahnya;
  - mundur 27.987 pack terlihat di minggu 2 (banner, chip per SKU, kebutuhan 6.145.360 + 16.411 L);
  - target asli tetap terbaca;
  - rapi di 390 px.

> **Checkpoint 2:** demo penuh: 8 truk lab gagal → banner merah → Lihat & atasi → Mundurkan → minggu 1 cukup → buka minggu 2: hasil mundur terlihat.

**T9. Dokumen** · S · dep: Checkpoint 2
- Perbarui `docs/cases/case1-receiving.md` dan `docs/cases/pertanyaan-mentor.md`.
- Komentar progres di issue #27–#30, #50, #69.

## 10. File utama & yang dipakai ulang

**Diubah:**
- Backend:
  - `backend/app/models/{truck,plan}.py` (+ `Tanker`), `alembic/versions/*`;
  - `backend/app/services/{trucks,receiving,weekly}.py`, `backend/app/ml/simulate.py`;
  - `backend/app/schemas/{truck,plan}.py`, `backend/app/api/routers/{trucks,plans}.py`;
  - `backend/scripts/seed_tankers.py` (baru).
- Frontend:
  - `frontend/src/features/penerimaan/{PenerimaanPage.tsx,TruckDialogs.tsx,truckSteps.ts,truckStatus.tsx}`, `components/ui/Stepper.tsx`;
  - `frontend/src/features/rencana/{KecukupanSusuPage.tsx (baru),PlanMingguanPage.tsx,ShortageDialog.tsx}`;
  - `frontend/src/features/pengaturan/TrukPage.tsx` (baru);
  - `frontend/src/app/{AppShell.tsx,router.tsx,nav.ts}`;
  - `frontend/src/types/api.d.ts` (generate ulang).

**Dipakai ulang:**
- `weekly.py`: `milk_check`, `reductions`, `proportional_cut`, `truck_proposal`, `add_trucks`, `decide`;
- `predict_frame`, `simulate`, `Predictor`;
- `ShortageDialog` + `ReductionTable`;
- `Banner`, `useToast`, `lib/api.ts`;
- "Alur truk hari ini" di `PenerimaanPage`.

## 11. Verifikasi

- **Backend:** `cd backend && uv run ruff check && uv run ruff format --check && uv run mypy app && uv run pytest`
- **Frontend:** `cd frontend && npm run typecheck && npm run lint && npm test && npm run build`
- **Manual** (API + `npm run dev`, cek desktop dan 390 px):
  1. Upload jadwal November + target minggu 1 dan 2 → Kecukupan minggu 1: cukup, lebih ±111 rb L.
  2. `/penerimaan`: satu truk 10 tombol. Bay terpesan saat Tiba, dikonfirmasi saat Masuk bay, DG mengikuti bay, volume resmi saat timbang keluar, dan setiap stasiun di alur proses terisi.
  3. Truk lewat ETA → Terlambat → Tiba merah. Truk lain → Tidak datang. Truk lebih awal + bay kosong → Majukan.
  4. Tandai 8 truk Lab tidak lolos → banner merah di semua halaman → Lihat & atasi → neraca dan penyebab benar.
  5. Pilih Mundurkan → minggu 1 cukup, banner hilang, notifikasi hijau → buka minggu 2: banner hasil mundur, chip per SKU, kebutuhan terpecah.

## 12. Visualisasi (Pen, `bootcamp2/Deck_Gambaran_Proyek.pen`)

| Slide | Isi |
|---|---|
| HH 1 | alur besar, kapan alert muncul, data truk telat lewat Minggu 06.00 |
| HH 2 | 10 tombol + cabang (lebih cepat + Majukan, terlambat, lab gagal, tidak datang) |
| HH 3 | 6 kasus penerimaan (K1–K6) |
| HH 4 | alert: dialog Lab tidak lolos → banner merah + notifikasi kembali cukup |
| HH 5 | halaman Kecukupan susu + hasil mundur di minggu berikutnya |
| HH 6 | bay, degasser, lab: jalur A/B, dialog Masuk bay, aturan, bukti, perlu ML? |

## 13. Keputusan & pertanyaan tersisa

- **Lab:** tidak ada di dataset; riwayat menunjukkan lab tidak pernah antre → dimodelkan 1 lab tanpa batas kapasitas. Tidak perlu ditanyakan.
- **Stok awal minggu 2 dst.:** dihitung LactIQ dari neraca volume (keputusan owner).
- **Persetujuan pengurangan target:** PPIC langsung (sementara).
- **Pertanyaan mentor (tersisa):** kapan susu boleh langsung ke thermizer lewat UB-03/04 (DG-02), dan kapan harus disimpan di tangki susu mentah? Data tidak mencatatnya; di riwayat DG-02 hanya dipakai saat UB-01/02 penuh.
