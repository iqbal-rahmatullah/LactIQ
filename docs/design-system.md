# Design system

Sumber desain: deck Pen `bootcamp2/Deck_Gambaran_Proyek.pen` (alur E2E di kolom x=20000). Token di `frontend/src/styles/index.css`.

## Warna (token)

| Token | Nilai | Dipakai untuk |
|---|---|---|
| `bg` / `card` | #F3F6FC / #FFFFFF | latar halaman / kartu |
| `ink` / `muted` / `line` | #1B2240 / #6B7393 / #E3EAF6 | teks / teks sekunder / garis |
| `brand` (+ `-soft`) | #1464FA | aksi utama, terpilih |
| `ok` / `warn` / `danger` / `idle` | hijau / oranye / merah / abu | jalan / menunggu / berhenti / diam-CIP |
| `pipe-milk` · `pipe-cream` · `pipe-premix` · `pipe-mix` · `pipe-idle` | biru · oranye · ungu · merah muda · abu | jenis aliran di pipa |

Font: Plus Jakarta Sans (variable, dipasang lokal lewat @fontsource; tidak memanggil Google Fonts).

## Status (satu sumber: `components/ui/tone.ts`)

| Status | Warna | Arti untuk pengguna |
|---|---|---|
| Jalan | hijau | mesin bekerja normal |
| Menunggu | oranye | siap tapi menunggu (mis. AT dipakai filler lain) |
| Berhenti | merah, berkedip pelan | rusak/macet; rute lewat mesin ini ditutup |
| Diam / CIP | abu | tidak dipakai / sedang dibersihkan |

## Visual mesin

- Ilustrasi mesin ada di `frontend/public/machines/` (truk, bay, degasser, tangki 0/35/65/95%, aseptic, thermizer, separator, sterilizer, filler, karton). Sumbernya komponen vektor di deck Pen.
- **Tampilan utama = peta aliran** (seluruh pabrik: 4 tahap, mesin + pipa). Lacak order adalah filter yang menyorot rutenya.
- Pipa = casing abu + inti berwarna sesuai jenis aliran; garis putih bergerak saat mengalir; tanda X merah saat berhenti.
- Mesin berhenti: bingkai merah + label "Berhenti". Mesin terpilih: bingkai biru.
- Header pipa: wajik kecil dengan ikon percabangan. Grup aset: kotak bergaris putus-putus berisi anggotanya.
- Indikator di mesin, bukan halaman terpisah: termometer berkedip = peringatan sensor; tombol Datang merah = truk lewat ETA.
- Pipa tidak boleh menumpuk/menembus mesin (router di `features/plant/routing.ts`).

## Komponen dasar

`Button`, `ButtonLink`, `Card`, `CardTitle`, `Pill`, `Dot`, `Kpi`, `Progress`, `Field`, `Segmented`, `ChoiceChips`, `ReasonChips` (pilihan + isian "Lainnya"), `Banner`, `MachineImg`, `Dialog`, `Stepper`, `PageHeader`, `Toaster`, `Gantt`, `LineChart`, `ExcelUpload`, `AiSummary` (ringkasan otomatis usulan).

## Pola interaksi

- **Usulan dan sensor = dialog**, terbuka otomatis setelah kejadian disimpan (`ProposalDialog`, `SensorDialog` di `AppShell`). Tombol aksi selalu di footer dialog.
- **Bar aksi menempel di bawah** untuk keputusan halaman (contoh: draf/usulan jadwal blok) supaya tidak perlu scroll.
- **Teks tidak dipotong (…)**; pakai scroll horizontal, ikon + legenda, atau baris kedua.
- Loading bar biru tipis di atas saat pindah halaman dan setiap aksi.

## Tulisan

- Bahasa Indonesia sederhana, kalimat pendek. Contoh: "FL-05 berhenti. Sisa ORD-06 dipindah ke FL-06." bukan "Line FL-05 downtime, reallocation ke FL-06".
- Angka pakai format Indonesia: 25.000 L, 10.30, 62%.
- Setiap usulan disertai **Ringkasan otomatis + Saran** dan "Kenapa begini".
