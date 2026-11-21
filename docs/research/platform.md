# Riset Platform LactIQ

Dicek 21 Nov 2026 langsung dari sumber primer (rilis GitHub, PyPI/npm, Docker Hub, dokumentasi resmi).
Stack: React+Vite (TS) · FastAPI · PostgreSQL · Ollama (self-host) · Docker Compose + Caddy, satu server.
Ditandai **belum terverifikasi** = tidak ada pernyataan resmi atau belum diuji.

## 0. Versi yang dicek

| Komponen | Versi (tanggal rilis) | Sumber |
|---|---|---|
| Ollama server / image | `0.40.17` (10 Nov 2026) | https://github.com/ollama/ollama/releases · https://hub.docker.com/r/ollama/ollama |
| `ollama` (Python) | `0.6.3` | https://pypi.org/project/ollama/ |
| Docker Compose | `v5.8.0` (17 Nov 2026) | https://github.com/docker/compose/releases |
| PostgreSQL | 18.7 (dipakai) · 19.0 rilis 19 Nov 2026 | https://www.postgresql.org/support/versioning/ |
| Caddy | `2.11.9` (5 Nov 2026) | https://github.com/caddyserver/caddy/releases · https://hub.docker.com/_/caddy |
| openapi-typescript / openapi-fetch | `7.13.0` / `0.17.0` | https://www.npmjs.com/package/openapi-typescript · https://www.npmjs.com/package/openapi-fetch |
| pydantic-settings | `2.16.3` | https://pypi.org/project/pydantic-settings/ |
| FastAPI / Vite (referensi) | `0.165.0` / `8.3.8` | https://github.com/fastapi/fastapi/releases · https://github.com/vitejs/vite/releases |

**Keputusan:** pin semua image ke versi persis (`ollama/ollama:0.40.17`, `caddy:2.11.9`, `postgres:18-alpine`). Jangan pakai PG 19.0: baru rilis 2 hari, rilis x.0.

## 1. Ollama

**API chat** (`POST /api/chat`): field `messages`, `tools`, `format`, `options`, `stream`, `think`, `keep_alive` — https://github.com/ollama/ollama/blob/main/docs/api.md
- Lakukan: `options.temperature = 0` (+ `seed` tetap) agar deterministik. Docs menyarankan temperature 0 untuk structured output — https://docs.ollama.com/capabilities/structured-outputs
- Lakukan: set `num_ctx` eksplisit (mis. 8192). Default 4096 token, atau tergantung VRAM: <24 GiB → 4k (https://docs.ollama.com/context-length, https://docs.ollama.com/faq). Skema tool, system prompt, dan riwayat cepat mengisi 4k. Konteks lebih besar = memori lebih besar.
- Lakukan: `keep_alive` (default `5m`) → `"24h"` atau `-1` saat demo agar model tidak di-unload. Bisa juga global via env `OLLAMA_KEEP_ALIVE`; nilai di request menimpa env — https://docs.ollama.com/faq
- Lakukan: `think=False` untuk model "thinking" (Qwen3/3.5) agar latensi rendah. Parameter `think` boolean/level ada di API. Dampaknya ke akurasi tool: **belum terverifikasi**, uji sendiri.
- Structured outputs: `format` menerima JSON schema; di Python pakai `Model.model_json_schema()` lalu `model_validate_json` — https://docs.ollama.com/capabilities/structured-outputs. Pakai ini untuk langkah "pahami pertanyaan → parameter what-if" bila tool calling model kurang stabil.

**Tool calling** — https://docs.ollama.com/capabilities/tool-calling (sumber: https://github.com/ollama/ollama/blob/main/docs/capabilities/tool-calling.mdx)
- Pola resmi: kirim `tools` → baca `message.tool_calls` → jalankan fungsi → tambahkan `{"role":"tool","tool_name":..., "content":...}` → panggil lagi sampai tidak ada `tool_calls` ("agent loop").
- SDK Python mem-parse fungsi bertipe + docstring Google-style menjadi skema; fungsi bisa dioper langsung di `tools=[...]`. Kwarg ekstra `Client(...)` diteruskan ke `httpx.Client` (mis. `timeout`). Error HTTP → `ollama.ResponseError` — https://github.com/ollama/ollama-python
- Contoh (LactIQ, batasi putaran, fallback template):

```python
from ollama import Client
client = Client(host=settings.ollama_url, timeout=60)          # http://ollama:11434
TOOLS = {f.__name__: f for f in (run_whatif, get_schedule, get_asset_status)}

def answer(question: str) -> str:
    msgs = [{"role": "system", "content": SYSTEM_PROMPT_ID}, {"role": "user", "content": question}]
    try:
        for _ in range(4):  # batas putaran; naikkan bila rantai tool lebih panjang
            r = client.chat(model=settings.llm_model, messages=msgs, tools=list(TOOLS.values()),
                            think=False, keep_alive="24h",
                            options={"temperature": 0, "seed": 42, "num_ctx": 8192})
            msgs.append(r.message)
            if not r.message.tool_calls:
                return r.message.content
            for tc in r.message.tool_calls:
                out = TOOLS[tc.function.name](**tc.function.arguments)  # KeyError/TypeError -> fallback
                msgs.append({"role": "tool", "tool_name": tc.function.name, "content": json.dumps(out)})
    except Exception:
        log.exception("LLM gagal")
    return template_fallback(question)  # angka tetap dari engine
```
- Lakukan: validasi argumen tool dengan Pydantic di dalam fungsi (input LLM = input tak tepercaya). Tampilkan angka dari respons engine di UI, bukan dari teks LLM.

**Kandidat model 3–8B** (tag kapabilitas & ukuran dari halaman https://ollama.com/library/<nama>, dicek 21 Nov 2026)

| Tag | Unduhan | Konteks | Kapabilitas | Bahasa Indonesia |
|---|---|---|---|---|
| `qwen3:8b` | 5.2 GB | 40K | tools, thinking | Disebut eksplisit di https://qwenlm.github.io/blog/qwen3/ |
| `qwen3:4b` | 2.5 GB | 256K | tools, thinking | idem |
| `qwen3.5:4b` | 3.3–4.0 GB | 256K | tools, thinking, vision | "201 languages and dialects"; Indonesia tidak dicek eksplisit |
| `llama3.1:8b` | 4.9 GB | 128K | tools | Tidak disebut di halaman |
| `aya-expanse:8b` | 5.1 GB | 8K | tools | Disebut eksplisit; konteks 8K sempit |
| `gemma4:e4b` | 6.6–9.5 GB | 128K | tools, thinking, vision, audio | Tidak disebut di halaman |
| `ministral-3:8b` | 6.0 GB | 256K | tools, vision | Tidak disebut (daftar contoh tanpa Indonesia) |

- Rekomendasi: mulai `qwen3:8b`, bandingkan dengan `qwen3:4b`/`qwen3.5:4b` memakai ±20 pertanyaan what-if berbahasa Indonesia (cek ketepatan pemilihan tool + argumen). Pilih yang lulus di hardware pabrik.
- Hindari: `sailor2:8b` (kuat untuk bahasa Indonesia, tetapi **tanpa** tag `tools`).
- RAM/VRAM per model: **tidak dinyatakan resmi** (README/FAQ/halaman library) → **belum terverifikasi**. Ukuran unduhan ≈ batas bawah memori; tambah KV cache sesuai `num_ctx`. Ukur dengan `ollama ps` (kolom SIZE/PROCESSOR) — https://docs.ollama.com/context-length. GPU NVIDIA: compute capability 5.0+, driver 550+ — https://github.com/ollama/ollama/blob/main/docs/gpu.mdx

**Docker** — https://docs.ollama.com/docker
- Image resmi `ollama/ollama` (tag `rocm` untuk AMD). Volume model: `/root/.ollama`. GPU NVIDIA butuh NVIDIA Container Toolkit; di Compose pakai `deploy.resources.reservations.devices` dengan `capabilities: [gpu]` (wajib) — https://docs.docker.com/compose/how-tos/gpu-support/
- Image tidak berisi `curl` (Dockerfile hanya memasang `ca-certificates libvulkan1 libopenblas0`) — https://github.com/ollama/ollama/blob/main/Dockerfile. Healthcheck pakai `ollama list` (pola umum, **belum terverifikasi** resmi).

**Keamanan**
- Dockerfile resmi men-set `OLLAMA_HOST=0.0.0.0:11434` di dalam container, dan API lokal **tidak butuh autentikasi** (https://docs.ollama.com/api/authentication) → siapa pun yang menjangkau port bisa memakai, menarik, atau menghapus model.
- Lakukan: **jangan** tulis `ports:` untuk ollama; akses hanya lewat jaringan internal Compose (`http://ollama:11434`). Kalau perlu dari host saat dev: `127.0.0.1:11434:11434`.
- Hindari: mengandalkan ufw. Port yang dipublikasikan Docker melewati aturan ufw — https://docs.docker.com/engine/network/packet-filtering-firewalls/
- Lakukan: `OLLAMA_NO_CLOUD=1` untuk mematikan fitur cloud (cloud models, web search) — https://docs.ollama.com/faq. Docs menyatakan run lokal tidak mengirim prompt ke ollama.com.
- Jaringan `internal: true` memblokir internet → `pull` model sekali di awal (lihat §8).

## 2. Docker Compose
- Lakukan: nama file `compose.yaml` (lebih disukai daripada `docker-compose.yml`) — https://docs.docker.com/compose/intro/compose-application-model/
- Hindari: field `version:`; sudah obsolete dan hanya memicu warning — https://docs.docker.com/reference/compose-file/version-and-name/
- Lakukan: `healthcheck` + `depends_on: {db: {condition: service_healthy, restart: true}}`. Tanpa itu Compose hanya menunggu container "running", bukan "ready" — https://docs.docker.com/compose/how-tos/startup-order/ · field `start_period`/`start_interval`: https://docs.docker.com/reference/compose-file/workload-spec/#healthcheck
- Lakukan: backend → ollama cukup `service_started`; jangan blok backend pada LLM, karena engine + fallback template harus tetap jalan.
- Lakukan: named volumes untuk `pgdata`, `ollama_models`, `caddy_data`; bertahan lintas recreate.
- `env_file` default `required: true`; pakai `required: false` untuk file opsional — https://docs.docker.com/reference/compose-file/container-spec/#env_file
- `secrets`: dipasang sebagai file `/run/secrets/<nama>`; image Postgres mendukung konvensi `*_FILE` — https://docs.docker.com/compose/how-tos/use-secrets/
- `profiles`: service inti **tanpa** profile; alat khusus dev (mis. adminer) di `profiles: [dev]`; jalankan `docker compose --profile dev up` atau `COMPOSE_PROFILES=dev` — https://docs.docker.com/compose/how-tos/profiles/
- Profile tidak bisa mengubah konfigurasi service yang sama. Untuk beda dev/prod (port debug, GPU) pakai file merge: `compose.override.yaml` otomatis dibaca; prod jalankan `docker compose -f compose.yaml up -d` — https://docs.docker.com/compose/how-tos/multiple-compose-files/merge/
- Jaringan: `internal: true` membuat jaringan terisolasi dari luar — https://docs.docker.com/reference/compose-file/networks/. `ports` tanpa IP bind ke `0.0.0.0` — https://docs.docker.com/reference/compose-file/workload-spec/#ports

## 3. PostgreSQL (image resmi) — https://hub.docker.com/_/postgres
- PG 18+: `PGDATA=/var/lib/postgresql/18/docker`, `VOLUME` = `/var/lib/postgresql` → mount volume di **`/var/lib/postgresql`** (bukan `/data` seperti ≤17).
- `POSTGRES_PASSWORD_FILE=/run/secrets/db_password` (Docker secrets). Skrip `/docker-entrypoint-initdb.d` hanya jalan saat volume kosong.
- Healthcheck resmi Docker docs: `pg_isready -U $${POSTGRES_USER} -d $${POSTGRES_DB}` (`$$` agar tidak di-interpolasi Compose) — https://docs.docker.com/compose/how-tos/startup-order/
- Backup sederhana — https://www.postgresql.org/docs/current/backup-dump.html:
  `docker compose exec -T db pg_dump -U lactiq -Fc lactiq > backup/lactiq_$(date +%F).dump`
  restore: `docker compose exec -T db pg_restore -U lactiq -d lactiq --clean < file.dump`. Uji restore minimal sekali sebelum demo.
- Hindari: publikasi port 5432 di prod.

## 4. Caddy — https://caddyserver.com/docs/caddyfile/patterns#single-page-apps-spas
- SPA + API: `handle /api/*` → `reverse_proxy backend:8000`; `handle` lain → `root /srv` + `try_files {path} /index.html` + `file_server`. Pakai `handle` (bukan `handle_path`) agar prefix `/api` tetap sampai ke FastAPI.
- `index.html` jangan di-cache: bungkus `try_files` dengan `route` + `header /index.html Cache-Control "public, max-age=0, must-revalidate"` (pola resmi).
- HTTPS otomatis hanya untuk domain publik (bukan IP/`localhost`/`.local`/`.internal`) dengan port 80/443 terjangkau — https://caddyserver.com/docs/automatic-https. LAN pabrik tanpa domain: `tls internal` (CA lokal Caddy) dan pasang root CA-nya di klien secara manual — https://caddyserver.com/docs/caddyfile/directives/tls
- Header dasar (contoh resmi, docs memberi peringatan "pahami implikasinya"): HSTS, `X-Content-Type-Options nosniff`, `X-Frame-Options DENY` — https://caddyserver.com/docs/caddyfile/directives/header. HSTS hanya bila HTTPS sudah stabil.
- Volume `/data` (sertifikat) wajib persisten, juga `/config`; reload tanpa downtime: `docker compose exec -w /etc/caddy caddy caddy reload` — https://hub.docker.com/_/caddy

## 5. Tipe TS dari OpenAPI FastAPI
- FastAPI menghasilkan **OpenAPI 3.1** di `/openapi.json` — https://fastapi.tiangolo.com/advanced/generate-clients/. openapi-typescript mendukung 3.0 & 3.1 — https://openapi-ts.dev/introduction
- Pasang: `npm i -D openapi-typescript typescript` · `npm i openapi-fetch` (Node 20+ disarankan). tsconfig: `"module": "ESNext"`, `"moduleResolution": "Bundler"`, disarankan `"noUncheckedIndexedAccess": true`.
- Generate: `npx openapi-typescript http://localhost:8000/openapi.json -o src/api/schema.d.ts` (jadikan script `gen:api`). Tanpa server jalan: `python -c "import json; from app.main import app; print(json.dumps(app.openapi()))" > openapi.json`.
- openapi-fetch (~6 kb, berbasis path, tidak bergantung operationId) — https://openapi-ts.dev/openapi-fetch/:
  `const api = createClient<paths>({ baseUrl: "/" }); const { data, error } = await api.GET("/api/schedule");`
- Lakukan: same-origin `/api` (Caddy di prod, `server.proxy` Vite di dev: `{"/api": "http://localhost:8000"}`) → tanpa CORS dan tanpa `VITE_API_URL` — https://vite.dev/config/server-options#server-proxy
- Catatan: FastAPI docs sendiri merekomendasikan Hey API (`@hey-api/openapi-ts`). openapi-typescript dipilih karena lebih tipis (hanya tipe + fetch).

## 6. Secrets & konfigurasi
- Lakukan: commit `.env.example` (kunci tanpa nilai rahasia); **jangan** commit `.env`. Template resmi GitHub Node & Python sudah mengabaikan `.env` — https://github.com/github/gitignore
- Lakukan: password DB lewat Compose `secrets`, bukan env. Env bisa terbaca semua proses dan tercetak di log — https://docs.docker.com/compose/how-tos/use-secrets/
- Backend: pydantic-settings — https://docs.pydantic.dev/latest/concepts/pydantic_settings/
  ```python
  class Settings(BaseSettings):
      model_config = SettingsConfigDict(env_file=".env", secrets_dir="/run/secrets", extra="ignore")
      db_password: SecretStr          # dibaca dari /run/secrets/db_password
      ollama_url: str = "http://ollama:11434"
      llm_model: str = "qwen3:8b"
  ```
  Prioritas: argumen init > env > `.env` > secrets_dir > default. Jangan isi `DB_PASSWORD` di `.env` karena akan menimpa secret. `secrets_dir` yang tidak ada hanya memicu warning (aman untuk dev).
- Frontend: semua `VITE_*` **dibundel ke browser** → jangan simpan rahasia di sana; tambahkan `*.local` ke `.gitignore` — https://vite.dev/guide/env-and-mode
- Hindari: `.env` ikut ke image; tambahkan ke `.dockerignore` — https://docs.docker.com/build/concepts/context/. Hindari `--build-arg` untuk secret.

## 7. Git hygiene
```gitignore
node_modules/
dist/
.env
.env.*
!.env.example
*.local
__pycache__/
.venv/
secrets/
backup/
*.dump
```
- Opsional: Conventional Commits 1.0.0 (`feat:`, `fix:`, `docs:`, `chore:`) — https://www.conventionalcommits.org/en/v1.0.0/

## 8. Contoh `compose.yaml` (prod)
```yaml
name: lactiq
services:
  caddy:
    image: caddy:2.11.9
    ports: ["80:80", "443:443", "443:443/udp"]
    volumes: [./Caddyfile:/etc/caddy/Caddyfile:ro, ./frontend/dist:/srv:ro, caddy_data:/data, caddy_config:/config]
    depends_on: { backend: { condition: service_healthy } }
    networks: [edge]
    restart: unless-stopped
  backend:
    build: ./backend
    env_file: [{ path: .env, required: false }]
    secrets: [db_password]
    healthcheck:
      test: ["CMD", "python", "-c", "import urllib.request; urllib.request.urlopen('http://localhost:8000/api/health')"]
      interval: 10s
      timeout: 5s
      retries: 5
    depends_on:
      db: { condition: service_healthy, restart: true }
      ollama: { condition: service_started }   # LLM opsional; ada fallback
    networks: [edge, internal]
    restart: unless-stopped
  db:
    image: postgres:18-alpine
    environment: { POSTGRES_USER: lactiq, POSTGRES_DB: lactiq, POSTGRES_PASSWORD_FILE: /run/secrets/db_password }
    secrets: [db_password]
    volumes: [pgdata:/var/lib/postgresql]
    healthcheck:
      test: ["CMD-SHELL", "pg_isready -U $${POSTGRES_USER} -d $${POSTGRES_DB}"]
      interval: 10s
      timeout: 5s
      retries: 5
      start_period: 30s
    networks: [internal]
    restart: unless-stopped
  ollama:
    image: ollama/ollama:0.40.17
    environment: { OLLAMA_KEEP_ALIVE: 24h, OLLAMA_CONTEXT_LENGTH: "8192", OLLAMA_NO_CLOUD: "1" }
    volumes: [ollama_models:/root/.ollama]
    healthcheck: { test: ["CMD", "ollama", "list"], interval: 15s, timeout: 10s, retries: 5 }
    networks: [internal]          # sengaja TANPA ports:
    restart: unless-stopped
  adminer:
    image: adminer
    profiles: [dev]
    ports: ["127.0.0.1:8080:8080"]
    networks: [edge, internal]
networks:
  edge: {}
  internal: { internal: true }
volumes: { pgdata: {}, ollama_models: {}, caddy_data: {}, caddy_config: {} }
secrets:
  db_password: { file: ./secrets/db_password.txt }
```
GPU: tambah `compose.gpu.yaml` berisi `services.ollama.deploy.resources.reservations.devices: [{driver: nvidia, count: all, capabilities: [gpu]}]`, lalu `docker compose -f compose.yaml -f compose.gpu.yaml up -d`.
Pull model sekali (ollama di jaringan internal tidak punya internet; pola ini **belum diuji**):
`docker run --rm -v lactiq_ollama_models:/root/.ollama --entrypoint sh ollama/ollama:0.40.17 -c "ollama serve & sleep 5; ollama pull qwen3:8b"`

## 9. Contoh `Caddyfile`
```caddy
lactiq.example.com {            # LAN tanpa domain: ganti dengan IP/hostname + `tls internal`
	encode
	header {
		X-Content-Type-Options nosniff
		X-Frame-Options DENY
		Referrer-Policy strict-origin-when-cross-origin
		# Strict-Transport-Security max-age=31536000   # aktifkan setelah HTTPS stabil
	}
	handle /api/* {
		reverse_proxy backend:8000
	}
	handle {
		root * /srv
		route {
			try_files {path} /index.html
			header /index.html Cache-Control "public, max-age=0, must-revalidate"
		}
		file_server
	}
}
```

## 10. Belum terverifikasi / cek saat build
- Kebutuhan RAM/VRAM per model (tidak ada angka resmi) → ukur dengan `ollama ps` di server target.
- Kualitas tool calling berbahasa Indonesia per model → uji dengan set pertanyaan sendiri.
- Healthcheck `ollama list` dan perintah pull offline di §8 → uji sekali.
- Timeout `reverse_proxy` Caddy untuk respons LLM lambat (CPU-only) belum dicek → uji end-to-end. Bila lambat, kembalikan hasil engine dulu dan rangkuman LLM menyusul.
