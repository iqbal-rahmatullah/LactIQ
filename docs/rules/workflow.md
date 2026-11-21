# Aturan alur kerja tim

## Git

- Branch dari `main`: `feat/<singkat>`, `fix/<singkat>`, `docs/<singkat>`.
- Pesan commit gaya Conventional Commits: `feat(penerimaan): tombol masuk lab`, `fix(plant): pipa berhenti tidak merah`.
- **Tidak ada commit langsung ke `main`.** Semua lewat PR dan di-review minimal satu orang.
- Jangan commit `.env`, `secrets/`, data mitra mentah, `node_modules/`, `.venv/`.

## Definisi selesai

1. Fitur sesuai desain Pen dan aturan di `docs/rules/`.
2. Cek lulus: frontend `typecheck`, `lint`, `test`, `build`; backend `ruff`, `mypy`, `pytest`.
3. Dicek manual di desktop dan HP (±390 px).
4. Teks UI berbahasa Indonesia sederhana; tidak ada teks "lorem" atau "TODO" di layar.
5. Kalau mengubah kontrak API: OpenAPI diperbarui dan tipe frontend digenerate ulang.

## Menambah fitur

1. Cek bukti kebutuhan (catatan mentor/mitra) dan desain Pen dulu. Fitur tanpa dasar tidak dikerjakan.
2. Tentukan jalur positif dan negatif (lihat alur E2E di deck Pen).
3. Frontend: halaman di `features/<domain>/`, data dummy di `mocks/` sampai API siap.
4. Backend: schema → service → router → tes. Solver hanya lewat `solver/`.

## Kerahasiaan

Data dan materi mitra (Greenfields) bersifat "tidak untuk disebarluaskan". Jangan mengunggahnya ke layanan publik, termasuk LLM eksternal.
