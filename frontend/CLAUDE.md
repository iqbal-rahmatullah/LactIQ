# Frontend LactIQ

Baca dulu: `../docs/rules/frontend.md` (wajib), `../docs/design-system.md`, `../docs/domain.md`.

- Halaman di `src/features/<domain>/XxxPage.tsx`, didaftarkan di `src/app/router.tsx` (+ tab di `src/app/nav.ts`).
- Warna hanya dari token `src/styles/index.css`; gabung class dengan `cn()`.
- Zustand: selector atomik; kalau mengembalikan array/objek baru wajib `useShallow`.
- Tampilan utama = visual mesin (peta aliran); Gantt opsi 2. Pipa juga bisa berhenti.
- Kejadian → `useProduction.getState().propose(...)` (atau `markDown`) → dialog usulan global di `AppShell`. Status jalan/berhenti hanya lewat `DownControl`.
- Halaman memakai loader route + openapi-fetch (`lib/api.ts`). Sisa dummy di `src/mocks/` hanya untuk dialog usulan kejadian hari H.
- Cek sebelum selesai: `npm run typecheck && npm run lint && npm test && npm run build`.
