# LactIQ backend

Kerangka saja. Logika dikerjakan tim mengikuti `../docs/rules/backend.md` dan `../docs/architecture.md`.

```bash
uv sync                      # pasang dependensi (buat .venv + uv.lock)
uv run fastapi dev           # http://localhost:8000/api/health · dokumen API: /api/docs
uv run pytest
uv run ruff check && uv run ruff format --check && uv run mypy app
```

## Isi folder

| Folder | Isi | Status |
|---|---|---|
| `app/main.py` | app FastAPI, lifespan, CORS, router | ada (minimal) |
| `app/core/config.py` | Settings dari `.env` + secrets | ada |
| `app/api/routers/` | satu router per domain | baru `health` |
| `app/db/` | engine, SessionDep, Base + naming convention | kosong |
| `app/models/` · `app/schemas/` | ORM · Pydantic | kosong |
| `app/services/` | logika domain (receiving, plant, plan, trace, alerts, settings) | kosong |
| `app/solver/` | CP-SAT murni (tanpa DB/FastAPI) | kosong |
| `app/llm/` | klien Ollama + ringkasan usulan, fallback template | kosong |
| `alembic/` | migrasi (`uv run alembic init alembic` lalu atur naming convention) | kosong |

## Urutan kerja yang disarankan

1. `db/` + `models/` (aset, order, truk, kejadian, jadwal) + Alembic.
2. Penerimaan: Datang → Masuk lab → Hasil lab (endpoint + tes).
3. `solver/`: blok 3 hari + susun ulang dengan perubahan minimal (tes sifat jadwal).
4. Kejadian → usulan + ringkasan template: mesin/pipa berhenti, truk tiba telat (> toleransi), lab tidak lolos (opsi A/B/C), draf kanvas jadwal.
5. `plant-config` (aset, header, grup, pipa) + `settings` (aturan & batas).
6. `jobs.py` simulasi sensor + SSE `/api/stream`.
7. `llm/`: ringkasan usulan dengan fallback template. Tanya-jawab what-if ditunda.
