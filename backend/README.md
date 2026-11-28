# LactIQ backend

Logika mengikuti `../docs/rules/backend.md` dan `../docs/architecture.md`. Sudah jalan: **receiving** (import jadwal truk → perkiraan tiap tahap dengan ML → tombol hari H), **target SKU mingguan + cek susu cukup**, dan **jadwal produksi CP-SAT** (generate mingguan, cek dampak susu, usulan susun ulang). Rencana & aturan: `../docs/cases/case2-cpsat-plan.md`.

```bash
uv sync --all-groups         # dependensi + grup research (tuning model)
cp ../.env.example .env      # isi DATABASE_URL, DATA_DIR (folder dataset mitra), MODEL_DIR
uv run alembic upgrade head  # buat tabel
uv run python -m scripts.import_master   # master final mitra (aset, pipa, SKU, aturan ganti produk) dari DATA_DIR
uv run python -m scripts.import_neraca   # neraca harian per tahap dari log 01/02/03 (±20 detik; setelah import_master: setara susu pakai fraksi master)
uv run --group research python -m app.ml.train   # latih model per tahap → models/ (tidak di-commit)
uv run fastapi dev           # http://localhost:8000/api/docs
TEST_DATABASE_URL=postgresql+psycopg://… uv run pytest   # tes DB butuh Postgres
uv run ruff check && uv run ruff format --check && uv run mypy app
```

Tanpa `models/` aplikasi tetap jalan dengan median farm. Tanpa `DATA_DIR`, fitur "riwayat terbaru" kosong (model tetap bisa menebak).

## Isi folder

| Folder | Isi | Status |
|---|---|---|
| `app/main.py` | app FastAPI, CORS, router, error domain → JSON | ada |
| `app/core/` | Settings (`.env` + secrets), error domain | ada |
| `app/api/routers/` | `health`, `trucks` (import jadwal, trip + perkiraan, tombol hari H, atur jam berangkat bay), `plans` (target SKU, cek susu, keputusan), `master` (plant-config, settings), `schedule` (jadwal produksi CP-SAT per minggu, usulan, cek & draf kanvas, downtime, telusur asal susu), `neraca`, `tanks` (isi tangki susu mentah) | ada |
| `app/db/` · `alembic/` | engine, `SessionDep`, Base + naming convention · migrasi | ada |
| `app/models/` · `app/schemas/` | `TruckTrip`, `WeeklyTarget`, master (`Asset`, `AssetConnection`, `FinishedSku`, `AppSetting`), `ScheduleRun/Item/Campaign` + `AssetDowntime` (`schedule.py`), `NeracaDay` · Pydantic per domain | ada |
| `app/ml/` | tahap & fitur (dipakai riset dan produk), simulasi antrean, predictor, `train.py`, `champions.json` (juara riset) | ada |
| `app/services/` | `receiving` (perkiraan), `truck_import`, `trucks` (tombol), `bay_plan` (atur jam berangkat dua arah supaya bay tidak bentrok: maju ke bay kosong ≤ batas di pengaturan, mundur dari jam ramai), `weekly` (cek susu), `master` (impor & validasi), `schedule` (jadwal CP-SAT + usulan), `schedule_view` (tampilan jadwal untuk frontend + telusur), `raw_tanks` (isi tangki susu mentah), `neraca`, `trace` (pembagian liter tiap sumber, paling lama siap dipakai dulu) | ada |
| `research/` | riset ML vs median (`audit` → `run_stages` → `run_chain` → `run_live` → `report`), hasil di `../docs/research/ml-vs-median-receiving.md` | ada |
| `scripts/` | template Excel, data sampel November (`make_truck_schedule_nov.py`, `..._padat.py`, `make_weekly_targets_nov.py`), `import_master.py`, `import_neraca.py`, `make_contoh_upload.py` (file siap upload di `../contoh-upload/`), `backtest_schedule.py` (backtest & evaluasi penjadwal CP-SAT) | ada |
| `app/solver/` | CP-SAT murni (tanpa DB/FastAPI): `master` (angka mesin, sementara hard-code), `split` (pemecahan), `greedy` (jadwal awal), `model`/`engine` (tahap 1–2), `plan` (minggu & susun ulang), `impact`, `metrics`, `tanks`, `bays` (jam masuk bay tanpa antre untuk atur jam berangkat), `validate` (pemeriksa aturan independen untuk test & backtest); downtime: `Block`, `plan.apply_blocks`, `plan.line_alternatives` | ada |
| `app/llm/` | klien Ollama + ringkasan usulan, fallback template | kosong |

## Urutan kerja berikutnya

1. Pilih satu penjadwal produksi (lihat catatan di atas). Kalau `/api/schedule/*`: parameter mesin dinamis dari master (`app/models/master.py`) menggantikan `app/solver/master.py` (hard-code dari CSV master mitra), lalu frontend pindah ke `/api/schedule/*` (peta aliran, kanvas jadwal, dialog usulan di halaman truk).
2. Kejadian → usulan + ringkasan template (truk telat, lab gagal, tidak datang).
3. `jobs.py` (latih ulang model malam hari) + SSE `/api/stream`.
4. `llm/`: ringkasan usulan dengan fallback template (sekarang template saja).

## Jadwal produksi (CP-SAT)

| Endpoint | Kasus | Isi |
|---|---|---|
| `POST /api/schedule/weeks/{week}/generate` | 1 | susun 7 hari (blok 1 + blok 2) dari target + jam susu siap ML; setelah blok 1 dikunci, hanya blok 2 |
| `GET /api/schedule/weeks/{week}` | – | jadwal berlaku: order per filler, kampanye per jalur, potongan + tangki simpan, ringkasan KPI |
| `POST /api/schedule/weeks/{week}/lock` `{blok}` | 1 | kunci blok 1 (Sabtu) / blok 2 (Selasa) |
| `GET /api/schedule/weeks/{week}/milk-impact` | 3 | cek cepat setelah tombol truk: aman / mundur / maju |
| `POST /api/schedule/weeks/{week}/proposals` `{alasan, catatan}` | 2, 3 | usulan susun ulang (freeze, penalti geser); di blok 1 rencana blok 2 ikut disesuaikan |
| `POST /api/schedule/proposals/{id}/approve` · `/reject` | – | usulan jadi jadwal berlaku / ditolak |
| `GET /api/schedule/downtime/reasons?aset=FL-05` | downtime | alasan berhenti per jenis aset + lama berhenti riwayat (median, p75) sebagai acuan perkiraan selesai |
| `POST /api/schedule/weeks/{week}/downtime` `{aset, alasan, mulai?, perkiraan_selesai?}` | downtime | mesin/pipa berhenti → aset diblokir → usulan: potongan yang sedang jalan dijeda, yang belum mulai pindah filler/jalur atau mundur. Aset master di luar jadwal produksi (bay, degasser, tangki mentah, separator, cream/premix/mixing) hanya dicatat, tanpa usulan (`dijadwalkan: false`); aset yang tidak ada di master = 422 |
| `POST /api/schedule/downtime/{id}/selesai` `{selesai?}` · `GET /weeks/{week}/downtime` | downtime | jalan lagi (beda ≥ 15 mnt dari perkiraan → usulan baru) · daftar downtime minggu itu |
| `GET /api/schedule/bundle?minggu=` · `POST /api/schedule/check` · `POST /api/schedule/draft` | tampilan | jadwal berlaku + usulan untuk frontend; cek & draf seret manual (pemeriksa `validate.py`) · `POST …/generate?usulan=true` = hasil jadi usulan |
| `GET /api/schedule/trace/campaign` · `/trace/truck` | telusur | asal susu per ruas kampanye / pemakaian susu satu truk (FIFO) |

`GET /api/tanks/raw?sekarang=` = isi tiap tangki susu mentah. Masuk tercatat: tombol Selesai degassing (`degassing_selesai`) membawa `tank_id` (kolom `truck_trip.tank_id`), dicek dengan pipa master: wajib RMT yang dialiri degasser truk (DG-01 → RMT-01..03), kosong untuk degasser tanpa tangki (DG-02 → langsung thermizer), salah = 422. Keluar perkiraan: tarikan thermizer jadwal berlaku minggu `sekarang`, susu paling lama siap dipakai dulu lintas tangki (susu DG-02 dipakai thermizer lebih dulu). Hitungan murni di `services/raw_tanks.tank_view` + `services/trace.allocate`; sumber susu dipakai bersama telusur (`schedule_view.milk_sources`: jam pompa & tangki asli kalau tercatat, truk lain perkiraan saat jadwal disusun, lab gagal/tidak datang tidak dihitung).

`GET /api/neraca/rencana?minggu=N` = neraca per hari produksi dari jadwal berlaku (susu masuk, ditarik thermizer, tangki simpan, filler, isi tangki mentah vs 210.000 L); 404 kalau belum disusun. Hitungan murni di `services/neraca.plan_days`.

Lama solver per tahap = `SOLVER_MAX_SECONDS` (generate = 2 blok × [cek jadwal awal + tahap 1 + tahap 2]).
Backtest: `PYTHONPATH=. .venv/Scripts/python scripts/backtest_schedule.py ../dataset out.json 30 [skenario,...]`
(minggu 1 Nov + backtest 25–31 Okt vs log asli; tiap jadwal diperiksa `app/solver/validate.py`).
Susun ulang (case 2/3): `scripts/eval_replan.py`; downtime (skenario + putar ulang kerusakan nyata 25–31 Okt): `scripts/eval_downtime.py`.
Hasil & evaluasi: `../docs/cases/case2-cpsat-evaluasi.md`.
