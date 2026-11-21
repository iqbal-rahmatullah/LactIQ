# Riset Frontend LactIQ

Dicek 21 Nov 2026 dari sumber primer: versi dari npm registry (`npm view`), aturan dari dokumentasi resmi.
Stack: React · Vite · TypeScript strict · Tailwind v4 · Zustand · React Router · React Flow (`@xyflow/react`) · Vitest + Testing Library · ESLint flat + Prettier.
**Sudah diuji:** semua konfigurasi di bawah dipasang di proyek uji (create-vite 9.3.4, Node 24.21, npm 11.19). `tsc -b`, `eslint .`, `prettier --check`, `vitest run`, dan `vite build` semuanya lulus.
Ditandai **belum terverifikasi** = tidak ada pernyataan resmi atau belum diuji.

## 0. Keputusan penting

1. **TypeScript dikunci di `~6.0.3`, bukan 7.** Template `react-ts` dari create-vite 9.3.4 memasang `typescript ~7.0.2` dan **oxlint**, bukan ESLint. Kenapa harus 6: typescript-eslint 8.73.0 hanya mendukung `typescript >=4.8.4 <6.1.0`, dan TS 7 belum punya JS API — https://typescript-eslint.io/users/dependency-versions · https://github.com/typescript-eslint/typescript-eslint/issues/12518. Opsi lain: tetap TS 7 + oxlint bawaan template, lalu tinggalkan ESLint.
2. **React Router 8, Data mode** (`createBrowserRouter`). Paket `react-router-dom` sudah dihapus — https://reactrouter.com/upgrading/v7
3. **React Flow 13** punya perubahan besar: urutan CSS layer, `changes.applyTo()`, `useStore` dihapus, `colorMode` dihapus — https://reactflow.dev/learn/troubleshooting/migrate-to-v13
4. **Data server lewat `loader` route**, bukan Zustand. Zustand hanya untuk state UI lintas halaman.
5. **Tanpa barrel file** (`index.ts` yang me-re-export). Saran ini dari Vite — https://vite.dev/guide/performance
6. **React Compiler tidak dinyalakan.** Template sengaja mematikannya karena memperlambat dev/build (README template). `@xyflow/react@13` sudah ikut membawa `react-compiler-runtime` (dicek dengan `npm ls`).

## 1. Versi & setup

| Paket | Versi (npm, 21 Nov 2026) | Catatan | Sumber |
|---|---|---|---|
| react / react-dom | `19.3.1` | 19.3.0 rilis 9 Sep 2026. React 19 stabil sejak Des 2024. Blog rilis 19.3 tidak mencantumkan breaking change | https://react.dev/versions · https://react.dev/blog/2026/09/09/react-19-3 |
| vite / create-vite | `8.3.8` / `9.3.4` | Butuh Node 20.19+ / 22.12+ | https://vite.dev/guide/ |
| @vitejs/plugin-react | `6.3.0` | peer `vite ^8` | https://github.com/vitejs/vite-plugin-react |
| typescript | **`6.0.3`** (latest = 7.0.2) | Lihat keputusan 1. TS 6: `strict` default `true`, `baseUrl` deprecated | https://devblogs.microsoft.com/typescript/announcing-typescript-6-0/ |
| tailwindcss / @tailwindcss/vite | `4.3.5` | v4 stabil (docs v4.3) | https://tailwindcss.com/docs/installation/using-vite |
| zustand | `5.1.0` | React Flow 13 mensyaratkan Zustand 5 | https://zustand.docs.pmnd.rs |
| react-router | `8.5.2` | Butuh Node 22.22+ dan React 19.2.7+ | https://reactrouter.com/upgrading/v7 |
| @xyflow/react | `13.0.2` | Butuh React 18+ | https://reactflow.dev/learn/troubleshooting/migrate-to-v13 |
| vitest / jsdom | `5.1.1` / `31.0.1` | Vitest butuh Vite ≥6.4 dan Node ≥22.12 | https://vitest.dev/guide/ |
| @testing-library/react · dom · user-event · jest-dom | `16.3.3` · `10.4.2` · `14.6.13` · `8.0.0` | jest-dom 8 **wajib** Vitest 5 (`>=5 <6`) | https://github.com/testing-library/jest-dom |
| eslint · @eslint/js | `10.15.0` · `10.0.1` | Pakai flat config `eslint.config.js` (status eslintrc di v10 belum terverifikasi) | https://eslint.org/docs/latest/use/configure/configuration-files |
| typescript-eslint | `8.73.0` | peer TS `<6.1.0` | https://typescript-eslint.io/users/dependency-versions |
| eslint-plugin-react-hooks · react-refresh | `7.1.1` · `0.5.8` | | https://react.dev/reference/eslint-plugin-react-hooks |
| prettier · prettier-plugin-tailwindcss · eslint-config-prettier | `3.10.1` · `0.8.1` · `10.1.8` | | https://prettier.io/docs/install |
| clsx · tailwind-merge · class-variance-authority | `2.1.1` · `3.7.1` · `0.7.1` | tailwind-merge 3 mendukung Tailwind 4.0–4.3. cva 1.0 masih beta | https://github.com/dcastil/tailwind-merge · https://cva.style/docs |
| openapi-typescript | `7.13.0` | peer `typescript ^5.x`, tetapi di uji coba jalan dengan TS 6.0.3 | https://openapi-ts.dev/introduction |

**Node:** pakai ≥ 22.22, karena itu syarat tertinggi (dari React Router 8). Node 24 LTS aman (dipakai saat uji).

```bash
npm create vite@latest frontend -- --template react-ts        # https://vite.dev/guide/
cd frontend && npm rm oxlint && rm .oxlintrc.json
npm i react-router zustand @xyflow/react clsx tailwind-merge
npm i -D typescript@~6.0.3 tailwindcss @tailwindcss/vite \
  eslint @eslint/js typescript-eslint eslint-plugin-react-hooks eslint-plugin-react-refresh globals eslint-config-prettier \
  prettier prettier-plugin-tailwindcss openapi-typescript \
  vitest jsdom @testing-library/react @testing-library/dom @testing-library/jest-dom @testing-library/user-event
```

`vite.config.ts` (sudah diuji):
```ts
/// <reference types="vitest/config" />
import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

export default defineConfig({
  plugins: [react(), tailwindcss()],
  resolve: { tsconfigPaths: true },                     // alias @/ dibaca dari tsconfig "paths"
  server: { proxy: { '/api': 'http://localhost:8000' } }, // FastAPI, tanpa CORS saat dev
  test: { environment: 'jsdom', setupFiles: ['./src/test/setup.ts'] },
})
```
- Tambahan di `tsconfig.app.json`: `"strict": true` (default di TS 6, tetapi tulis eksplisit), `"noUncheckedIndexedAccess": true` (disarankan openapi-typescript), `"paths": { "@/*": ["./src/*"] }` **tanpa `baseUrl`**, karena `baseUrl` deprecated di TS 6 — https://devblogs.microsoft.com/typescript/announcing-typescript-6-0/ · https://openapi-ts.dev/introduction
- `resolve.tsconfigPaths` (default `false`) menjadikan tsconfig satu-satunya sumber alias. `resolve.alias` dengan path absolut juga sah — https://vite.dev/config/shared-options
- Tipe API: `npx openapi-typescript http://localhost:8000/openapi.json -o src/lib/api/schema.d.ts`. Pasang sebagai devDependency, karena `npx` tanpa instal gagal (peer `typescript` tidak ikut terpasang; sudah diuji) — https://openapi-ts.dev/introduction

## 2. Struktur folder & import

```
src/
  app/          router.tsx, RootLayout.tsx, NotFound.tsx   (kerangka app)
  features/     plant/ (diagram, nodes, store.ts, *.test.tsx) · schedule/ · ...
  components/ui Button, Dialog, ... (dipakai ≥2 fitur)
  lib/          cn.ts, format.ts, api/ (schema.d.ts + fungsi fetch)
  mocks/        data dummy per fitur
  test/setup.ts
```
- Lakukan: kelompokkan per fitur/route (komponen, store, dan tes ditaruh bersama). Batasi kedalaman folder 3–4 level. React sendiri tidak mengatur struktur ("jangan habiskan lebih dari 5 menit") — https://legacy.reactjs.org/docs/faq-structure.html
- Lakukan (konvensi, bukan aturan resmi): pindahkan ke `components/ui` hanya kalau sudah dipakai ≥2 fitur. Selama dipakai satu fitur, simpan di fitur itu — https://legacy.reactjs.org/docs/faq-structure.html
- Lakukan: import lintas folder lewat `@/…` (alias `paths` di tsconfig), import di dalam fitur yang sama lewat `./…` — https://www.typescriptlang.org/tsconfig/#paths
- Hindari: barrel file `index.ts`. Vite: "If possible, you should avoid barrel files", karena barrel memuat file ekstra dan membuat halaman lebih lambat — https://vite.dev/guide/performance
  - Pro barrel: import lebih pendek. Kontra: memperlambat dev server, rawan import melingkar, dan memecah code-splitting. Untuk tim kecil, kontranya lebih berat.
- Hindari: file `.tsx` yang mengekspor komponen **dan** nilai non-komponen. Aturan `react-refresh/only-export-components` akan menolaknya. Di uji coba, `router.tsx` yang berisi komponen `NotFound` gagal lint, jadi `NotFound` dipindah ke file sendiri — https://github.com/ArnaudBarre/eslint-plugin-react-refresh

## 3. Routing (React Router 8, Data mode)

```tsx
// app/router.tsx (diuji)
export const router = createBrowserRouter([
  { Component: RootLayout, HydrateFallback: () => <p>Memuat…</p>, children: [
    { index: true, lazy: async () => ({ Component: (await import('@/features/schedule/SchedulePage')).default }) },
    { path: 'pabrik', loader: plantLoader,
      lazy: async () => ({ Component: (await import('@/features/plant/PlantPage')).default }) },
    { path: '*', Component: NotFound },
  ]},
])
// main.tsx: import { RouterProvider } from 'react-router/dom'
```
- Lakukan: Data mode (`createBrowserRouter` + `RouterProvider`). Mode ini memberi `loader`, `lazy`, dan `ErrorBoundary` tanpa server — https://reactrouter.com/start/modes
- Lakukan: import semua API dari `react-router`, kecuali `RouterProvider` yang diambil dari `react-router/dom`. Versi `/dom` mengisi `ReactDOM.flushSync` (dicek di kode paket) — https://reactrouter.com/upgrading/v7
- Lakukan: layout bersama = route tanpa `path` dengan `Component` yang merender `<Outlet />`. Halaman default = `index: true` — https://reactrouter.com/start/data/routing
- Lakukan: lazy loading per halaman dengan `lazy`. Di uji coba, halaman diagram (React Flow) terpisah jadi chunk sendiri: 277 kB (94 kB gzip) — https://reactrouter.com/start/data/route-object
- Lakukan: halaman 404 = route `path: '*'` paling akhir. Tambahkan juga `ErrorBoundary` di root yang memakai `useRouteError` + `isRouteErrorResponse`. Untuk data yang tidak ditemukan, lempar `throw data('Tidak ditemukan', { status: 404 })` dari loader — https://reactrouter.com/how-to/error-boundary
- Lakukan: pasang `HydrateFallback` di root, karena loader awal berjalan sebelum render pertama — https://reactrouter.com/api/data-routers/createBrowserRouter
- Lakukan: menu pakai `<NavLink>`, yang otomatis memberi `aria-current="page"` — https://reactrouter.com/api/components/NavLink
- **Data dummy sebelum backend siap:** `loader` memanggil fungsi di `lib/api/*.ts`. Selama backend belum siap, fungsi itu mengembalikan isi `mocks/*`. Nanti cukup ganti isi fungsinya dengan `fetch('/api/…')`, komponen tidak perlu diubah. Komponen membaca data dengan `useLoaderData()` — https://reactrouter.com/start/data/data-loading. Kalau perlu saklar, pakai `import.meta.env.VITE_USE_MOCKS` (`VITE_*` ikut terbundel, jadi jangan simpan rahasia di sana) — https://vite.dev/guide/env-and-mode
- Hindari: `useEffect` + `fetch` di komponen halaman (rawan race condition dan waterfall) — https://react.dev/learn/you-might-not-need-an-effect
- Hindari: memanggil `lazy` di dalam komponen. `React.lazy` wajib di top-level modul dan butuh default export — https://react.dev/reference/react/lazy
- Deploy statis: server harus me-rewrite semua path ke `/index.html`. Docs Vite hanya mencontohkan ini untuk Firebase — https://vite.dev/guide/static-deploy

## 4. State

| Jenis | Tempat |
|---|---|
| Data dari FastAPI (jadwal, mesin, order) | `loader` → `useLoaderData()`. Jangan disalin ke Zustand |
| UI satu komponen (dialog buka, input form) | `useState` lokal. Angkat ke parent kalau dipakai bersama — https://react.dev/learn/sharing-state-between-components |
| UI lintas halaman (mesin terpilih, filter, draf skenario what-if, toast) | Zustand |

- Lakukan: buat state seminimal mungkin dan hitung nilai turunan saat render, jangan disimpan — https://react.dev/learn/choosing-the-state-structure
- Lakukan: di TS, tulis `create<State>()((set) => ({…}))` (bentuk curried). Action ditaruh di dalam store — https://zustand.docs.pmnd.rs/learn/guides/beginner-typescript · https://zustand.docs.pmnd.rs/learn/guides/flux-inspired-practice
- Lakukan: selector atomik, `const id = usePlantUi((s) => s.selectedMachineId)`. Komponen hanya re-render kalau nilai itu berubah (dibandingkan dengan `Object.is`) — https://zustand.docs.pmnd.rs/learn/guides/prevent-rerenders-with-use-shallow
- Lakukan: kalau selector mengembalikan objek/array baru, bungkus dengan `useShallow` dari `zustand/react/shallow` — https://zustand.docs.pmnd.rs/learn/guides/prevent-rerenders-with-use-shallow
- Lakukan: satu store per domain (mis. `features/plant/store.ts`). Pola slice baru dipakai kalau store membesar, dan middleware (`persist`, `devtools`) hanya dipasang di store gabungan — https://zustand.docs.pmnd.rs/learn/guides/slices-pattern
- Hindari: `const { a, b } = useStore()` tanpa selector, karena komponen akan berlangganan seluruh store — https://zustand.docs.pmnd.rs/learn/guides/beginner-typescript
- Tes: reset store di antara tes (pola `__mocks__/zustand.ts` di docs Zustand, versi Vitest), atau panggil `useStore.setState(initial)` di `beforeEach` — https://zustand.docs.pmnd.rs/learn/guides/testing

## 5. React Flow 13 (diagram mesin & pipa)

```css
/* styles/index.css — WAJIB untuk Tailwind v4 + React Flow 13 */
@layer theme, base, xyflow, components, utilities;
@import 'tailwindcss';
@import '@xyflow/react/style.css';
```
- Lakukan: tulis urutan layer di atas. Style React Flow 13 dibungkus layer `xyflow`. Tanpa urutan eksplisit, layer `xyflow` muncul setelah `utilities` dan bisa menimpa class Tailwind di node. Path CSS baru `@xyflow/react/style.css` (path lama `dist/style.css` masih didukung) — https://reactflow.dev/learn/troubleshooting/migrate-to-v13
- Lakukan: parent `<ReactFlow>` wajib punya lebar dan tinggi (mis. `h-[70dvh] w-full`) — https://reactflow.dev/learn
- Lakukan: definisikan `const nodeTypes = { machine: MachineNode, tank: TankNode }` **di luar komponen**. Custom node dan edge dibungkus `memo`. Callback (`onNodeClick`) pakai `useCallback`, objek/array prop pakai `useMemo` — https://reactflow.dev/learn/advanced-use/performance · https://reactflow.dev/learn/customization/custom-nodes
- Lakukan: ketik node dengan `type MachineNode = Node<{ label: string; status: … }, 'machine'>` dan props dengan `NodeProps<MachineNode>`. Union `AppNode` dipakai sebagai generic `useReactFlow<AppNode, AppEdge>()` — https://reactflow.dev/learn/advanced-use/typescript
- Lakukan (diagram baca-saja): `nodesDraggable={false}`, `nodesConnectable={false}`, `onNodeClick`/`onEdgeClick` → `selectMachine(node.id)` di Zustand. Panel detail membaca id itu — https://reactflow.dev/api-reference/react-flow
- Lakukan: `fitView` + `fitViewOptions` (default padding 5%). `minZoom` default 0.5, turunkan kalau diagram besar di layar tablet — https://reactflow.dev/api-reference/react-flow
- Lakukan: elemen interaktif di dalam node (tombol, input) diberi class `nodrag` — https://reactflow.dev/learn/customization/custom-nodes
- Hindari: membaca array `nodes`/`edges` penuh di komponen anak. Simpan id terpilih di field terpisah — https://reactflow.dev/learn/advanced-use/performance
- Hindari: shadow, gradien, dan animasi CSS berat di node atau pipa. Pertimbangkan `onlyRenderVisibleElements` hanya kalau node sangat banyak (ada overhead) — https://reactflow.dev/learn/advanced-use/performance · https://reactflow.dev/api-reference/react-flow
- API v13: `onNodesChange` → `setNodes((n) => changes.applyTo(n))`. `applyNodeChanges` dan `useStore` dihapus (diganti `useNodesStore` dkk.). `colorMode` dihapus, mode gelap mengikuti class `.dark`/`data-theme` di atasnya — https://reactflow.dev/learn/troubleshooting/migrate-to-v13
- Aksesibilitas: Tab pindah fokus antar node/edge, Enter/Space memilih, Esc membatalkan pilihan. Isi `ariaLabel` di setiap node dan edge (mis. "Pasteurizer 1, produksi"). Terjemahkan teks bawaan lewat `ariaLabelConfig`. Jangan beri `ariaRole: 'button'` pada node yang berisi elemen interaktif — https://reactflow.dev/learn/advanced-use/accessibility
- Hindari: `proOptions.hideAttribution` tanpa langganan React Flow Pro — https://reactflow.dev/api-reference/react-flow

## 6. Tailwind v4

- Lakukan: setup resmi `npm i tailwindcss @tailwindcss/vite`, plugin `tailwindcss()` di Vite, dan `@import "tailwindcss";` di CSS. Tidak ada `tailwind.config.js` — https://tailwindcss.com/docs/installation/using-vite
- Lakukan: token desain dari Pen ditaruh di `@theme` (`--color-*`, `--font-*`, `--breakpoint-*`), yang otomatis jadi utility seperti `bg-navy`. Variabel yang tidak perlu jadi utility ditaruh di `:root`. Pakai `@theme inline` kalau token merujuk variabel lain. `--color-*: initial` menghapus palet bawaan — https://tailwindcss.com/docs/theme
- Lakukan: mode gelap. Bawaan Tailwind memakai `prefers-color-scheme`. Untuk toggle manual: `@custom-variant dark (&:where(.dark, .dark *));` + skrip inline di `<head>` agar tidak berkedip (FOUC). React Flow 13 ikut membaca class `.dark` yang sama — https://tailwindcss.com/docs/dark-mode
- Lakukan: mobile-first. Class tanpa prefix berlaku di semua ukuran, `md:` berarti "≥48rem". Breakpoint: `sm` 40rem, `md` 48rem, `lg` 64rem, `xl` 80rem, `2xl` 96rem. Rentang ditulis `md:max-lg:`. Untuk panel yang lebarnya berubah, pakai container query `@container` + `@md:` — https://tailwindcss.com/docs/responsive-design
- Lakukan: gaya yang dipakai ulang dijadikan **komponen React**. Varian diekspos sebagai props (mis. `tone="danger"`), bukan dengan menerima `className` bebas yang bisa bentrok — https://tailwindcss.com/docs/styling-with-utility-classes
- Lakukan: helper `cn = (...i: ClassValue[]) => twMerge(clsx(i))` di `lib/cn.ts`. `clsx` merangkai class kondisional, `twMerge` membuang class yang bentrok — https://github.com/lukeed/clsx · https://github.com/dcastil/tailwind-merge
- Opsional: `cva` (paket `class-variance-authority@0.7.1`) untuk komponen dengan ≥2 dimensi varian (intent × size). Hindari `cva@beta` — https://cva.style/docs/getting-started/variants
- Hindari: menyusun nama class dinamis seperti `` `bg-${status}-500` ``, karena Tailwind tidak bisa mendeteksinya. Pakai peta lengkap, mis. `{ run: 'bg-status-run', cip: 'bg-status-cip' }[s]` — https://tailwindcss.com/docs/detecting-classes-in-source-files
- Hindari: memasang dua class yang saling bentrok di satu elemen. Pilih satu secara kondisional — https://tailwindcss.com/docs/styling-with-utility-classes

## 7. Aksesibilitas & responsive

- Lakukan: utamakan HTML semantik (`button`, `nav`, `main`, `table`, `label`). ARIA hanya untuk yang tidak bisa diwakili HTML ("No ARIA is better than bad ARIA") — https://www.w3.org/WAI/ARIA/apg/practices/read-me-first/
- Lakukan: semua aksi bisa dijalankan dengan keyboard, dan urutan Tab mengikuti urutan visual — https://www.w3.org/WAI/ARIA/apg/practices/keyboard-interface/
- Lakukan: fokus harus terlihat. Jangan `outline-none` tanpa pengganti, pakai `focus-visible:ring-2` — https://www.w3.org/WAI/WCAG22/Understanding/focus-visible.html
- Lakukan: modal pakai `<dialog>` + `showModal()` (fokus terkunci dan Esc ditangani browser) atau ikuti pola APG — https://developer.mozilla.org/en-US/docs/Web/HTML/Reference/Elements/dialog · https://www.w3.org/WAI/ARIA/apg/patterns/dialog-modal/
- Lakukan: kontras teks ≥ 4.5:1 (teks besar ≥ 3:1) — https://www.w3.org/WAI/WCAG22/Understanding/contrast-minimum.html. Garis pipa, border node, dan ikon status ≥ 3:1 — https://www.w3.org/WAI/WCAG22/Understanding/non-text-contrast.html
- Lakukan: status mesin (produksi/CIP/berhenti) ditampilkan dengan **teks atau ikon + warna**, jangan warna saja — https://www.w3.org/WAI/WCAG22/Understanding/use-of-color.html
- Lakukan: target sentuh minimal 24×24 px CSS (WCAG 2.5.8). Untuk operator tablet di lantai pabrik, pakai lebih besar (mis. `min-h-11`) — https://www.w3.org/WAI/WCAG22/Understanding/target-size-minimum.html
- Responsive: prioritas desain tablet (`md`/`lg`), tetapi class tetap ditulis mobile-first. Pakai `min-h-dvh`/`h-[70dvh]` untuk kanvas diagram. Tabel lebar dibungkus `overflow-x-auto` — https://tailwindcss.com/docs/responsive-design

## 8. Performa

- Lakukan: code splitting per route lewat `lazy` (bagian 3). Dari uji coba: entry 317 kB (100 kB gzip), React Flow terpisah 277 kB (94 kB gzip). Ukuran gzip langsung tercetak di output `vite build` — https://vite.dev/guide/build
- Lakukan: `memo` hanya kalau komponen sering re-render dengan props sama **dan** render-nya mahal. "If your code doesn't work without it, find the underlying problem" — https://react.dev/reference/react/memo. Pengecualian: custom node React Flow memang wajib `memo` (bagian 5).
- Lakukan: `useMemo` untuk perhitungan yang terbukti mahal (mis. menyusun Gantt dari ratusan batch) — https://react.dev/reference/react/useMemo
- Hindari: barrel file (bagian 2) — https://vite.dev/guide/performance
- Catatan: target build bawaan Vite 8 adalah Chrome/Edge 111+, Firefox 114+, Safari 16.4+. Pastikan browser tablet pabrik memenuhinya — https://vite.dev/guide/build
- React Compiler: stabil, tetapi butuh plugin Babel ekstra yang memperlambat build. Lewati untuk hackathon — https://react.dev/learn/react-compiler/introduction

## 9. Testing (Vitest + Testing Library)

```ts
// src/test/setup.ts (diuji) — tanpa `globals: true`, jadi cleanup dipanggil manual
import '@testing-library/jest-dom/vitest'
import { cleanup } from '@testing-library/react'
import { afterEach } from 'vitest'
afterEach(cleanup)
```
- Setup: blok `test` di `vite.config.ts` (bagian 1). Alias `@/` ikut terbaca di Vitest. Opsi Vite seperti `resolve` tetap di top-level, bukan di dalam `test` — https://vitest.dev/config/
- Cleanup: tanpa `globals: true`, panggil `cleanup` di `afterEach` — https://testing-library.com/docs/react-testing-library/setup. Matcher jest-dom diimpor dari `@testing-library/jest-dom/vitest` — https://github.com/testing-library/jest-dom
- Lakukan: query sesuai prioritas `getByRole` → `getByLabelText` → … → `getByTestId` (terakhir). Tes sebaiknya meniru cara pengguna memakai app — https://testing-library.com/docs/queries/about
- Lakukan: interaksi pakai `userEvent.setup()` lalu `await user.click(...)` — https://testing-library.com/docs/user-event/intro
- **Yang dites (prioritas hackathon):** (1) logika murni, seperti hitung jadwal, konflik CIP, dan format angka/tanggal; (2) action store Zustand; (3) alur kunci, mis. klik mesin → panel detail tampil, dan route `*` → 404; (4) custom node dirender di dalam `<ReactFlowProvider>` (diuji dan lulus).
- Hindari: menguji kanvas React Flow penuh di jsdom. Perlu mock `ResizeObserver`, `DOMMatrixReadOnly`, `offsetWidth/Height`, dan `getBBox`. React Flow menyarankan Playwright/Cypress untuk itu — https://reactflow.dev/learn/advanced-use/testing
- Hindari: snapshot test besar dan tes detail implementasi (state internal, nama class) — https://testing-library.com/docs/guiding-principles

## 10. ESLint flat config, Prettier, skrip

```js
// eslint.config.js (diuji, ESLint 10)
import js from '@eslint/js'
import prettier from 'eslint-config-prettier/flat'
import reactHooks from 'eslint-plugin-react-hooks'
import { reactRefresh } from 'eslint-plugin-react-refresh'
import { defineConfig, globalIgnores } from 'eslint/config'
import globals from 'globals'
import tseslint from 'typescript-eslint'

export default defineConfig([
  globalIgnores(['dist', 'src/lib/api/schema.d.ts']),
  { files: ['**/*.{ts,tsx}'],
    extends: [js.configs.recommended, tseslint.configs.recommended,
              reactHooks.configs.flat.recommended, reactRefresh.configs.vite()],
    languageOptions: { globals: globals.browser } },
  prettier, // terakhir: matikan aturan yang bentrok dengan Prettier
])
```
- Sumber: https://typescript-eslint.io/getting-started/ · https://eslint.org/docs/latest/use/configure/configuration-files · README `eslint-plugin-react-hooks` 7.1.1 (`configs.flat.recommended` sudah mencakup aturan React Compiler seperti `purity`, `refs`, `set-state-in-effect`) — https://react.dev/reference/eslint-plugin-react-hooks · https://github.com/ArnaudBarre/eslint-plugin-react-refresh · https://github.com/prettier/eslint-config-prettier
- Opsional: typed linting (`tseslint.configs.recommendedTypeChecked` + `parserOptions.projectService: true`). Lebih teliti, tetapi lebih lambat — https://typescript-eslint.io/getting-started/typed-linting
- Prettier: pin versi persis (`--save-exact`), tambahkan `.prettierignore` (`dist`, `schema.d.ts`), dan jalankan `prettier . --check` di CI — https://prettier.io/docs/install
- `.prettierrc` (diuji). Di Tailwind v4, `tailwindStylesheet` **wajib** agar urutan class sesuai token `@theme` — https://github.com/tailwindlabs/prettier-plugin-tailwindcss
  ```json
  { "semi": false, "singleQuote": true, "plugins": ["prettier-plugin-tailwindcss"],
    "tailwindStylesheet": "./src/styles/index.css", "tailwindFunctions": ["cn", "clsx", "cva"] }
  ```
- Skrip `package.json` (diuji):
  ```json
  "dev": "vite", "build": "tsc -b && vite build", "preview": "vite preview",
  "typecheck": "tsc -b", "lint": "eslint .", "format": "prettier . --write", "format:check": "prettier . --check",
  "test": "vitest", "test:run": "vitest run",
  "gen:api": "openapi-typescript http://localhost:8000/openapi.json -o src/lib/api/schema.d.ts",
  "check": "npm run typecheck && npm run lint && npm run format:check && npm run test:run"
  ```

## Belum terverifikasi / catatan terbuka

- Kapan typescript-eslint mendukung TS 7: belum ada tanggal. Prototipe backend native untuk TS 7.1 sedang dikerjakan — https://github.com/typescript-eslint/typescript-eslint/issues/10940
- openapi-typescript 7.13.0 mendeklarasikan peer `typescript ^5.x`. Dengan TS 6.0.3 instalasi dan generate berhasil, tetapi kompatibilitas resminya **belum terverifikasi**.
- `vite build` memunculkan peringatan `MODULE_LEVEL_DIRECTIVE` ("use no memo") dari `react-compiler-runtime`, yang dibawa `@xyflow/react`. Build tetap sukses. Dampaknya di runtime **belum terverifikasi**.
- Alat analisis bundle untuk Vite 8 (Rolldown): **belum terverifikasi**. Docs Vite tidak merekomendasikan alat tertentu.
- Bentuk objek `lazy: { Component: … }` di React Router 8 tidak tercantum di halaman route-object. Yang dipakai di sini bentuk fungsi (sudah diuji).
