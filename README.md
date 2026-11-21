# LactIQ

Penjadwalan produksi susu dari truk sampai filler, dengan peta mesin & pipa live dan penyusunan ulang otomatis saat ada kejadian.

## Mulai cepat (frontend)

```bash
cd frontend
npm install
npm run dev          # http://localhost:5173
```

Semua data masih dummy (`frontend/src/mocks/`). Coba alur ini:

1. **Produksi → Peta aliran**: klik FL-05 → Tandai berhenti → Simpan & susun ulang → dialog usulan (ringkasan otomatis) → Setujui/Buang.
2. **Produksi → Peta aliran**: klik ikon termometer di ST-05 → Minta cek lapangan → Ya/Tidak ada kerak.
3. **Penerimaan**: T-04 sudah lewat ETA (tombol Datang merah) → Datang → simpan → dialog usulan truk telat. Isi hasil lab T-02 Tidak lolos → pilih opsi A/B/C.
4. **Rencana → Jadwal blok 3 hari**: seret order ke jam/lini lain → Lihat detail & usulkan → Setujui. **Plan mingguan**: pilih "File bermasalah" → perbaiki baris di tabel.
5. **Laporan → Telusur asal susu**: pilih farm di aliran mesin → Tandai susu bermasalah → jalur dimatikan, produk yang ditahan + cakupan penarikan → Unduh laporan.
6. **Pengaturan (ikon roda gigi)**: klik grup Tangki simpan → tambah/keluarkan anggota; klik header untuk melihat aliran masuk/keluar.

## Dokumen

- `CLAUDE.md` — ringkasan proyek dan aturan inti
- `docs/rules/` — aturan pengembangan frontend, backend, platform, alur kerja
- `docs/research/` — riset best practice + sumber resmi (21 Nov 2026)
- `docs/architecture.md` · `docs/domain.md` · `docs/design-system.md`

## Peta halaman

| Menu | Halaman |
|---|---|
| Beranda | Ringkasan untuk head: seluruh pabrik live, truk hari ini, 15 tangki, 10 filler, progres plan, kejadian |
| Rencana | Jadwal blok 3 hari (kanvas seret, order dirapatkan otomatis, detail pergeseran + Gantt hulu→hilir) · Plan mingguan (import Excel, edit/tambah/hapus baris, validasi) |
| Penerimaan | Hari ini (alur truk, Datang → Masuk lab → Hasil lab; lewat ETA → tombol Datang merah, tiba telat / lab gagal → dialog usulan) · Jadwal truk (kalender + ETA + edit) |
| Produksi | Peta aliran (mesin & pipa, tandai berhenti → dialog usulan jadwal; indikator sensor di ST-05 → dialog grafik & cek lapangan) · Tangki |
| Laporan | Neraca & loss (aliran volume, tren loss, loss per tahap mesin) · Telusur asal susu (aliran mesin per farm + tandai susu bermasalah, cakupan penarikan, unduh laporan) |
| ⚙ Pengaturan | Mesin & pipa (editor seret-lepas sesuai dataset: parameter aset, header, grup, tandai berhenti; undo/redo, cek rute) · Aturan & batas (toleransi tunggu & telat, holding, CIP/ganti produk, sensor, penjadwalan) |
