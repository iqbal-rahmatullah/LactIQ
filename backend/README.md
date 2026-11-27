# LactIQ backend

Logika mengikuti `../docs/rules/backend.md` dan `../docs/architecture.md`. Tahap awal yang sudah jalan: **receiving** (import jadwal truk → perkiraan tiap tahap dengan ML → tombol hari H) dan **target SKU mingguan + cek susu cukup**.

```bash
uv sync --all-groups         # dependensi + grup research (tuning model)
cp ../.env.example .env      # isi DATABASE_URL, DATA_DIR (folder dataset mitra), MODEL_DIR
uv run alembic upgrade head  # buat tabel
uv run python -m scripts.import_master   # master final mitra (aset, pipa, SKU, aturan ganti produk) dari DATA_DIR
uv run python -m scripts.import_neraca   # neraca harian per tahap dari log 01/02/03 (±20 detik)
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
| `app/api/routers/` | `health`, `trucks` (import jadwal, trip + perkiraan, tombol hari H), `plans` (target SKU, cek susu, keputusan), `master` (plant-config, settings), `schedules` (susun, setujui, cek & draf manual), `neraca`, `trace` | ada |
| `app/db/` · `alembic/` | engine, `SessionDep`, Base + naming convention · migrasi | ada |
| `app/models/` · `app/schemas/` | `TruckTrip`, `WeeklyTarget`, master (`Asset`, `AssetConnection`, `FinishedSku`, `AppSetting`), `ScheduleVersion`, `NeracaDay` · Pydantic per domain | ada |
| `app/ml/` | tahap & fitur (dipakai riset dan produk), simulasi antrean, predictor, `train.py`, `champions.json` (juara riset) | ada |
| `app/services/` | `receiving` (perkiraan), `truck_import`, `trucks` (tombol), `weekly` (cek susu), `master` (impor & validasi), `production` (soal → solver → versi), `neraca`, `trace` | ada |
| `research/` | riset ML vs median (`audit` → `run_stages` → `run_chain` → `run_live` → `report`), hasil di `../docs/research/ml-vs-median-receiving.md` | ada |
| `scripts/` | template Excel, data sampel November (`make_truck_schedule_nov.py`, `..._padat.py`, `make_weekly_targets_nov.py`), `import_master.py`, `import_neraca.py` | ada |
| `app/solver/` | penjadwal kampanye per jalur: `greedy` → `cpsat` (dua tahap) + `checker` independen; murni tanpa DB/FastAPI | ada |
| `app/llm/` | klien Ollama + ringkasan usulan, fallback template | kosong |

## Urutan kerja berikutnya

1. Susun ulang perubahan minimal saat kejadian (`fixed` + `blocked` sudah ada di solver; #47).
2. Kejadian → usulan + ringkasan template (truk telat, lab gagal, tidak datang).
3. `jobs.py` (latih ulang model malam hari) + SSE `/api/stream`.
4. `llm/`: ringkasan usulan dengan fallback template.
