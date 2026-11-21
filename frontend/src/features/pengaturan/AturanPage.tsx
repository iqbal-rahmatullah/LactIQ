import { useState } from 'react'
import { CalendarClock, Droplets, Minus, Plus, RotateCcw, Save, ShieldAlert, Sparkles, Thermometer, Truck, Undo2, type LucideIcon } from 'lucide-react'
import { Button, Card, Pill, Segmented } from '@/components/ui/primitives'
import { PageHeader } from '@/components/ui/PageHeader'
import { cn } from '@/lib/cn'
import { SETTINGS_DEFAULT, useSettings, type Settings } from '@/stores/settings'
import { useToast } from '@/stores/toast'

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
  note?: string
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
    title: 'Tangki & holding',
    sub: 'Batas umur susu di tangki dan level minimum.',
    icon: Droplets,
    fields: [
      {
        key: 'holding_limit_h',
        type: 'number',
        unit: 'jam',
        min: 1,
        max: 72,
        label: 'Batas holding bawaan',
        help: 'Umur maksimal susu di tangki. Bisa dibedakan per tangki di Mesin & pipa. Mengisi ulang tidak mereset umur susu lama.',
      },
      {
        key: 'holding_warn_pct',
        type: 'number',
        unit: '%',
        step: 5,
        min: 10,
        max: 100,
        label: 'Peringatan holding',
        help: 'Tangki ditandai kuning saat umur susu mencapai persen ini dari batas.',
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
    id: 'cip',
    title: 'CIP & ganti produk',
    sub: 'Lama pembersihan dan pergantian di filler.',
    icon: Sparkles,
    note: 'Angka contoh. Dataset belum mengisi durasinya, nanti diganti nilai final.',
    fields: [
      {
        key: 'cip_flavour_min',
        type: 'number',
        unit: 'menit',
        step: 5,
        min: 0,
        max: 300,
        label: 'CIP rasa → Full Cream',
        help: 'Cokelat atau stroberi ke Full Cream wajib CIP dulu.',
      },
      {
        key: 'cip_ch_st_min',
        type: 'number',
        unit: 'menit',
        step: 5,
        min: 0,
        max: 300,
        label: 'CIP cokelat ↔ stroberi',
        help: 'Wajib di setiap aset yang dilalui kedua rasa.',
      },
      {
        key: 'cip_end_production_min',
        type: 'number',
        unit: 'menit',
        step: 5,
        min: 0,
        max: 300,
        label: 'CIP akhir produksi',
        help: 'Setelah produksi selesai.',
      },
      { key: 'cip_empty_min', type: 'number', unit: 'menit', step: 5, min: 0, max: 300, label: 'CIP tangki kosong', help: 'Setelah volume simpan habis.' },
      {
        key: 'cip_dedup',
        type: 'toggle',
        label: 'Gabungkan CIP yang bersamaan',
        help: 'Kalau beberapa pemicu jatuh di siklus yang sama, cukup satu kali CIP.',
      },
      {
        key: 'changeover_variant_min',
        type: 'number',
        unit: 'menit',
        step: 5,
        min: 0,
        max: 240,
        label: 'Ganti rasa',
        help: 'Prioritas 1. Mengalahkan ganti ukuran dan ganti kertas.',
      },
      {
        key: 'changeover_size_min',
        type: 'number',
        unit: 'menit',
        step: 5,
        min: 0,
        max: 240,
        label: 'Ganti ukuran kemasan',
        help: 'Prioritas 2. Rasa sama, ukuran beda (walau pasar beda).',
      },
      {
        key: 'changeover_paper_min',
        type: 'number',
        unit: 'menit',
        step: 5,
        min: 0,
        max: 240,
        label: 'Ganti kertas',
        help: 'Prioritas 3. Rasa dan ukuran sama, pasar lokal/ekspor beda.',
      },
    ],
  },
  {
    id: 'berhenti',
    title: 'Mesin berhenti & sensor',
    sub: 'Perkiraan lama berhenti dan ambang peringatan kerak.',
    icon: Thermometer,
    fields: [
      {
        key: 'downtime_estimate_mode',
        type: 'choice',
        options: HISTORY_OR_FIXED,
        label: 'Perkiraan lama berhenti',
        help: 'Dari riwayat = median kejadian dengan alasan yang sama.',
      },
      {
        key: 'downtime_default_min',
        type: 'number',
        unit: 'menit',
        step: 5,
        min: 5,
        max: 480,
        label: 'Lama berhenti bawaan',
        help: 'Dipakai kalau belum ada riwayat, atau perkiraan memakai nilai tetap.',
      },
      {
        key: 'sensor_setpoint_c',
        type: 'number',
        unit: '°C',
        step: 0.5,
        min: 100,
        max: 150,
        label: 'Setpoint suhu sterilizer',
        help: 'Suhu normal yang dijaga.',
      },
      {
        key: 'sensor_lower_limit_c',
        type: 'number',
        unit: '°C',
        step: 0.5,
        min: 100,
        max: 150,
        label: 'Batas bawah suhu',
        help: 'Di bawah ini produk harus ditahan QA.',
      },
      {
        key: 'sensor_below_min',
        type: 'number',
        unit: 'menit',
        step: 5,
        min: 1,
        max: 60,
        label: 'Lama di bawah batas',
        help: 'Peringatan kerak muncul kalau suhu di bawah batas selama ini.',
      },
      {
        key: 'sensor_field_confirm',
        type: 'toggle',
        label: 'Wajib konfirmasi lapangan',
        help: 'Peringatan sensor baru mengubah jadwal setelah dicek operator.',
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

function SensorPreview({ s }: { s: Settings }) {
  const lo = s.sensor_lower_limit_c - 2
  const hi = s.sensor_setpoint_c + 2
  const at = (c: number) => `${((c - lo) / (hi - lo)) * 100}%`
  const bad = s.sensor_lower_limit_c >= s.sensor_setpoint_c
  return (
    <div className="rounded-2xl bg-bg p-4">
      <div className="mb-3 flex items-center gap-2 text-[13px] font-extrabold">
        <Thermometer className="size-4 text-brand" aria-hidden />
        Pratinjau ambang suhu
      </div>
      <div className="relative h-4 rounded-full bg-gradient-to-r from-danger via-warn-dot to-ok-dot">
        {[
          [s.sensor_lower_limit_c, 'batas bawah', 'text-danger'],
          [s.sensor_setpoint_c, 'setpoint', 'text-ok'],
        ].map(([c, l, cls]) => (
          <span key={l} className="absolute top-1/2 h-6 w-1 -translate-x-1/2 -translate-y-1/2 rounded-full bg-ink" style={{ left: at(Number(c)) }}>
            <span className={cn('absolute top-7 left-1/2 -translate-x-1/2 text-center text-[11px] font-bold whitespace-nowrap', cls)}>
              {String(c).replace('.', ',')} °C
              <span className="block font-medium text-muted">{l}</span>
            </span>
          </span>
        ))}
      </div>
      <div className="h-10" />
      {bad && <p className="text-xs font-semibold text-danger">Batas bawah harus lebih rendah dari setpoint.</p>}
    </div>
  )
}

const PREVIEW: Record<string, (p: { s: Settings }) => React.JSX.Element> = { truk: TolerancePreview, berhenti: SensorPreview }

export function AturanPage() {
  const saved = useSettings()
  const save = useSettings((s) => s.save)
  const push = useToast((s) => s.push)
  const pick = (src: Settings) => Object.fromEntries(Object.keys(SETTINGS_DEFAULT).map((k) => [k, src[k as Key]])) as Settings
  const [draft, setDraft] = useState<Settings>(() => pick(saved))
  const [sectionId, setSectionId] = useState(SECTIONS[0].id)
  const section = SECTIONS.find((x) => x.id === sectionId) ?? SECTIONS[0]
  const changed = (keys: Key[]) => keys.filter((k) => draft[k] !== saved[k]).length
  const dirty = changed(Object.keys(SETTINGS_DEFAULT) as Key[])
  const set = (k: Key, v: string | number | boolean) => setDraft((d) => ({ ...d, [k]: v }) as Settings)
  const Preview = PREVIEW[section.id]

  return (
    <div className="flex flex-col gap-5">
      <PageHeader
        title="Aturan & batas"
        sub="Angka yang dipakai mesin penjadwal. Setelah disimpan, langsung berlaku di semua halaman."
        actions={
          <>
            <Button variant="ghost" icon={RotateCcw} onClick={() => setDraft({ ...SETTINGS_DEFAULT })}>
              Nilai bawaan
            </Button>
            <Button variant="secondary" icon={Undo2} disabled={!dirty} onClick={() => setDraft(pick(saved))}>
              Batalkan
            </Button>
            <Button
              icon={Save}
              disabled={!dirty || draft.sensor_lower_limit_c >= draft.sensor_setpoint_c}
              onClick={() => {
                save(draft)
                push(`${dirty} aturan disimpan. Jadwal berikutnya memakai nilai baru.`)
              }}
            >
              Simpan{dirty ? ` (${dirty})` : ''}
            </Button>
          </>
        }
      />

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
            {section.note && (
              <Pill tone="violet" className="mt-2">
                {section.note}
              </Pill>
            )}
          </div>
          {Preview && <Preview s={draft} />}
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
