# Backend LactIQ

Baca dulu: `../docs/rules/backend.md` (wajib), `../docs/rules/platform.md` (LLM & rahasia), `../docs/domain.md`.

- Semua route di bawah `/api`; router tipis, logika di `services/`, optimasi di `solver/` (tanpa DB/FastAPI).
- DB sync + `SessionDep` (`scope="function"`); satu worker uvicorn.
- OR-Tools API snake_case, selalu set `max_time_in_seconds`; susun ulang dengan perubahan minimal (freeze + hint + penalti geser).
- LLM hanya lewat `app/llm/` (Ollama self-host) dan saat ini hanya untuk ringkasan usulan; angka selalu dari solver, fallback template wajib.
- Cek sebelum selesai: `uv run ruff check && uv run ruff format --check && uv run mypy app && uv run pytest`.
