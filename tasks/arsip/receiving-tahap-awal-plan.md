# Rencana: Tahap Awal Receiving (prediksi ML per tahap, import jadwal & target, cek susu)

## Konteks

Tim membangun LactIQ bertahap. Tahap awal adalah receiving:
1. PPIC meng-upload jadwal truk sebulan.
2. LactIQ memprediksi tiap truk dengan ML: ETA telat (sebelum berangkat), ETA setelah berangkat, timbang, sampel, lab lolos, masuk bay, dan susu siap.
3. Target SKU mingguan dicek terhadap susu yang masuk.

Pemilik ingin **bukti bahwa ML lebih kuat dari metode median sekarang**: banyak algoritma, tuning sungguhan, uji jujur. Pemilik juga meminta data sampel input yang setia pada perilaku dataset tanpa kolom karangan.

**Kondisi sekarang:**
- **Backend baru kerangka.**
  - Endpoint yang ada hanya `GET /api/health` (`backend/app/api/routers/health.py`).
  - Belum ada DB, Alembic, model, maupun service.
  - Pustaka ML belum ada di `backend/pyproject.toml`.
- **Frontend masih dummy.**
  - `ExcelUpload` belum membaca file (`frontend/src/components/ExcelUpload.tsx:18`).
  - ETA dihitung di browser (`features/penerimaan/JadwalTrukPage.tsx:125`).
  - Tipe `Truck` belum punya jam timbang, sampel, lab, bay, dan susu siap (`frontend/src/types/domain.ts:50-67`).
  - Belum ada lapisan API.
- **Skrip dan folder yang belum ada.** `make_truck_schedule_month.py`, `make_import_minggu1.py`, dan folder `dataset/` disebut di `docs/cases/case1-receiving.md:34,96`, tetapi belum ada di repo.
- **Riset sebelumnya** (skripnya masih di scratchpad sementara):
  - ETA: 96 uji, ML = median.
  - Susu siap: LightGBM 14,36 mnt vs aturan antrean 15,67 mnt.
  - Simulasi antrean + median di `docs/research/eksplorasi-model-ai.md` sudah mencapai 14,4 mnt, jadi **wajib dijadikan pembanding**.

**Profil per tahap (riwayat 9.200 truk), ekspektasi awal:**

| Tahap | Median | Pola di data | Peluang ML |
|---|---|---|---|
| Telat berangkat | 43 mnt (−15…+100) | acak merata | seri |
| Lama perjalanan | 109 / 169 / 208 | hanya farm, ±27 | seri |
| Tunggu timbang | 4 (p90 8) | antrean (ρ 0,41) | kecil |
| Jalan ke titik sampel | 3 (p90 8) | antrean (ρ 0,56) | kecil |
| Ambil sampel | 11 (8–14) | acak merata | seri |
| Uji lab | 37 (22–105) | acak | seri |
| Antre bay | 1 (p90 71) | antrean (ρ 0,83) | ya |
| Bay → mulai degassing | 8 | konstan | — |
| Degassing | 34 (22–59) | volume (ρ 0,69) | ya |

**Keputusan dari wawancara:**
1. **Tahap yang seri:** hasil ditampilkan dulu. Median hanya dipakai kalau median menang nyata, diputuskan di Checkpoint A. Default ML.
2. **Sampel jadwal: dua file.**
   - Pola November mitra (32 truk/hari, tiap 45 mnt).
   - Skenario padat berpola riwayat (±50 truk/hari, ada antrean).
3. **Bulan November penuh.**
   - 1–14 Nov memakai data asli; 15–30 Nov dibuat.
   - Target SKU minggu 3–4 dibuat dari pola minggu 1–2.
   - Kolom persis seperti file mitra.
4. **Cakupan:** riset, API import + prediksi, UI Penerimaan, prediksi ulang hari H, dan cek susu cukup.
5. **Kurangi target:** dibagi rata sesuai porsi susu (semua SKU turun dengan % yang sama). "Mundur" memakai pembagian yang sama, lalu ditambahkan ke target minggu depan.
6. **Tambah truk:** LactIQ mengusulkan jumlah dan jam paling sepi; PPIC boleh mengubah. Truk tambahan langsung ikut diprediksi.
7. **Stok awal minggu 2+:** dari catatan tangki LactIQ. Selama belum ada catatan, pakai stok 1 Nov (204.900 L) dengan tanda "asumsi".

## Keputusan arsitektur

- **Prediksi = simulasi rantai per truk.**
  - Urutan: tiba → timbang (1 timbangan) → sampel (2 titik) → lab → bay → degassing.
  - Aturan bay: 4 bay, bay bebas 10 mnt setelah degassing, UB-01/02 → DG-01, UB-03/04 → DG-02.
  - Lama tiap tahap = model per tahap (ML/median sesuai Checkpoint A). Waktu antre = hasil simulasi.
  - **Mode rencana:** semua dihitung dari jadwal.
  - **Mode hari H:** jam asli dari tombol mengunci tahap yang sudah lewat, dan antrean disimulasikan dari kondisi nyata.
  - Koreksi ML langsung untuk susu siap hanya dipasang kalau riset membuktikan lebih baik dari simulasi.
  - Alasan: rencana bay per truk tetap butuh simulasi, dan ML cukup dicolokkan ke lama tiap tahap.
- **Prediksi dihitung saat diminta** dari trip + jam asli + model yang termuat. Tidak ada tabel prediksi.
- **Model dilatih offline** lewat CLI dari file mitra (setting `data_dir`).
  - Disimpan di `backend/models/*.joblib` + `meta.json` (gitignored).
  - Kalau artefak tidak ada, jatuh ke median.
  - **Rentang P10–P90** diambil dari kuantil residual validasi (conformal sederhana), dipakai untuk "ETA ± menit".
- **Format import = format mitra.**
  - Jadwal truk, 6 kolom: `delivery_id, delivery_note_no, farm_id, planned_departure_time, planned_volume_l, eta_delivery_note`.
  - Target SKU, 9 kolom: `proposal_id, week, week_start_sunday, sku_id, product_name, pack_size_ml, market, target_packs, target_volume_l`.
  - Jam di Excel dianggap WIB, disimpan UTC.
  - Import mengganti jadwal pada rentang hari produksi yang ada di file. Trip yang sudah punya jam asli tidak boleh tertimpa; baris seperti itu jadi error.
- **DB:** Postgres + SQLAlchemy 2.1 + Alembic, sesuai `docs/rules/backend.md`.
  - `truck_trip`: 6 kolom mitra + kolom jam asli bernama sama dengan file 03 + `origin`.
  - `weekly_target`: 9 kolom + `adjusted_packs`.
- **Dependensi.**
  - Produksi: `pandas`, `scikit-learn`, ditambah `lightgbm` hanya jika ia juara.
  - Grup `research`: `lightgbm`, `xgboost`, `catboost`, `optuna` (semua berlisensi permisif).
  - mypy diberi override untuk pustaka tanpa stub.
- **Kode riset** ada di `backend/research/` dan memakai modul bersama `backend/app/ml/` (tahap, fitur, simulasi), supaya yang diuji sama dengan yang dipakai produk.
- **Cek susu.**
  - Kebutuhan = Σ `target_volume_l` × fraksi susu (1,0 untuk FC/WC/Skim; 0,9 untuk rasa).
  - Pasokan = Σ volume truk yang prediksi susu siapnya jatuh di [Minggu 06.00, Minggu berikutnya 06.00), ditambah stok awal.

## Tugas

Urutan mengikuti dependensi. Fase 1, Fase 2, dan T12 boleh paralel.

### Fase 0: Fondasi

**T1. Repo, dependensi, path data** · S · dep: —
- **Isi:**
  - `.gitignore` ditambah `catboost_info/`, `backend/models/`, `*.joblib`, `dataset/`.
  - Setting baru `data_dir` dan `model_dir`.
  - `uv add pandas scikit-learn`, lalu `uv add --group research lightgbm xgboost catboost optuna`.
  - Override mypy untuk pustaka tanpa stub.
  - Salin skrip riset lama ke `backend/research/arsip/`.
- **Terima:**
  - `uv sync --all-groups` jalan.
  - Cek backend lulus.
  - `catboost_info/` tidak muncul di `git status`.
- **File:** `.gitignore`, `backend/pyproject.toml`, `backend/uv.lock`, `backend/app/core/config.py`, `.env.example`.

### Fase 1: Riset pembuktian ML vs median

**T2. Modul tahap & fitur bebas bocor** · M · dep: T1
- **Isi:**
  - `app/ml/stages.py`: gabung file 03+04 menjadi jam dan lama tiap tahap.
  - `app/ml/features.py`: fitur per batas waktu, yaitu jadwal, riwayat terbaru (tanpa truk itu sendiri), dan kondisi antrean saat t.
- **Terima:**
  - Tes unit memakai data sintetis kecil, bukan data mitra.
  - `research/audit.py` di data asli: 0 salah dari 900 cek.
  - Tidak ada fitur yang memakai kejadian setelah batas waktu.

**T3. Simulasi antrean** · S · dep: T1
- **Isi:** `app/ml/simulate.py`, fungsi murni yang mensimulasikan timbangan 1, titik sampel 2, dan bay 4 (+10 mnt, pasangan degasser). Bisa mulai dari jadwal (rencana) atau dari kondisi nyata (hari H).
- **Terima:**
  - Tes kasus kecil: 2 truk bersamaan → truk kedua antre; bay bebas 10 mnt setelah degassing; yang lolos lab duluan masuk duluan.
  - Simulasi median di riwayat ≈ angka eksplorasi (susu siap saat tiba ±14,4 mnt).

**T4. Harness benchmark** · M · dep: T2
- **Isi:** `research/bench.py` + `research/metrics.py`.
  - Walk-forward: tuning di Jul+Agu, uji di Sep+Okt, model dilatih ulang tiap bulan.
  - 8 algoritma + median. Optuna TPE: LightGBM 40, XGBoost 30, HistGB 30, CatBoost 20 percobaan; RF, ExtraTrees, dan regresi kuantil linear memakai parameter tetap.
  - Tebakan dibulatkan ke menit.
  - 12 ukuran, bootstrap per hari 3.000×, koreksi Holm untuk semua perbandingan.
- **Terima:** menjalankan ulang target ETA lama harus mereproduksi angka TD 8 (31,23 / 13,38).

**T5. Riset per tahap** · M · dep: T4
- **Isi:** median per farm vs 8 ML untuk 7 target: telat berangkat, lama perjalanan, tunggu timbang, jalan ke sampel, ambil sampel, uji lab, degassing.
- **Terima:** tabel per tahap dengan verdict (nyata lebih baik / seri / median nyata lebih baik), fitur penting, dan kolom canary.

**T6. Riset ujung-ke-ujung, mode rencana** · M · dep: T3, T5
- **Isi:**
  - Bandingkan rantai median + simulasi (cara tim di case1) dengan rantai ML + simulasi.
  - Uji terhadap jam asli tiap tahap di Sep+Okt dan minggu 25–31 Okt.
- **Terima:**
  - Rantai median mereproduksi angka case1 ±1 mnt (tiba 30, susu siap 43).
  - Cakupan rentang P10–P90 ≈ 80% ± 3.

**T7. Riset mode hari H** · M · dep: T3, T5
- **Isi:**
  - Titik kejadian: setelah Berangkat, Tiba, dan Lab lolos.
  - Pembanding: median + simulasi kondisi nyata, aturan lookup, LightGBM langsung, dan hibrida (simulasi + koreksi ML).
- **Terima:** verdict per kejadian, dan keputusan jelas apakah koreksi ML layak dipasang di produk.

**T8. Laporan & usulan juara** · S · dep: T5–T7
- **Isi:**
  - `docs/research/ml-vs-median-receiving.md`.
  - Usulan `app/ml/champions.json` (ML/median per tahap).
  - Visual ringkas di deck pen.dev kalau diminta.
- **Terima:** tiap klaim punya rentang 95% + p Holm, dan tahap yang seri ditulis jujur.

> **Checkpoint A:** pemilik me-review hasil dan memutuskan ML/median per tahap (median hanya kalau menang nyata), lalu menyetujui `champions.json`.

### Fase 2: Data sampel (paralel dengan Fase 1)

**T9. Jadwal November pola mitra** · S · dep: T1
- **Isi:** `backend/scripts/make_truck_schedule_nov.py` → `dataset/import/jadwal_truk_november.xlsx`.
  - 1–14 Nov = baris asli tanpa diubah.
  - 15–30 Nov melanjutkan pola yang dibaca dari data (bukan di-hardcode):
    - 32 truk/hari, ETA tiap 45 mnt (±0,25), giliran FARM-01→02→03.
    - Volume per slot mengikuti pola harian.
    - Jam berangkat = ETA − 90/150/190 mnt.
    - ID dan nomor SJ lanjut dari `FUT-RDLV-00449`; tanggal SJ = tanggal(ETA − 6 jam).
    - Presisi milidetik sama dengan file asli.
  - Hanya 6 kolom.
- **Terima:**
  - Total 960 truk.
  - Skrip cek otomatis: semua aturan di atas 100% lolos, dan statistik 15–30 Nov = 1–14 Nov.

**T10. Skenario padat pola riwayat** · S · dep: T1
- **Isi:** `make_truck_schedule_padat.py` → `jadwal_truk_november_padat.xlsx`.
  - Bootstrap hari-hari utuh Mei–Okt (pola dalam sehari tetap terjaga), lalu dipetakan ke 1–30 Nov.
  - ETA = jam berangkat + 90/150/190 mnt; ID dan SJ berformat mitra; 6 kolom.
- **Terima:**
  - Truk/hari, campuran farm, sebaran jam, dan volume dekat dengan riwayat (perbandingan kuantil dilaporkan).
  - Simulasi menunjukkan antrean bay muncul.

**T11. Target SKU per minggu** · S · dep: T1
- **Isi:** `make_weekly_targets_nov.py` → `dataset/import/target_sku_minggu{1..4}.xlsx`.
  - Minggu 1–2 = baris asli.
  - Minggu 3–4:
    - `target_packs` = minggu 2 × faktor acak dari sebaran rasio minggu2/minggu1 (0,985–1,015).
    - `target_volume_l` = pack × ml / 1000.
    - `proposal_id` lanjut dari `WPP-0089`; `week_start_sunday` 15 dan 22 Nov.
  - 9 kolom.
- **Terima:** cek otomatis: 44 SKU unik per minggu, rumus volume benar, total dalam ±1,5% dari minggu 1–2.

> **Checkpoint B:** pemilik mengecek ringkasan dan isi file sampel.

### Fase 3: Fondasi DB

**T12. Lapisan DB + migrasi** · M · dep: T1
- **Isi:**
  - `app/db/base.py` (naming_convention) dan `session.py` (`SessionDep`).
  - Init Alembic, model `TruckTrip` + `WeeklyTarget`, migrasi pertama.
  - Fixture pytest ke DB uji: `TEST_DATABASE_URL`, rollback per tes.
- **Terima:** `alembic upgrade head` dan `downgrade base` lulus, dan tes jalan di Postgres compose.

### Fase 4: Irisan A, import jadwal → prediksi → UI

**T13. Latih & muat model** · M · dep: Checkpoint A, T2
- **Isi:**
  - `app/ml/train.py` (`uv run python -m app.ml.train`) melatih model juara per tahap pada seluruh riwayat, lalu menulis `models/` + meta (versi, rentang data, metrik).
  - `app/ml/predictor.py` memuat model; kalau tidak ada, jatuh ke median.
- **Terima:** tes latih → muat → prediksi pada data sintetis lulus, dan tanpa artefak hasilnya median.

**T14. Service prediksi** · M · dep: T3, T13
- **Isi:** `services/receiving.py::predict(trips, actuals, now)` mengembalikan per truk: jam tiap tahap (P50), rentang tiba & susu siap, dan bay.
- **Terima:** tes kasus kecil deterministik lulus, dan skrip riset memanggil fungsi yang sama dengan angka yang sama seperti T6.

**T15. Import jadwal + API trip** · M · dep: T12, T14
- **Isi:**
  - `POST /api/truck-schedule/import`: validasi Pydantic per baris, semua-atau-tidak, error berbentuk {baris, kolom, alasan}.
  - `GET /api/truck-trips?from&to`: trip + prediksi.
- **Terima:**
  - Upload November → 960 trip.
  - 1 baris rusak → 0 tersimpan + alasan.
  - Import ulang idempoten, dan file padat mengganti rentang yang sama.

**T16. UI jadwal truk** · M · dep: T15
- **Isi:**
  - Pasang `openapi-fetch` + `openapi-typescript` (sesuai `docs/rules/frontend.md`) dan buat `src/lib/api.ts`.
  - `ExcelUpload` diberi `<input type="file">`.
  - `JadwalTrukPage` memakai API: layar error per baris, kalender trip dengan ETA LactIQ ± rentang dan susu siap.
  - Hitungan ETA di browser dihapus; helper jam yang sudah ada dipakai ulang.
- **Terima:** typecheck/lint/test/build lulus, dan ada tes komponen untuk layar error.

> **Checkpoint C:** demo upload November → prediksi tampil per truk.

### Fase 5: Irisan B, hari H

**T17. Event + prediksi ulang** · M · dep: T15
- **Isi:** `POST /api/truck-trips/{id}/events`.
  - Urutan: Berangkat → Tiba → Timbang → Sampel → Lab lolos/gagal → Masuk bay → Selesai pompa, ditambah Tidak datang.
  - Urutan divalidasi, jam asli disimpan, dan sisa tahap diprediksi ulang.
- **Terima:**
  - Tombol di luar urutan ditolak.
  - Setelah Berangkat, ETA = jam berangkat + prediksi lama perjalanan.
  - Truk antre lain ikut bergeser.

**T18. Langkah truk 8 tahap** · S · dep: T17
- **Isi:**
  - `truckSteps.ts` + `Stepper` membedakan jam perkiraan dari jam asli.
  - Tipe dari API menggantikan `Truck` dummy di penerimaan.
- **Terima:** `Stepper.test.tsx` diperbarui dan lulus.

**T19. Halaman Penerimaan pakai API** · M · dep: T18
- **Isi:**
  - `PenerimaanPage` + `TruckDialogs` memakai daftar truk hari demo dari API dan memanggil event.
  - Bug berat truk tidak tersimpan (`stores/receiving.ts:23`) hilang karena data dipindah ke API.
- **Terima:** typecheck/lint/test/build lulus.

> **Checkpoint D:** demo tombol hari H → truk berikutnya ikut bergeser.

### Fase 6: Irisan C, target SKU + cek susu

**T20. Import target + cek susu** · M · dep: T12, T14
- **Isi:**
  - `POST /api/weekly-targets/import`: 9 kolom, 1 minggu per file, semua-atau-tidak.
  - `GET /api/weekly-targets/{week}/milk-check` mengembalikan kebutuhan, pasokan dari prediksi susu siap, dan stok awal.
  - Stok awal: minggu 1 = Opening Inventory; minggu berikutnya = catatan LactIQ, sementara pakai 1 Nov dengan tanda "asumsi".
- **Terima:** minggu 1 → kebutuhan tepat 6.150.154 L dan stok 204.900 L.

**T21. Keputusan saat susu kurang** · M · dep: T20
- **Isi:** endpoint keputusan dengan 4 pilihan:
  - **Mundur:** potong rata, lalu tambahkan ke target minggu depan.
  - **Kurangi:** potong rata.
  - **Tambah truk:** jumlah = ⌈kurang ÷ median volume⌉, jam paling sepi, bisa diubah PPIC. Disimpan sebagai trip `origin=tambahan` dengan ID/SJ format mitra lanjutan.
  - **Aman lanjut:** hanya dicatat.
- **Terima:**
  - Tes fungsi murni: total potongan = kekurangan, semua SKU % sama.
  - Setelah tambah truk, cek ulang hasilnya cukup.

**T22. UI Plan mingguan** · M · dep: T21
- **Isi:**
  - `PlanMingguanPage` memakai format mitra.
  - Template di `backend/scripts/make_excel_templates.py` disesuaikan (kolom prioritas/batas selesai dibuang).
  - Alur: upload → ringkasan cek susu → dialog 4 pilihan (pakai ulang pola `ProposalDialog`).
- **Terima:** typecheck/lint/test/build lulus.

> **Checkpoint E:** demo penuh: jadwal → target → kurang → pilih → prediksi & cek terbarui.

### Fase 7

**T23. Dokumen** · S · dep: Checkpoint E
- **Isi:** perbarui:
  - `docs/cases/case1-receiving.md`: format import, ETA ML, aturan potong rata, stok asumsi.
  - `docs/arah-pengembangan-final.md`: kebijakan baru, ML default dan median hanya kalau menang nyata.
  - `backend/README.md`.
  - `docs/cases/pertanyaan-mentor.md`: pasangan bay–degasser dan stok awal mingguan.

## Risiko

| Risiko | Dampak | Mitigasi |
|---|---|---|
| ML seri di tahap acak (ETA, lab, sampel) | Tinggi | Ikuti aturan wawancara; klaim hanya yang nyata; laporan jujur |
| Simulasi + median sama kuat dengan ML untuk susu siap (14,4 vs 14,36) | Sedang | Diadu langsung di T7; koreksi ML dipasang hanya kalau menang |
| November mitra jauh lebih sepi dari riwayat (32 vs 50 truk/hari) | Sedang | Skenario padat untuk demo; model tetap dilatih dari riwayat |
| Zona waktu Excel (tanpa zona) | Sedang | Anggap WIB, simpan UTC, ada tes konversi |
| Data mitra / model ikut ke git | Tinggi | Gitignore di T1; tes memakai data sintetis |
| Cakupan besar | Sedang | 5 checkpoint, tiap irisan bisa didemo |

## Verifikasi

- **Backend:** `cd backend && uv sync --all-groups && uv run ruff check && uv run ruff format --check && uv run mypy app && uv run pytest`
- **Riset:** `uv run python research/bench.py` → laporan JSON + markdown; `research/audit.py` = 0 salah.
- **Data sampel:** jalankan `uv run python scripts/make_*.py` → skrip cek bawaan lulus.
- **Frontend:** `cd frontend && npm run typecheck && npm run lint && npm test && npm run build`
- **Manual (Checkpoint C–E):** `docker compose up -d`, lalu buka http://localhost:5173.
  1. Upload jadwal November → prediksi muncul.
  2. Tekan tombol hari H → prediksi bergeser.
  3. Upload target minggu 1 → cukup.
  4. Upload target minggu 3 dengan stok asumsi → cek hasilnya.
  5. Coba alur kekurangan.

## Setelah rencana disetujui

1. Simpan rencana ini ke `tasks/plan.md` dan daftar centangnya ke `tasks/todo.md`.
2. Mulai T1.
3. Tidak ada commit tanpa diminta (CLAUDE.md).
