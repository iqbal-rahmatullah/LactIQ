# Aturan platform: LLM, infra, rahasia

Sumber dan alasan lengkap: `docs/research/platform.md` (dicek 21 Nov 2026).

## LLM (Ollama self-host)

- **Tidak ada API LLM eksternal** (Claude, Gemini, OpenAI). Data mitra tidak keluar dari server. Biaya token = 0.
- **Peran LLM sempit:** memahami pertanyaan what-if berbahasa Indonesia → memanggil tool backend → merangkum hasil. **Angka selalu dari engine/solver.**
- **Tahap sekarang:** LLM hanya untuk ringkasan otomatis usulan (frontend: `AiSummary`, teks template). UI tanya-jawab (Tanya LactIQ) dan pengaturan asisten **ditunda** sampai dibutuhkan.
- Tool awal (3–5 saja): `run_whatif`, `get_schedule`, `get_asset_status`. Argumen tool divalidasi Pydantic sebelum dijalankan.
- Parameter: `temperature=0` + `seed` tetap, `num_ctx=8192`, `keep_alive="24h"`, `think=False`, maksimal **4 putaran tool**.
- **Fallback wajib:** kalau Ollama mati, lambat (timeout), atau jawaban tidak valid → tampilkan penjelasan template. Layar tidak boleh kosong karena LLM.
- Model awal: `qwen3:8b` (dukung tools, Bahasa Indonesia). Bandingkan dengan `qwen3:4b` memakai ±20 pertanyaan what-if contoh sebelum memutuskan. Kebutuhan RAM/VRAM diukur di server target dengan `ollama ps`.
- Pull model sekali di awal; kontainer Ollama ada di jaringan internal tanpa internet.

## Docker Compose & Caddy

- `compose.yaml` di root, tanpa field `version`. Image dipin ke versi persis (`ollama/ollama:0.40.17`, `caddy:2.11.9`, `postgres:18-alpine`).
- `depends_on` dengan `condition: service_healthy` (Postgres `pg_isready`, backend `/api/health`).
- **Ollama dan Postgres tanpa `ports:`**, hanya di jaringan `internal`. Port yang dipublikasikan Docker melewati firewall ufw.
- Caddy: `/api/*` → `backend:8000`, sisanya SPA (`try_files {path} /index.html`), `index.html` tidak di-cache. Di LAN tanpa domain pakai `tls internal`. Volume `/data` Caddy harus persisten.
- Profile `dev` hanya untuk alat dev (adminer). GPU lewat `compose.gpu.yaml`.

## Rahasia & konfigurasi

- `.env` (tidak di-commit) untuk konfigurasi; contohnya `.env.example`.
- **Password database lewat Compose secrets** (`secrets/db_password.txt`), bukan `.env`.
- Backend membaca konfigurasi dengan pydantic-settings (`secrets_dir=/run/secrets`).
- **Semua `VITE_*` terlihat di browser.** Jangan menaruh rahasia di variabel frontend.
- Data mitra mentah (CSV/Excel asli) tidak masuk repo. Pakai data dummy atau template.

## Tipe frontend dari OpenAPI

```bash
cd frontend
npx openapi-typescript http://localhost:8000/api/openapi.json -o src/types/api.d.ts
```

Pakai bersama `openapi-fetch`. Jalankan ulang setiap kali schema backend berubah, lalu `npm run typecheck`.
