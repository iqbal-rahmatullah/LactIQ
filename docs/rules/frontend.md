# Aturan frontend

Sumber dan alasan lengkap: `docs/research/frontend.md` (dicek 21 Nov 2026).

## Stack (terpasang)

React 19.3 · Vite 8 · TypeScript 7 (strict) · Tailwind CSS 4.3 (`@tailwindcss/vite`) · Zustand 5 · React Router 8 (Data mode) · @xyflow/react 13 · lucide-react · Vitest 5 + Testing Library · oxlint · Prettier + plugin Tailwind. Node ≥ 22.22.

**Keputusan linter:** tetap TS 7 + **oxlint** (bawaan template create-vite). ESLint + typescript-eslint belum mendukung TS 7. Kalau tim butuh ESLint, turunkan TS ke `~6.0.3` dan ikuti `docs/research/frontend.md §10`.

## Struktur folder

```
src/
├── app/            router.tsx (semua route, lazy), AppShell.tsx (header, menu, sub-menu), nav.ts (konfigurasi menu), NotFound, RouteError
├── features/       satu folder per menu/domain: beranda, rencana, penerimaan, produksi, laporan, data-pabrik (editor mesin & pipa), pengaturan, plant (diagram + routing pipa), assistant (AiSummary)
│   └── <domain>/   XxxPage.tsx + komponen khusus domain itu
├── components/
│   ├── ui/         komponen dasar: primitives (Button, Card, Pill, Kpi, Field, Segmented…), Dialog, Stepper, PageHeader, Toaster, tone.ts
│   └── charts/     Gantt, LineChart (SVG tanpa library)
├── stores/         Zustand: production (status live dari jadwal, berhenti, usulan), plantConfig (editor), clock, toast
├── mocks/          konstanta: tata letak peta (plant), katalog editor (assets), jam demo
├── lib/            utilitas murni: cn, format, machines
├── types/          tipe domain (nanti diganti hasil generate OpenAPI)
└── styles/         index.css (Tailwind + token @theme)
```

- **Lakukan:** komponen yang hanya dipakai satu domain tinggal di `features/<domain>/`. Pindah ke `components/` kalau dipakai ≥ 2 domain.
- **Lakukan:** import pakai alias `@/…` (lintas folder) dan relatif `./…` (sesama folder).
- **Hindari:** barrel file (`index.ts` yang me-re-export). Memperlambat Vite dan membingungkan tree-shaking.
- **Hindari:** file komponen yang juga mengekspor konstanta/fungsi (melanggar fast refresh). Taruh di file `.ts` terpisah (contoh: `lib/machines.ts`, `features/penerimaan/truckSteps.ts`).

## Routing

- Semua route di `app/router.tsx`, setiap halaman di-*lazy load*. Sub-menu diatur di `app/nav.ts`.
- `RouterProvider` diimpor dari `react-router/dom`. Paket `react-router-dom` sudah tidak ada.
- Route baru: (1) buat `features/<domain>/XxxPage.tsx` dengan export bernama `XxxPage`, (2) daftarkan di `router.tsx`, (3) tambahkan tab di `nav.ts` bila perlu.

## State

- **Zustand hanya untuk state UI lintas halaman** (mesin terpilih, filter order, kejadian demo, toast). Data dari server nanti diambil lewat `loader` route + `openapi-fetch`, bukan disalin ke Zustand.
- **Selector atomik:** `useProduction((s) => s.selectedId)`. Kalau selector mengembalikan array/objek baru, **wajib** `useShallow` (Zustand 5 + React 19 akan render tanpa henti tanpa ini).
- State lokal (form, dialog) pakai `useState`. Reset state saat pilihan berganti dengan `key`, bukan `useEffect`.

## React Flow (diagram mesin & pipa)

- `nodeTypes`/`edgeTypes` didefinisikan **di luar komponen** (`features/plant/PlantDiagram.tsx`). Node dibungkus `memo`.
- Urutan CSS layer di `styles/index.css` wajib: `@layer theme, base, xyflow, components, utilities;`, lalu CSS React Flow diimpor `layer(xyflow)`.
- Elemen yang bisa diklik di dalam node diberi class `nodrag` dan `e.stopPropagation()`.
- `zoomOnScroll={false}`, `preventScrolling={false}` supaya scroll halaman tidak terbajak; zoom lewat pinch atau tombol.
- Posisi mesin di `features/plant/layout.ts`. Status mesin/pipa dibaca dari store di dalam node, bukan dari props, supaya hanya node yang berubah yang render ulang.

## Gaya (Tailwind 4)

- **Semua warna dari token** di `styles/index.css` (`@theme`): `bg-brand`, `text-muted`, `bg-ok-soft`, `--color-pipe-*`, dst. Jangan menulis hex di komponen, kecuali warna order di data dummy.
- Gabungkan class dengan `cn()` (`lib/cn.ts`, clsx + tailwind-merge).
- Tone status satu sumber: `components/ui/tone.ts` (`STATUS_TONE`, `STATUS_LABEL`).
- Gambar mesin: `MachineImg` + `lib/machines.ts` (`machineFile`, `tankFile`). File ada di `public/machines/`.

## Prinsip UI (lihat juga `docs/design-system.md`)

1. **Visual mesin dulu.** Tampilan utama memakai mesin & pipa; Gantt/tabel adalah opsi kedua.
2. **Bahasa sederhana** untuk orang non-produksi. Kode aset (FL-05) selalu disertai nama atau gambar.
3. **Setiap kejadian → dialog usulan + ringkasan otomatis.** Panggil `propose()`/`markDown()` di store produksi; dialognya global di `AppShell`. Jadwal berlaku tidak berubah sampai usulan disetujui.
4. **Responsive:** menu atas di desktop, menu bawah di HP (`lg` breakpoint). Tabel dan Gantt dibungkus `overflow-x-auto` + `min-w`.
5. **Aksesibel:** dialog memakai `<dialog>` (komponen `Dialog`), tombol ikon wajib `aria-label`, pilihan memakai `role="radio"`/`radiogroup`, fokus terlihat (`:focus-visible`), kontras teks ≥ 4.5:1. Jangan bungkus `<button>` dengan `<Link>`: pakai `ButtonLink`.

## Dari data dummy ke API

1. Backend menyediakan OpenAPI (`/api/openapi.json`).
2. `npx openapi-typescript http://localhost:8000/api/openapi.json -o src/types/api.d.ts`
3. Ganti impor `@/mocks/...` di halaman dengan `loader` route yang memanggil `openapi-fetch`.
4. SSE (`/api/stream`) memperbarui store `production`/`receiving` (status mesin, truk).
5. Dev: Vite mem-proxy `/api` ke `http://localhost:8000` (`vite.config.ts`), jadi tidak perlu CORS.

## Tes & cek sebelum selesai

```bash
npm run typecheck   # tsc -b
npm run lint        # oxlint
npm test            # vitest run
npm run build
```

- Tes logika murni (`lib/`, `stores/`) dan alur penting (mis. tandai berhenti → usulan muncul). Jangan mengetes detail styling.
- Pekerjaan dianggap selesai kalau keempat perintah lulus dan halaman dicek di lebar desktop dan HP (±390 px).

## Catatan fitur (Nov 2026)

- **Loading bar** (`react-top-loading-bar`): `app/TopLoader.tsx` jalan saat pindah halaman dan selama halaman lazy dimuat; `Toaster` mengilatkan bar setiap ada toast (aksi). Jangan pasang bar manual di halaman.
- **Jadwal truk › Atur jam berangkat**: usulan dari `GET /api/truck-schedule/bay-plan` (otomatis setelah upload kalau ada yang bentrok, atau tombol di banner minggu) tampil di `features/penerimaan/BayPlanDialog.tsx`; terapkan = `POST …/bay-plan/apply` lalu revalidate. Usulan dua arah: `geser_mnt` negatif = maju (label "Maju" hijau / "Mundur" ungu, batas dari `batas_maju_mnt`). Hitungan antre/geser per truk, `shiftLabel`, dan `movedText` di `bayPlan.ts` (dites).
- **Pengaturan → Aturan & batas**: nilai dari `GET /api/settings`, dimuat sekali oleh route induk (`app/settings.ts`). Komponen membaca lewat `useSettings(selector)` (contoh: `WaitBudget` membaca `tolerance_time_min`); simpan = `PUT /api/settings` lalu revalidate. Lama CIP dan batas simpan ada per mesin di master, bukan di sini.
- **Template Excel**: file di `public/templates/` dibuat oleh `backend/scripts/make_excel_templates.py`. Ubah kolom di skrip, jalankan ulang, jangan edit .xlsx manual.
- **Jadwal = engine CP-SAT LactIQ** (`/api/schedule`, `backend/app/solver`). Jadwal blok, Produksi, Beranda, dan Telusur membaca `GET /api/schedule/bundle?minggu=` (berlaku + usulan; kampanye per ruas rasa, slot filler, kurva susu, cakupan SKU, metrik). Susun = `POST /api/schedule/weeks/{week}/generate?usulan=true`, setujui = `POST /api/schedule/proposals/{run_id}/approve`. Kanvas seret (`CampaignBoard.tsx`) mengirim `{dasar_id, geser:[{kode, menit}]}` ke `POST /api/schedule/check` / `draft`; ruas satu kampanye (J1-03a/b) selalu bergeser bersama. Telusur: `/api/schedule/trace/campaign|truck`. Penjadwal kampanye lama (`/api/schedules`, `/api/trace/*`) sudah dihapus.
- **Kejadian → usulan engine**: tandai berhenti (`DownControl`) = `POST /api/schedule/weeks/{week}/downtime` lalu `propose({kind:'jadwal', data})`; jalan lagi = `POST /api/schedule/downtime/{id}/selesai`. Status berhenti dibaca ulang dari `GET /api/schedule/weeks/{week}/downtime` (`loadDowntimes` di loader Produksi, Tangki, Mesin & pipa), jadi tidak hilang saat halaman dimuat ulang; pipa disimpan dengan catatan `Pipa <id>`. Aset di luar jadwal produksi (bay, degasser, tangki mentah, separator, cream/premix/mixing) tercatat berhenti tanpa usulan (`downtime.dijadwalkan = false`). Jam demo (`stores/clock.ts`) disimpan per tab di sessionStorage supaya muat ulang tidak memundurkan jam. Tombol truk (`TruckDialogs`) memanggil `proposeIfImpacted` (`features/produksi/scheduleImpact.ts`): cek dampak susu, kalau mundur/maju engine menyusun usulan. Dialog global (`ProposalDialog` + `ScheduleProposalBody`) setujui/tolak ke backend lalu revalidate. Semua usulan berjenis `jadwal` (dialog dummy truk telat/lab gagal sudah dihapus).
- **Neraca volume** (`features/laporan/NeracaPage.tsx`): `?tampilan=rencana` memuat `GET /api/neraca/rencana?minggu=` (minggu jam demo, 404 = jadwal belum disusun → tombol susun `POST /api/schedule/weeks/{week}/generate?usulan=true`, lalu usulan dibuka di dialog global; neraca muncul setelah disetujui); tanpa param = realisasi `GET /api/neraca`. Selisih truk → tangki simpan memakai `sfp_milk_l` (setara susu) dan disebut "tidak masuk proses (kelebihan pasokan, tujuan belum tercatat)", bukan loss.
- **Selesai pompa & isi tangki**: dialog Selesai degassing (`TruckDialogs.tsx`) memuat `GET /api/tanks/raw?sekarang=` dan meminta pilih RMT yang dialiri degasser truk (field `degasser` = pipa master); degasser tanpa tangki (DG-02) tampil "Langsung ke thermizer (DG-02)" dan `tank_id` dikirim kosong. Halaman Tangki memakai endpoint yang sama untuk kartu per RMT (isi ≈, %, umur susu tertua vs batas diam, truk + sisa, peringatan). Masuk = tercatat, keluar = perkiraan dari jadwal berlaku: selalu beri label begitu. Telusur menampilkan `tangki_id`/`langsung`; jam yang `tercatat=false` diberi tanda ≈.
- **Teks tidak boleh terpotong (truncate)** pada label yang menjelaskan arti; pakai scroll horizontal, ikon + legenda, atau baris kedua.
- **Kartu responsif**: `CardTitle` memberi judul basis 14rem supaya konten kanan turun ke baris baru di HP. Cek setiap halaman di lebar 390 px.
- **Editor Mesin & pipa**: isi dari `GET /api/plant-config` (master final), simpan `PUT /api/plant-config` (`editor/initial.ts` → `fromConfig`/`toConfig`; pipa grup dipecah per anggota, pipa batas pabrik dipertahankan). Field per jenis aset = kolom yang terisi di master (`numFieldsFor()`).
- **Peta aliran live** (`features/produksi/live.ts`): status sterilizer, aseptic tank, dan filler dihitung dari jadwal berlaku pada jam demo; bay dari truk. Mesin hulu yang belum punya catatan ditampilkan "belum dipantau", bukan angka karangan.
- **Jalur pipa**: semua diagram React Flow dibungkus `PipeRoutes` (`features/plant/routing.ts`); edge memakai `useRoutedPath()` supaya pipa tidak menumpuk/menembus mesin. Edge baru wajib ikut pola ini.
- **Komentar**: tulis hanya kalau menjelaskan *kenapa* atau batasan yang tidak terlihat dari kode. Jangan pembatas section, label JSX, atau docstring yang mengulang nama fungsi.
- **Header & grup (editor)**: topologi awal editor mengikuti `asset_connections` (`mocks/assets.ts` → `CONNECTIONS`, `HEADERS`, `GROUPS`). Grup = node `egroup` berisi anggota (`parentId`); pipa ke grup berarti ke semua anggota. Bubarkan grup memecah pipa grup ke tiap anggota.
- **Status jalan/berhenti** hanya di `stores/production.ts`. Editor dan Produksi memakai komponen yang sama `features/produksi/DownControl.tsx`; jangan buat status terpisah.
- **Ringkasan otomatis usulan**: `features/assistant/AiSummary.tsx`, dipakai di semua dialog usulan. Teks masih template; nanti dari LLM (Ollama) lewat backend. Fitur tanya-jawab (Tanya LactIQ) ditunda.
