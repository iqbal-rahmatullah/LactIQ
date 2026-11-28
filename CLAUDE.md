# LactIQ

Sistem pendukung keputusan PPIC untuk pabrik susu UHT/ESL (Greenfields, hackathon PLAY IT 2026).
LactIQ menyusun jadwal produksi dari hulu ke hilir (truk → lab → tangki → sterilizer → aseptic tank → filler),
lalu menyusun ulang otomatis saat ada kejadian: truk telat, lab tidak lolos, atau mesin/pipa berhenti.

## Struktur repo

```
lactiq/
├── frontend/   React 19 + Vite 8 + TypeScript 7 + Tailwind 4 + Zustand 5 + React Router 8 + React Flow 13
├── backend/    Python 3.12 + FastAPI + SQLAlchemy 2.1 + Alembic + OR-Tools CP-SAT + APScheduler
├── docs/
│   ├── rules/      aturan pengembangan (WAJIB dibaca sebelum mengubah kode)
│   ├── research/   hasil riset best practice + URL sumber resmi
│   ├── architecture.md · domain.md · design-system.md
├── compose.yaml · Caddyfile · .env.example
```

## Perintah

| Tujuan | Perintah |
|---|---|
| Frontend dev | `cd frontend && npm install && npm run dev` → http://localhost:5173 |
| Cek frontend | `npm run typecheck && npm run lint && npm test && npm run build` |
| Backend dev (nanti) | `cd backend && uv sync && uv run fastapi dev` → http://localhost:8000/api/health |
| Cek backend (nanti) | `uv run ruff check && uv run ruff format --check && uv run mypy app && uv run pytest` |
| Semua via Docker (nanti) | `docker compose up -d` (lihat docs/rules/platform.md) |

## Aturan inti (ringkas — detail di docs/rules/)

1. **Baca aturan dulu.** Frontend: `docs/rules/frontend.md`. Backend: `docs/rules/backend.md`. LLM/infra/secrets: `docs/rules/platform.md`. Alur kerja: `docs/rules/workflow.md`.
2. **Tampilan utama selalu visual mesin.** Peta aliran (mesin + pipa) adalah opsi 1; Gantt hanya opsi 2. Pipa juga komponen yang bisa berhenti. Lihat `docs/design-system.md`.
3. **Angka selalu dari engine, bukan dari LLM.** LLM (Ollama self-host) saat ini hanya merangkum usulan (ringkasan otomatis, fallback template). Tanya-jawab what-if ditunda.
4. **Setiap kejadian → usulan jadwal + ringkasan.** Usulan tampil sebagai dialog di halaman mana pun kejadiannya dilaporkan. Jadwal yang berlaku tidak berubah sampai usulan disetujui.
5. **Data mitra rahasia.** Tidak ada API LLM eksternal; data tidak keluar dari server pabrik. Jangan commit `.env`, `secrets/`, atau data mitra mentah.
6. **Bahasa UI:** Bahasa Indonesia sederhana untuk orang non-produksi. Hindari singkatan tanpa penjelasan.
7. **Jangan commit/push tanpa diminta.** Owner me-review dulu.

## Status

- Semua halaman memakai API (data final mitra): Beranda (ringkasan eksekutif), Jadwal blok (CP-SAT mingguan + kanvas seret yang diperiksa aturan), Plan mingguan, Kecukupan susu, Penerimaan, Jadwal truk (termasuk atur jam berangkat supaya bay tidak bentrok), Produksi (peta aliran & Gantt dari jadwal berlaku), Tangki, Neraca volume (realisasi dari log + rencana dari jadwal), Telusur asal susu, Pengaturan (Mesin & pipa, Aturan & batas, Truk).
- Usulan kejadian hari H (mesin/pipa berhenti, dampak susu dari tombol truk, susun dari Neraca) semuanya dari engine dan tampil di dialog global `ProposalDialog`; downtime tersimpan lewat `/api/schedule/weeks/{week}/downtime`. `src/mocks/` tinggal konstanta (tata letak peta, katalog editor, jam demo).
- Backend: master final (`scripts.import_master`), neraca dari log (`scripts.import_neraca`), penjadwal produksi CP-SAT `app/solver/` lewat `/api/schedule/*` (generate mingguan, usulan → berlaku, cek dampak susu, downtime). Lihat `backend/README.md`.
