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
   - sensor (simulasi tiap 1 menit) → peringatan → konfirmasi lapangan;
   - import Excel (plan mingguan, jadwal truk).
2. **Service** mencatat kejadian, lalu memanggil **solver** dengan jadwal berlaku sebagai hint. Order yang sudah jalan dibekukan.
3. **Solver** mengembalikan usulan + metrik (fulfillment, % target, utilisasi, CIP) + daftar perubahan.
4. **Ringkasan otomatis + saran** dibuat dari template; nanti LLM merangkum (fallback template wajib).
5. Usulan dikirim ke browser lewat **SSE** (`schedule.proposal`) dan tampil sebagai **dialog usulan** di halaman mana pun. Jadwal berlaku tidak berubah sampai PPIC menekan **Setujui**.

## Peta halaman → modul backend (rencana)

| Halaman | Endpoint utama (rencana) | Modul |
|---|---|---|
| Beranda | `GET /api/overview` | services/overview |
| Rencana · Plan mingguan | `POST /api/plans/import`, `PUT /api/plans/{id}/rows` (edit baris + validasi) | services/plan, Excel |
| Rencana · Jadwal blok 3 hari | `POST /api/schedules/solve`, `POST /api/schedules/{id}/approve` | solver/ |
| Rencana · Kanvas atur jadwal | `POST /api/schedules/{id}/drafts` (posisi order manual → solver cek & susun ulang) | solver/ |
| Penerimaan | `POST /api/trucks/{id}/arrive · /lab-in · /lab-result` (tiba telat > toleransi / tidak lolos lab → usulan) | services/receiving |
| Jadwal truk | `POST /api/truck-schedule/import`, `PATCH /api/truck-trips/{id}` | services/receiving |
| Produksi · Peta aliran | `GET /api/plant`, `POST /api/assets/{id}/down · /up` | services/plant |
| Produksi · Peta aliran (indikator sensor) | `GET /api/sensors/{asset}`, `POST /api/alerts/{id}/confirm` | jobs, services/alerts |
| Laporan | `GET /api/balance/{day}`, `GET /api/trace/{order}`, `GET /api/trace/forward?truck=` (tandai susu bermasalah → cakupan penarikan) | services/trace |
| Pengaturan · Mesin & pipa | `GET/PUT /api/plant-config` (aset, header, grup, pipa; validasi rute sebelum simpan) | services/plant |
| Pengaturan · Aturan & batas | `GET/PUT /api/settings` (kunci = nama field di `stores/settings.ts`) | services/settings |
| Tanya (what-if) — **ditunda** | `POST /api/assistant` | llm/ |
| Live | `GET /api/stream` (SSE) | events.py |

Nama endpoint di atas masih rencana; kontrak final ada di OpenAPI backend.
