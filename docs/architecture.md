# Arsitektur LactIQ

```
 Browser (React SPA)                 Server pabrik (Docker Compose)
 ┌───────────────────┐   HTTPS   ┌──────────────────────────────────────────────┐
 │ Beranda / Rencana │ ────────► │ Caddy ── /api/* ──► FastAPI (1 worker)        │
 │ Penerimaan        │ ◄──────── │   │                  ├─ services/ (logika)    │
 │ Produksi / Laporan│   SSE     │   └─ /* ─► SPA       ├─ solver/ (CP-SAT)      │
 └───────────────────┘           │                      ├─ llm/ ──► Ollama        │
                                 │                      ├─ jobs.py (APScheduler)  │
                                 │                      └─ PostgreSQL            │
                                 └──────────────────────────────────────────────┘
```

## Alur inti: kejadian → usulan → persetujuan

1. **Kejadian masuk** lewat salah satu jalur:
   - tombol di layar: Datang (telat dihitung dari jam aktual kalau sudah lewat ETA), Masuk lab, Hasil lab, Tandai berhenti (Produksi atau Pengaturan), Edit truk, seret order di kanvas jadwal;
   - import Excel (plan mingguan, jadwal truk).
2. **Service** mencatat kejadian, lalu memanggil **solver** dengan jadwal berlaku sebagai hint. Order yang sudah jalan dibekukan.
3. **Solver** mengembalikan usulan + metrik (fulfillment, % target, utilisasi, CIP) + daftar perubahan.
4. **Ringkasan otomatis + saran** dibuat dari template; nanti LLM merangkum (fallback template wajib).
5. Usulan dikirim ke browser lewat **SSE** (`schedule.proposal`) dan tampil sebagai **dialog usulan** di halaman mana pun. Jadwal berlaku tidak berubah sampai PPIC menekan **Setujui**.

## Peta halaman → modul backend (rencana)

| Halaman | Endpoint utama (rencana) | Modul |
|---|---|---|
| Beranda | gabungan `GET /api/schedules`, cek susu, `GET /api/truck-trips` | (frontend) |
| Rencana · Plan mingguan | `POST /api/plans/import`, `PUT /api/plans/{id}/rows` (edit baris + validasi) | services/plan, Excel |
| Rencana · Jadwal blok | `GET /api/schedules?minggu=`, `POST /api/schedules/solve`, `POST /api/schedules/{id}/approve` | services/production, solver/ |
| Rencana · Kanvas atur jadwal | `POST /api/schedules/check` (pemeriksa aturan), `POST /api/schedules/draft` (jadi usulan) | services/production, solver/checker |
| Penerimaan | `POST /api/trucks/{id}/arrive · /lab-in · /lab-result` (tiba telat > toleransi / tidak lolos lab → usulan) | services/receiving |
| Jadwal truk | `POST /api/truck-schedule/import`, `PATCH /api/truck-trips/{id}` | services/receiving |
| Produksi · Peta aliran & Tangki | `GET /api/schedules` (jadwal berlaku), `GET /api/truck-trips`, `GET /api/plant-config`; tandai berhenti → `POST /api/assets/{id}/down · /up` (rencana) | services/production |
| Laporan | `GET /api/neraca` (log pabrik per hari), `GET /api/trace/campaign`, `GET /api/trace/truck` (perkiraan dari jam, paling lama dipakai dulu) | services/neraca, services/trace |
| Pengaturan · Mesin & pipa | `GET/PUT /api/plant-config` (aset, header, grup, pipa; validasi rute sebelum simpan) | services/master |
| Pengaturan · Aturan & batas | `GET/PUT /api/settings` (kunci = field `SettingsBody`) | services/master |
| Tanya (what-if) — **ditunda** | `POST /api/assistant` | llm/ |
| Live | `GET /api/stream` (SSE) | events.py |

Nama endpoint di atas masih rencana; kontrak final ada di OpenAPI backend.
