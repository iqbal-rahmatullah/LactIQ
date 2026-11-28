import { useState } from 'react'
import { useLoaderData, useRevalidator, useRouteLoaderData } from 'react-router'
import {
  CalendarClock,
  CircleAlert,
  Droplets,
  ListOrdered,
  Minus,
  Plus,
  Power,
  RotateCcw,
  Save,
  ServerCrash,
  ShieldAlert,
  Sparkles,
  Truck,
  Undo2,
  Workflow,
  type LucideIcon,
} from 'lucide-react'
import { SETTINGS_DEFAULT, type RootData, type Settings } from '@/app/settings'
import { Banner, Button, ButtonLink, Card, Pill, Segmented } from '@/components/ui/primitives'
import { PageHeader } from '@/components/ui/PageHeader'
import { CATALOG } from '@/features/data-pabrik/editor/catalog'
import { api, errorText, type AssetBody } from '@/lib/api'
import { cn } from '@/lib/cn'
import { num } from '@/lib/format'
import { useToast } from '@/stores/toast'
import type { PlantData } from './loaders'

type Key = keyof Settings
type FieldDef = { key: Key; label: string; help: string; when?: (s: Settings) => boolean } & (
  | { type: 'number'; unit: string; step?: number; min?: number; max?: number }
  | { type: 'toggle' }
  | { type: 'choice'; options: { value: string; label: string }[] }
)
interface Section {
  id: string
  title: string
  sub: string
  icon: LucideIcon
  fields: FieldDef[]
}

const HISTORY_OR_FIXED = [
  { value: 'riwayat', label: 'Dari riwayat' },
  { value: 'tetap', label: 'Nilai tetap' },
]

const SECTIONS: Section[] = [
  {
    id: 'truk',
    title: 'Truk & lab',
    sub: 'Batas waktu tunggu truk susu dan perkiraan lama uji lab.',
    icon: Truck,
    fields: [
      {
        key: 'tolerance_time_min',
        type: 'number',
        unit: 'menit',
        step: 5,
        min: 15,
        max: 480,
        label: 'Toleransi waktu tunggu',
        help: 'Dihitung sejak truk tiba sampai mulai bongkar. Lewat batas ini susu berisiko ditolak.',
      },
      {
        key: 'threshold_tolerance_applied_pct',
        type: 'number',
        unit: '%',
        step: 5,
        min: 10,
        max: 100,
        label: 'Peringatan mulai di',
        help: 'Bar waktu tunggu berubah kuning saat sudah terpakai sebanyak ini dari toleransi.',
      },
      {
        key: 'late_tolerance_min',
        type: 'number',
        unit: 'menit',
        step: 5,
        min: 0,
        max: 240,
        label: 'Toleransi truk telat',
        help: 'Truk telat di bawah angka ini tidak memicu susun ulang jadwal.',
      },
      {
        key: 'truck_advance_max_min',
        type: 'number',
        unit: 'menit',
        step: 15,
        min: 0,
        max: 180,
        label: 'Batas truk dimajukan',
        help: 'Atur jam berangkat di Jadwal truk boleh memajukan truk ke bay yang kosong paling banyak sekian menit dari jadwal awal. 0 = hanya boleh dimundurkan.',
      },
      {
        key: 'lab_duration_mode',
        type: 'choice',
        options: HISTORY_OR_FIXED,
        label: 'Perkiraan lama uji lab',
        help: 'Dari riwayat = median uji sebelumnya per farm.',
      },
      {
        key: 'lab_duration_min',
        type: 'number',
        unit: 'menit',
        step: 5,
        min: 5,
        max: 180,
        label: 'Lama uji lab (tetap)',
        help: 'Dipakai kalau perkiraan memakai nilai tetap.',
        when: (s) => s.lab_duration_mode === 'tetap',
      },
      {
        key: 'eta_history_days',
        type: 'number',
        unit: 'hari',
        step: 5,
        min: 7,
        max: 180,
        label: 'Riwayat untuk ETA',
        help: 'Berapa hari kiriman terakhir yang dipakai untuk menebak jam tiba truk.',
      },
    ],
  },
  {
    id: 'tangki',
    title: 'Tangki & batas simpan',
    sub: 'Batas umur susu ada per tangki (dari master). Di sini ambang peringatan dan level minimum.',
    icon: Droplets,
    fields: [
      {
        key: 'holding_warn_pct',
        type: 'number',
        unit: '%',
        step: 5,
        min: 10,
        max: 100,
        label: 'Peringatan batas simpan',
        help: 'Tangki ditandai kuning saat umur susu mencapai persen ini dari batas simpannya.',
      },
      {
        key: 'min_level_pct',
        type: 'number',
        unit: '%',
        min: 0,
        max: 50,
        label: 'Level minimum operasi',
        help: 'Tangki tidak dikosongkan di bawah level ini selama produksi.',
      },
    ],
  },
  {
    id: 'ganti',
    title: 'Ganti produk & CIP',
    sub: 'Lama ganti produk di filler. Lama CIP ada per mesin (dari master); aturan di bawah menentukan kapan CIP wajib.',
    icon: Sparkles,
    fields: [
      {
        key: 'changeover_variant_min',
        type: 'number',
        unit: 'menit',
        step: 5,
        min: 0,
        max: 240,
        label: 'Ganti rasa',
        help: 'Dicek pertama. Kalau rasa berubah, ganti ukuran dan ganti kertas tidak dihitung lagi.',
      },
      {
        key: 'changeover_size_min',
        type: 'number',
        unit: 'menit',
        step: 5,
        min: 0,
        max: 240,
        label: 'Ganti ukuran kemasan',
        help: 'Dicek kedua. Rasa sama, ukuran beda (walau pasar juga beda).',
      },
      {
        key: 'changeover_paper_min',
        type: 'number',
        unit: 'menit',
        step: 5,
        min: 0,
        max: 240,
        label: 'Ganti kertas',
        help: 'Dicek ketiga. Rasa dan ukuran sama, pasar lokal/ekspor beda.',
      },
    ],
  },
  {
    id: 'berhenti',
    title: 'Mesin berhenti',
    sub: 'Perkiraan lama berhenti saat mesin atau pipa ditandai berhenti.',
    icon: Power,
    fields: [
      {
        key: 'downtime_estimate_mode',
        type: 'choice',
        options: HISTORY_OR_FIXED,
        label: 'Perkiraan lama berhenti',
        help: 'Dari riwayat = median kejadian dengan alasan yang sama di log pabrik.',
      },
      {
        key: 'downtime_default_min',
        type: 'number',
        unit: 'menit',
        step: 5,
        min: 5,
        max: 480,
        label: 'Lama berhenti bawaan',
        help: 'Dipakai kalau alasan itu belum punya riwayat (mis. pipa), atau perkiraan memakai nilai tetap.',
      },
    ],
  },
  {
    id: 'jadwal',
    title: 'Penjadwalan',
    sub: 'Cara mesin penjadwal menyusun dan merevisi jadwal.',
    icon: CalendarClock,
    fields: [
      {
        key: 'block_horizon_days',
        type: 'number',
        unit: 'hari',
        min: 1,
        max: 7,
        label: 'Panjang jadwal blok',
        help: 'Jadwal rinci disusun sejauh ini ke depan.',
      },
      {
        key: 'freeze_window_h',
        type: 'number',
        unit: 'jam',
        min: 0,
        max: 24,
        label: 'Jadwal dikunci',
        help: 'Jadwal sejauh ini dari sekarang tidak diubah saat susun ulang, supaya lapangan tidak kaget.',
      },
      {
        key: 'utilisation_target_pct',
        type: 'number',
        unit: '%',
        step: 5,
        min: 50,
        max: 100,
        label: 'Target pemakaian filler',
        help: 'Usulan di bawah target ditandai supaya dicek.',
      },
      {
        key: 'solver_max_seconds',
        type: 'number',
        unit: 'detik',
        step: 5,
        min: 5,
        max: 120,
        label: 'Batas waktu hitung',
        help: 'Mesin penjadwal berhenti mencari dan memakai hasil terbaik dalam waktu ini.',
      },
      {
        key: 'minimal_change',
        type: 'toggle',
        label: 'Ubah jadwal seminimal mungkin',
        help: 'Saat ada kejadian, usulan sebisa mungkin mempertahankan jadwal yang sudah jalan.',
      },
    ],
  },
]

const CIP_RULES: [title: string, text: string][] = [
  ['Rasa ke Full Cream', 'Cokelat atau stroberi ke Full Cream: CIP dulu di semua aset yang dilalui.'],
  ['Cokelat ↔ stroberi', 'Wajib CIP di aset yang dilalui kedua rasa.'],
  ['Akhir kampanye', 'Sterilizer dan aseptic tank dicuci di akhir setiap kampanye sebelum dipakai lagi.'],
  ['Tangki kosong', 'Tangki yang habis wajib CIP sebelum diisi lagi, walau produknya sama.'],
  ['Pemicu bersamaan', 'Satu kali CIP menutup beberapa pemicu; lamanya tidak dihitung dua kali.'],
]

const LABEL_OF_TYPE: Record<string, string> = Object.fromEntries(Object.values(CATALOG).map((k) => [k.type, k.label]))

/** Ringkas satu kolom master per jenis aset: [jenis, "14–18", jumlah, nilai terbesar]. */
function byType(assets: AssetBody[], key: 'holding_time_limit_hours' | 'cip_duration_minutes') {
  const groups = new Map<string, number[]>()
  for (const a of assets) {
    const v = a[key]
    if (v === null || v === undefined || !LABEL_OF_TYPE[a.asset_type]) continue
    groups.set(a.asset_type, [...(groups.get(a.asset_type) ?? []), v])
  }
  return [...groups].map(([type, vs]) => {
    const lo = Math.min(...vs)
    const hi = Math.max(...vs)
    return { label: LABEL_OF_TYPE[type], range: lo === hi ? num(lo) : `${num(lo)}–${num(hi)}`, n: vs.length, hi }
  })
}

function MasterBars({
  config,
  field,
  unit,
  title,
}: {
  config: PlantData['config']
  field: 'holding_time_limit_hours' | 'cip_duration_minutes'
  unit: string
  title: string
}) {
  if (!config) return <p className="text-xs font-semibold text-danger">Master mesin belum termuat dari server.</p>
  const rows = byType(config.assets, field).sort((a, b) => b.hi - a.hi)
  const top = Math.max(...rows.map((r) => r.hi))
  return (
    <div className="rounded-2xl bg-bg p-4">
      <div className="mb-3 flex flex-wrap items-center gap-2">
        <span className="text-[13px] font-extrabold">{title}</span>
        <Pill tone="brand">dari master</Pill>
        <ButtonLink to="/pengaturan" size="sm" variant="secondary" icon={Workflow} className="ml-auto">
          Ubah per mesin
        </ButtonLink>
      </div>
      <ul className="flex flex-col gap-2">
        {rows.map((r) => (
          <li key={r.label} className="grid grid-cols-[minmax(0,9rem)_1fr_auto] items-center gap-3 text-xs">
            <span className="font-bold">
              {r.label} <span className="font-medium text-muted">×{r.n}</span>
            </span>
            <span className="h-2.5 rounded-full bg-line">
              <span className="block h-full rounded-full bg-brand" style={{ width: `${(r.hi / top) * 100}%` }} />
            </span>
            <span className="font-extrabold whitespace-nowrap">
              {r.range} {unit}
            </span>
          </li>
        ))}
      </ul>
    </div>
  )
}

function Stepper({
  value,
  onChange,
  unit,
  step = 1,
  min = -Infinity,
  max = Infinity,
  label,
}: {
  value: number
  onChange: (v: number) => void
  unit: string
  step?: number
  min?: number
  max?: number
  label: string
}) {
  const clamp = (v: number) => Math.min(max, Math.max(min, Math.round(v * 10) / 10))
  return (
    <div className="inline-flex items-center gap-1 rounded-full bg-bg p-1 ring-1 ring-line">
      <button
        type="button"
        aria-label={`Kurangi ${label}`}
        disabled={value <= min}
        onClick={() => onChange(clamp(value - step))}
        className="grid size-9 cursor-pointer place-items-center rounded-full bg-white shadow-sm hover:text-brand disabled:opacity-40"
      >
        <Minus className="size-4" />
      </button>
      <label className="flex items-baseline gap-1 px-1">
        <input
          type="number"
          inputMode="decimal"
          aria-label={label}
          value={value}
          step={step}
          min={min}
          max={max}
          onChange={(e) => e.target.value !== '' && onChange(Number(e.target.value))}
          onBlur={() => onChange(clamp(value))}
          className="w-14 [appearance:textfield] bg-transparent text-right text-base font-extrabold outline-none [&::-webkit-inner-spin-button]:appearance-none"
        />
        <span className="text-xs font-bold text-muted">{unit}</span>
      </label>
      <button
        type="button"
        aria-label={`Tambah ${label}`}
        disabled={value >= max}
        onClick={() => onChange(clamp(value + step))}
        className="grid size-9 cursor-pointer place-items-center rounded-full bg-white shadow-sm hover:text-brand disabled:opacity-40"
      >
        <Plus className="size-4" />
      </button>
    </div>
  )
}

function Switch({ on, onChange, label }: { on: boolean; onChange: (v: boolean) => void; label: string }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={on}
      aria-label={label}
      onClick={() => onChange(!on)}
      className={cn('relative h-8 w-14 shrink-0 cursor-pointer rounded-full transition', on ? 'bg-brand' : 'bg-line')}
    >
      <span className={cn('absolute top-1 size-6 rounded-full bg-white shadow transition-all', on ? 'left-7' : 'left-1')} />
    </button>
  )
}

function TolerancePreview({ s }: { s: Settings }) {
  const warnAt = (s.tolerance_time_min * s.threshold_tolerance_applied_pct) / 100
  const total = s.tolerance_time_min * 1.25
  const w = (m: number) => `${(m / total) * 100}%`
  return (
    <div className="rounded-2xl bg-bg p-4">
      <div className="mb-3 flex items-center gap-2 text-[13px] font-extrabold">
        <ShieldAlert className="size-4 text-brand" aria-hidden />
        Pratinjau bar waktu tunggu di Penerimaan
      </div>
      <div className="flex h-4 overflow-hidden rounded-full">
        <span className="bg-ok-dot" style={{ width: w(warnAt) }} />
        <span className="bg-warn-dot" style={{ width: w(s.tolerance_time_min - warnAt) }} />
        <span className="flex-1 bg-danger" />
      </div>
      <div className="relative mt-1.5 h-9 text-[11px] font-bold">
        <span className="absolute left-0 text-muted">Tiba</span>
        <span className="absolute -translate-x-1/2 text-center text-warn" style={{ left: w(warnAt) }}>
          {Math.round(warnAt)} mnt
          <span className="block font-medium">mulai kuning</span>
        </span>
        <span className="absolute -translate-x-1/2 text-center text-danger" style={{ left: w(s.tolerance_time_min) }}>
          {s.tolerance_time_min} mnt
          <span className="block font-medium">batas</span>
        </span>
      </div>
    </div>
  )
}

function ChangeoverPreview({ s, config }: { s: Settings; config: PlantData['config'] }) {
  const steps: [string, string, number][] = [
    ['1', 'Rasa beda', s.changeover_variant_min],
    ['2', 'Rasa sama, ukuran beda', s.changeover_size_min],
    ['3', 'Rasa & ukuran sama, pasar beda', s.changeover_paper_min],
    ['4', 'Produk sama', 0],
  ]
  return (
    <div className="flex flex-col gap-4">
      <div className="rounded-2xl bg-bg p-4">
        <div className="mb-3 flex items-center gap-2 text-[13px] font-extrabold">
          <ListOrdered className="size-4 text-brand" aria-hidden />
          Urutan cek di filler: berhenti di yang pertama cocok
        </div>
        <ol className="grid gap-2 sm:grid-cols-4">
          {steps.map(([n, text, min]) => (
            <li key={n} className="flex items-center gap-2.5 rounded-xl bg-white p-3 ring-1 ring-line">
              <span className="grid size-7 shrink-0 place-items-center rounded-full bg-brand-soft text-xs font-extrabold text-brand">{n}</span>
              <span className="text-xs leading-snug">
                <span className="block font-bold">{text}</span>
                <span className="text-sm font-extrabold">{min} menit</span>
              </span>
            </li>
          ))}
        </ol>
      </div>
      <div className="rounded-2xl bg-bg p-4">
        <div className="mb-3 text-[13px] font-extrabold">Kapan CIP wajib (aturan mitra)</div>
        <ul className="grid gap-2 sm:grid-cols-2">
          {CIP_RULES.map(([title, text]) => (
            <li key={title} className="rounded-xl bg-white p-3 text-xs ring-1 ring-line">
              <span className="block font-extrabold">{title}</span>
              <span className="text-muted">{text}</span>
            </li>
          ))}
        </ul>
      </div>
      <MasterBars config={config} field="cip_duration_minutes" unit="menit" title="Lama CIP per mesin" />
    </div>
  )
}

function HoldingPreview({ config }: { config: PlantData['config'] }) {
  return <MasterBars config={config} field="holding_time_limit_hours" unit="jam" title="Batas simpan susu per tangki" />
}

function SchedulePreview() {
  return (
    <Banner tone="violet" icon={CircleAlert} title="Asumsi: panjang kampanye maksimal 8 jam">
      Mengikuti batas simpan aseptic tank di master. Batas jam jalan sterilizer sebelum CIP belum ada di data mitra, jadi dianggap sama (perlu konfirmasi
      mentor).
    </Banner>
  )
}

export function AturanPage() {
  const root = useRouteLoaderData('root') as RootData | undefined
  const { config, error: masterError } = useLoaderData() as PlantData
  const saved = root?.settings ?? SETTINGS_DEFAULT
  const revalidator = useRevalidator()
  const push = useToast((s) => s.push)
  const [draft, setDraft] = useState<Settings>(saved)
  const [busy, setBusy] = useState(false)
  const [sectionId, setSectionId] = useState(SECTIONS[0].id)
  const section = SECTIONS.find((x) => x.id === sectionId) ?? SECTIONS[0]
  const changed = (keys: Key[]) => keys.filter((k) => draft[k] !== saved[k]).length
  const dirty = changed(Object.keys(SETTINGS_DEFAULT) as Key[])
  const set = (k: Key, v: string | number | boolean) => setDraft((d) => ({ ...d, [k]: v }) as Settings)

  const save = async () => {
    setBusy(true)
    try {
      const { data, error } = await api.PUT('/api/settings', { body: draft })
      if (!data) return push(`Belum tersimpan: ${errorText(error)}`, 'danger')
      setDraft(data)
      await revalidator.revalidate()
      push(`${dirty} aturan disimpan. Susun jadwal berikutnya memakai nilai baru.`)
    } catch {
      push(`Belum tersimpan: ${errorText(null)}`, 'danger')
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="flex flex-col gap-5">
      <PageHeader
        title="Aturan & batas"
        sub="Angka yang dipakai mesin penjadwal. Tersimpan di server dan berlaku di susun jadwal berikutnya; jadwal yang sedang berlaku tidak berubah."
        actions={
          <>
            <Button variant="ghost" icon={RotateCcw} onClick={() => setDraft({ ...SETTINGS_DEFAULT })}>
              Nilai bawaan
            </Button>
            <Button variant="secondary" icon={Undo2} disabled={!dirty} onClick={() => setDraft(saved)}>
              Batalkan
            </Button>
            <Button icon={Save} disabled={!dirty || busy || !!root?.error} onClick={save}>
              Simpan{dirty ? ` (${dirty})` : ''}
            </Button>
          </>
        }
      />
      {(root?.error || masterError) && (
        <Banner tone="danger" icon={ServerCrash} title="Sebagian data belum termuat dari server">
          {root?.error ? `Aturan: ${root.error}. Yang tampil nilai bawaan dan belum bisa disimpan. ` : ''}
          {masterError ? `Master mesin: ${masterError}.` : ''}
        </Banner>
      )}

      <div className="grid gap-5 lg:grid-cols-[260px_1fr]">
        <nav aria-label="Kelompok aturan" className="-mx-1 flex gap-2 overflow-x-auto px-1 pb-1 lg:mx-0 lg:flex-col lg:overflow-visible lg:p-0">
          {SECTIONS.map((x) => {
            const Icon = x.icon
            const n = changed(x.fields.map((f) => f.key))
            const on = x.id === section.id
            return (
              <button
                key={x.id}
                type="button"
                aria-current={on ? 'true' : undefined}
                onClick={() => setSectionId(x.id)}
                className={cn(
                  'flex shrink-0 cursor-pointer items-center gap-3 rounded-2xl px-3.5 py-3 text-left ring-1 transition',
                  on ? 'bg-white shadow-card ring-brand' : 'bg-white/60 ring-line hover:bg-white',
                )}
              >
                <span className={cn('grid size-9 shrink-0 place-items-center rounded-xl', on ? 'bg-brand text-white' : 'bg-brand-soft text-brand')}>
                  <Icon className="size-[18px]" aria-hidden />
                </span>
                <span className="text-[13px] font-extrabold whitespace-nowrap">{x.title}</span>
                {n > 0 && (
                  <Pill tone="warn" className="ml-auto">
                    {n} diubah
                  </Pill>
                )}
              </button>
            )
          })}
        </nav>

        <Card className="flex flex-col gap-4">
          <div>
            <h2 className="text-lg font-extrabold">{section.title}</h2>
            <p className="text-[13px] text-muted">{section.sub}</p>
          </div>
          {section.id === 'truk' && <TolerancePreview s={draft} />}
          {section.id === 'tangki' && <HoldingPreview config={config} />}
          {section.id === 'ganti' && <ChangeoverPreview s={draft} config={config} />}
          {section.id === 'jadwal' && <SchedulePreview />}
          <ul className="flex flex-col divide-y divide-line">
            {section.fields
              .filter((f) => !f.when || f.when(draft))
              .map((f) => {
                const isChanged = draft[f.key] !== saved[f.key]
                return (
                  <li key={f.key} className="flex flex-col gap-3 py-4 first:pt-1 sm:flex-row sm:items-center sm:justify-between">
                    <div className="min-w-0">
                      <div className="flex items-center gap-2 text-sm font-extrabold">
                        {f.label}
                        {isChanged && <span className="size-2 rounded-full bg-warn-dot" title="Belum disimpan" />}
                      </div>
                      <p className="mt-0.5 max-w-xl text-xs leading-relaxed text-muted">{f.help}</p>
                    </div>
                    {f.type === 'number' && (
                      <Stepper
                        label={f.label}
                        value={draft[f.key] as number}
                        onChange={(v) => set(f.key, v)}
                        unit={f.unit}
                        step={f.step}
                        min={f.min}
                        max={f.max}
                      />
                    )}
                    {f.type === 'toggle' && <Switch label={f.label} on={draft[f.key] as boolean} onChange={(v) => set(f.key, v)} />}
                    {f.type === 'choice' && <Segmented label={f.label} value={draft[f.key] as string} onChange={(v) => set(f.key, v)} options={f.options} />}
                  </li>
                )
              })}
          </ul>
        </Card>
      </div>
    </div>
  )
}
