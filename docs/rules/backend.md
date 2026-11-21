# Aturan backend

Sumber dan alasan lengkap: `docs/research/backend.md` (dicek 21 Nov 2026). Backend dikerjakan tim; dokumen ini pegangannya.

## Stack

Python 3.12 · FastAPI 0.165 (`fastapi[standard]`) · Pydantic 2.14 + pydantic-settings · SQLAlchemy 2.1 (sync) + psycopg 3 · Alembic · PostgreSQL 18 · OR-Tools CP-SAT 9.15 · APScheduler 3.11 · SSE bawaan FastAPI · pytest 9 · uv · ruff · mypy strict.

**Tidak dipakai:** asyncpg, sse-starlette, pytest-asyncio, plugin mypy SQLAlchemy, APScheduler 4 (pre-release), lapisan `repositories/` di awal.

## Struktur

```
backend/app/
├── main.py           FastAPI(lifespan=…), include_router, exception handler, CORS
├── core/config.py    Settings (pydantic-settings) + get_settings() ber-lru_cache
├── db/               base.py (DeclarativeBase + naming_convention), session.py (engine, SessionDep)
├── models/           ORM per domain (asset, order, truck, schedule, event, sensor)
├── schemas/          Pydantic request/response per domain (terpisah dari ORM)
├── api/routers/      satu APIRouter per domain, tipis: terima schema → panggil service → kembalikan schema
├── services/         logika domain + query select(); tidak mengimpor fastapi
├── solver/           CP-SAT murni: dataclass masuk → dataclass keluar; tidak mengimpor DB/FastAPI
├── llm/              klien Ollama, definisi tool, fallback template
├── events.py         broker SSE in-memory
└── jobs.py           job APScheduler (simulasi sensor tiap 1 menit, update ETA)
```

## Aturan inti

1. **Semua route di bawah `/api`** (Caddy mem-proxy `/api/*`). `GET /api/health` wajib ada untuk healthcheck.
2. **Router tipis.** Logika di `services/`, optimasi di `solver/`. Solver harus bisa dites tanpa DB.
3. **DB sync:** endpoint `def`, `SessionDep = Annotated[Session, Depends(get_session, scope="function")]` supaya commit selesai sebelum respons. `expire_on_commit=False`. Kode async (SSE, job) memanggil DB lewat `asyncio.to_thread`.
4. **`lifespan`** untuk start/stop scheduler dan `engine.dispose()`. Jangan pakai `@app.on_event`.
5. **Satu worker uvicorn.** Scheduler dan broker SSE hidup di memori satu proses; >1 worker = job jalan ganda.
6. **Error domain** (`OrderNotFound`, `ScheduleInfeasible`) dipetakan ke JSON `{"detail": …}` lewat `@app.exception_handler`. Jangan mengembalikan `str(exc)` validasi mentah.
7. **Pydantic v2:** schema respons memakai `model_config = ConfigDict(from_attributes=True)`. Request dan respons dipisah.
8. **Alembic:** `naming_convention` di metadata, `alembic revision --autogenerate -m "…"`, review file migrasi sebelum commit. Jangan `create_all()` di produksi.
9. **Import Excel:** validasi semua baris dengan Pydantic. Kalau ada satu baris gagal, tidak ada yang disimpan; kembalikan daftar baris + alasan (format yang sama dengan layar "File tidak sesuai template").
10. **Waktu:** simpan `timestamptz` (UTC) di DB, tampilkan WIB di frontend.

## Solver (OR-Tools CP-SAT)

- Pakai API snake_case (`new_interval_var`, `add_no_overlap`); nama CamelCase sudah deprecated.
- **Selalu** isi `parameters.max_time_in_seconds` (default tak terbatas) dan `num_workers`.
- Model: order → interval di filler; CIP sebagai jeda wajib antar produk berbeda; filler berpasangan berbagi aseptic tank (AT) hanya untuk produk yang sama; FL-07/FL-08 bergantian di AT-04; tenggat sebagai penalti (soft), holding time sebagai batas keras.
- **Susun ulang dengan perubahan minimal:** bekukan order yang sudah/segera jalan, pakai jadwal lama sebagai `add_hint`, dan beri penalti pergeseran waktu.
- Keluaran solver selalu disertai alasan/penjelasan (dipakai layar "Penjelasan perubahan") dan metrik pembanding: fulfillment, % plan masuk target, utilisasi, CIP.
- Tes solver memeriksa **sifat** jadwal (tidak ada overlap, CIP ada, tenggat), bukan jadwal persis.

## Live (SSE)

- Satu endpoint `GET /api/stream` (SSE bawaan FastAPI). Saat klien tersambung atau tersambung ulang, kirim snapshot penuh dulu, lalu perubahan.
- Jenis event: `machine.status`, `pipe.status`, `truck.status`, `sensor.reading`, `schedule.proposal`.

## Tooling & cek

```bash
uv sync
uv run ruff check --fix && uv run ruff format
uv run mypy app
uv run pytest
```

- Commit `uv.lock`. CI: `uv sync --locked && uv run ruff check && uv run ruff format --check && uv run mypy app && uv run pytest`.
- Jangan `pip install` manual atau menulis `requirements.txt`.
