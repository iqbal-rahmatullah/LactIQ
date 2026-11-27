import { useState } from 'react'
import { useLoaderData, useNavigate, useRevalidator } from 'react-router'
import type { LucideIcon } from 'lucide-react'
import { ArrowRight, CalendarClock, CalendarDays, CircleCheck, History, ListTree, Milk, Plus, ShieldQuestion, Trash2, TrendingDown, TriangleAlert, Truck as TruckIcon } from 'lucide-react'
import { Banner, Button, ButtonLink, Card, CardTitle, Pill, Segmented } from '@/components/ui/primitives'
import { PageHeader } from '@/components/ui/PageHeader'
import { api, errorText, type MilkCheck, type Reduction } from '@/lib/api'
import { cn } from '@/lib/cn'
import { liter, num, pack, wibInput, wibIso } from '@/lib/format'
import { WEEKS, weekRange } from '@/lib/weeks'
import { clockLabel, useClock } from '@/stores/clock'
import { useMilkAlert } from '@/stores/milkAlert'
import type { components } from '@/types/api'
import type { KecukupanData } from './loaders'
import { MilkSummary } from './MilkSummary'

type Choice = 'tambah_truk' | 'mundur' | 'kurangi'
type Result = components['schemas']['DecisionResult']
interface Row {
  farm_id: string
  local: string
}
const FARMS = ['FARM-01', 'FARM-02', 'FARM-03']
const share = (p: number) => `${(p * 100).toLocaleString('id-ID', { maximumFractionDigits: 1 })}%`

function ReductionTable({ rows }: { rows: Reduction[] }) {
  return (
    <div className="overflow-x-auto">
      <table className="w-full min-w-[440px] text-left text-[13px]">
        <thead className="text-xs text-muted">
          <tr>
            {['SKU', 'Target', 'Jadi', 'Dikurangi'].map((h) => (
              <th key={h} className="px-3 py-1.5 font-bold">
                {h}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r.sku_id} className="border-t border-line">
              <td className="px-3 py-1.5 font-bold">{r.sku_id}</td>
              <td className="px-3 py-1.5">{num(r.dari)}</td>
              <td className="px-3 py-1.5 font-bold">{num(r.jadi)}</td>
              <td className="px-3 py-1.5 text-danger">−{num(r.kurang)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

function Causes({ cek }: { cek: MilkCheck }) {
  const sign = (l: number) => `${l >= 0 ? '+' : '−'}${liter(Math.abs(l))}`
  return (
    <Card>
      <CardTitle
        icon={ListTree}
        title="Kenapa berubah sejak awal minggu"
        sub="Rencana awal = jadwal truk dan target yang diunggah. Setiap tombol truk dan keputusan PPIC mengubah neraca."
        right={
          <ButtonLink to={`/penerimaan/jadwal-truk?mulai=${cek.week_start_sunday}`} variant="secondary" size="sm" icon={CalendarDays}>
            Daftar truk minggu ini
          </ButtonLink>
        }
      />
      <ul className="flex flex-col gap-2">
        <li className="flex flex-wrap items-center justify-between gap-2 rounded-2xl bg-bg p-3 text-[13px]">
          <span className="font-bold">Rencana awal</span>
          <span className="font-extrabold">{cek.rencana_awal_selisih_l >= 0 ? `Lebih ${liter(cek.rencana_awal_selisih_l)}` : `Kurang ${liter(-cek.rencana_awal_selisih_l)}`}</span>
        </li>
        {cek.penyebab.map((p) => (
          <li key={p.jenis} className="rounded-2xl bg-bg p-3 text-[13px]">
            <details>
              <summary className={cn('flex flex-wrap items-center justify-between gap-2', p.truk.length ? 'cursor-pointer' : 'list-none')}>
                <span className="font-bold">
                  {p.label}
                  {p.truk.length > 0 && <span className="font-semibold text-muted"> · {num(p.truk.length)} truk</span>}
                </span>
                <span className={cn('font-extrabold', p.liter >= 0 ? 'text-ok' : 'text-danger')}>{sign(p.liter)}</span>
              </summary>
              {p.truk.length > 0 && (
                <span className="mt-2 flex flex-wrap gap-1.5">
                  {p.truk.map((id) => (
                    <Pill key={id} tone="idle">
                      {id}
                    </Pill>
                  ))}
                </span>
              )}
            </details>
          </li>
        ))}
        {cek.penyebab.length === 0 && <li className="px-3 text-[13px] text-muted">Belum ada perubahan sejak rencana awal.</li>}
        <li className={cn('flex flex-wrap items-center justify-between gap-2 rounded-2xl p-3 text-[13px]', cek.cukup ? 'bg-ok-soft text-ok' : 'bg-danger-soft text-danger')}>
          <span className="font-bold">Sekarang</span>
          <span className="font-extrabold">{cek.cukup ? `Lebih ${liter(cek.selisih_l)}` : `Kurang ${liter(-cek.selisih_l)}`}</span>
        </li>
      </ul>
    </Card>
  )
}

function Options({ minggu, cek, reduction, usulan, nextReady, onSaved }: Omit<KecukupanData, 'error' | 'cek'> & { cek: MilkCheck; onSaved: (r: Result) => void }) {
  const now = useClock((s) => s.iso)
  const [choice, setChoice] = useState<Choice | null>(null)
  const [rows, setRows] = useState<Row[]>(() => usulan.map((t) => ({ farm_id: t.farm_id, local: wibInput(t.planned_departure_time) })))
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const cut = reduction.reduce((a, r) => a + r.kurang, 0)
  const total = reduction.reduce((a, r) => a + r.dari, 0)
  const trucks = cek.diterima_truk + cek.akan_datang_truk
  const perTruck = trucks ? (cek.diterima_l + cek.akan_datang_l) / trucks : 27_500
  const edit = (i: number, p: Partial<Row>) => setRows((rs) => rs.map((r, j) => (j === i ? { ...r, ...p } : r)))

  const options: { value: Choice; title: string; impact: string; sub: string; icon: LucideIcon; disabled?: string }[] = [
    {
      value: 'tambah_truk',
      title: 'Minta pasokan susu',
      impact: `+${num(rows.length)} truk ≈ +${liter(rows.length * perTruck)}`,
      sub: 'Truk tambahan di jam ETA paling sepi. Farm dan jam bisa diubah; PPIC mengonfirmasi ke farm.',
      icon: TruckIcon,
    },
    {
      value: 'mundur',
      title: 'Mundurkan order ke minggu depan',
      impact: `−${pack(cut)} minggu ${minggu} → +${pack(cut)} minggu ${minggu + 1}`,
      sub: 'Potongan rata (% sama tiap SKU) ditambahkan ke target minggu depan.',
      icon: CalendarClock,
      disabled: nextReady ? undefined : `Unggah target minggu ${minggu + 1} dulu di Plan mingguan.`,
    },
    {
      value: 'kurangi',
      title: 'Kurangi target',
      impact: `−${pack(cut)} (${share(total ? cut / total : 0)} target) tidak diproduksi`,
      sub: 'Potongan rata (% sama tiap SKU), tidak dipindah ke minggu lain.',
      icon: TrendingDown,
    },
  ]
  const picked = options.find((o) => o.value === choice)

  async function save() {
    if (!choice) return
    setSaving(true)
    setError(null)
    const truk = choice === 'tambah_truk' ? rows.map((r) => ({ farm_id: r.farm_id, planned_departure_time: wibIso(r.local) })) : []
    const r = await api
      .POST('/api/weekly-targets/{week}/shortage-decision', {
        params: { path: { week: minggu }, query: { sekarang: now } },
        body: { pilihan: choice, truk },
      })
      .catch(() => null)
    setSaving(false)
    if (!r?.data) return setError(errorText(r?.error))
    onSaved(r.data)
  }

  return (
    <>
      <Card>
        <CardTitle icon={ShieldQuestion} title="Pilih cara menutup kekurangan" sub="Angka dampak dihitung LactIQ. Pilih satu, lalu simpan; neraca langsung dihitung ulang." />
        <div className="grid gap-3 lg:grid-cols-3" role="radiogroup" aria-label="Cara menutup kekurangan susu">
          {options.map((o) => {
            const Icon = o.icon
            const on = choice === o.value
            return (
              <button
                key={o.value}
                type="button"
                role="radio"
                aria-checked={on}
                disabled={Boolean(o.disabled)}
                onClick={() => setChoice(o.value)}
                className={cn(
                  'flex cursor-pointer flex-col items-start gap-2 rounded-3xl p-4 text-left ring-2 transition disabled:cursor-not-allowed disabled:opacity-60',
                  on ? 'bg-brand-soft ring-brand' : 'bg-white ring-line hover:ring-brand/40',
                )}
              >
                <span className="flex items-center gap-2">
                  <Icon className={cn('size-5 shrink-0', on ? 'text-brand' : 'text-muted')} aria-hidden />
                  <span className="text-sm font-extrabold">{o.title}</span>
                </span>
                <span className={cn('rounded-lg px-2 py-1 text-[13px] font-extrabold', on ? 'bg-white text-brand' : 'bg-bg')}>{o.impact}</span>
                <span className="text-xs text-muted">{o.disabled ?? o.sub}</span>
              </button>
            )
          })}
        </div>
        {(choice === 'mundur' || choice === 'kurangi') && (
          <div className="mt-4">
            <ReductionTable rows={reduction} />
            <p className="mt-2 text-xs text-muted">
              Total −{pack(cut)} dari {num(reduction.length)} SKU
              {choice === 'mundur' ? `, ditambahkan ke target minggu ${minggu + 1} (terlihat sebagai "hasil mundur").` : '.'}
            </p>
          </div>
        )}
        {choice === 'tambah_truk' && (
          <div className="mt-4 flex flex-col gap-2">
            {rows.map((r, i) => (
              <div key={i} className="flex flex-wrap items-center gap-2 rounded-2xl bg-bg p-2.5">
                <span className="w-6 text-center text-xs font-extrabold text-muted">{i + 1}</span>
                <select
                  value={r.farm_id}
                  onChange={(e) => edit(i, { farm_id: e.target.value })}
                  aria-label={`Farm truk ${i + 1}`}
                  className="h-9 cursor-pointer rounded-xl bg-white px-2 text-[13px] font-semibold ring-1 ring-line outline-none focus:ring-2 focus:ring-brand"
                >
                  {FARMS.map((f) => (
                    <option key={f}>{f}</option>
                  ))}
                </select>
                <input
                  type="datetime-local"
                  value={r.local}
                  onChange={(e) => edit(i, { local: e.target.value })}
                  aria-label={`Rencana berangkat truk ${i + 1} (WIB)`}
                  className="h-9 min-w-0 flex-1 rounded-xl bg-white px-2 text-[13px] font-semibold ring-1 ring-line outline-none focus:ring-2 focus:ring-brand"
                />
                <button
                  type="button"
                  onClick={() => setRows((rs) => rs.filter((_, j) => j !== i))}
                  aria-label={`Hapus truk ${i + 1}`}
                  className="grid size-9 cursor-pointer place-items-center rounded-xl bg-white text-muted ring-1 ring-line hover:text-danger"
                >
                  <Trash2 className="size-4" />
                </button>
              </div>
            ))}
            <span className="flex flex-wrap items-center gap-3">
              <Button
                size="sm"
                variant="secondary"
                icon={Plus}
                onClick={() => setRows((rs) => [...rs, rs.length ? { ...rs[rs.length - 1] } : { farm_id: FARMS[0], local: wibInput(`${cek.week_start_sunday}T00:00:00Z`) }])}
              >
                Tambah truk
              </Button>
              <span className="text-xs text-muted">Rencana berangkat dalam WIB. Truk tambahan masuk Jadwal truk dan memakai 10 tombol yang sama.</span>
            </span>
          </div>
        )}
        {error && (
          <p className="mt-4 flex items-start gap-2 rounded-2xl bg-danger-soft p-3.5 text-[13px] font-semibold text-danger">
            <TriangleAlert className="mt-0.5 size-4 shrink-0" aria-hidden />
            {error}
          </p>
        )}
      </Card>
      <div className="sticky bottom-[84px] z-20 flex flex-wrap items-center gap-3 rounded-3xl bg-white p-3.5 shadow-card ring-1 ring-line lg:bottom-4">
        <span className="min-w-48 flex-1 text-[13px]">
          {picked ? (
            <>
              <b>{picked.title}</b> · {picked.impact}
            </>
          ) : (
            <span className="text-muted">Belum ada pilihan. Susu minggu {minggu} kurang {liter(-cek.selisih_l)}.</span>
          )}
        </span>
        <Button icon={CircleCheck} disabled={!choice || saving || (choice === 'tambah_truk' && !rows.length)} onClick={save}>
          {saving ? 'Menyimpan…' : 'Simpan keputusan'}
        </Button>
      </div>
    </>
  )
}

function Saved({ minggu, result }: { minggu: number; result: Result }) {
  const cut = result.pengurangan.reduce((a, r) => a + r.kurang, 0)
  const what =
    result.pilihan === 'tambah_truk'
      ? `${num(result.truk_baru.length)} truk tambahan masuk Jadwal truk: ${result.truk_baru.join(', ')}.`
      : result.pilihan === 'mundur'
        ? `${pack(cut)} dipindah ke minggu ${minggu + 1}.`
        : `Target dikurangi ${pack(cut)}.`
  return (
    <Banner
      tone={result.cek.cukup ? 'ok' : 'warn'}
      icon={CircleCheck}
      title={`Keputusan tersimpan · susu minggu ${minggu} ${result.cek.cukup ? 'sekarang cukup' : `masih kurang ${liter(-result.cek.selisih_l)}`}`}
      actions={
        result.pilihan === 'mundur' ? (
          <ButtonLink to={`?minggu=${minggu + 1}`} variant="secondary" size="sm" icon={ArrowRight}>
            Lihat minggu {minggu + 1}
          </ButtonLink>
        ) : undefined
      }
    >
      {what}
    </Banner>
  )
}

export function KecukupanSusuPage() {
  const data = useLoaderData() as KecukupanData
  const { minggu, cek, error } = data
  const navigate = useNavigate()
  const { revalidate } = useRevalidator()
  const now = useClock((s) => s.iso)
  const [result, setResult] = useState<{ minggu: number; r: Result } | null>(null)
  const onSaved = (r: Result) => {
    setResult({ minggu, r })
    void revalidate()
    void useMilkAlert.getState().refresh()
  }
  const m = cek?.mundur_dari

  return (
    <div className="flex flex-col gap-5">
      <PageHeader
        title="Kecukupan susu"
        sub={`Minggu ${minggu} · ${weekRange(minggu)} 2026 (Minggu 06.00 – Minggu 06.00) · ${clockLabel(now)} (jam demo)`}
        actions={
          <>
            {cek && (
              <Pill tone={cek.cukup ? 'ok' : 'danger'} className="px-3 py-2 text-[13px]">
                {cek.cukup ? `Cukup · lebih ${liter(cek.selisih_l)}` : `Kurang ±${liter(-cek.selisih_l)}`}
              </Pill>
            )}
            <div className="max-w-full overflow-x-auto">
              <Segmented label="Pilih minggu" value={String(minggu)} onChange={(v) => navigate(`?minggu=${v}`)} options={WEEKS.map((w) => ({ value: w, label: `Minggu ${w}` }))} />
            </div>
          </>
        }
      />
      {error && (
        <Card className="flex items-start gap-3 bg-danger-soft text-danger">
          <TriangleAlert className="mt-0.5 size-5 shrink-0" aria-hidden />
          <p className="text-sm font-semibold">Neraca belum bisa dimuat: {error}. Pastikan backend LactIQ berjalan.</p>
        </Card>
      )}
      {!error && !cek && (
        <Card className="flex flex-wrap items-center gap-3">
          <CalendarDays className="size-5 shrink-0 text-brand" aria-hidden />
          <p className="flex-1 text-sm font-semibold">Target minggu {minggu} belum diunggah, jadi kebutuhan susu belum bisa dihitung.</p>
          <ButtonLink to={`/rencana/plan?minggu=${minggu}`} icon={ArrowRight}>
            Unggah di Plan mingguan
          </ButtonLink>
        </Card>
      )}
      {result?.minggu === minggu && <Saved minggu={minggu} result={result.r} />}
      {m && (
        <Banner
          tone="warn"
          icon={History}
          title={`Termasuk ${pack(m.packs)} hasil mundur dari minggu ${m.minggu}`}
          actions={
            <ButtonLink to={`?minggu=${m.minggu}`} variant="secondary" size="sm" icon={ArrowRight}>
              Buka minggu {m.minggu}
            </ButtonLink>
          }
        >
          Keputusan PPIC {m.diputuskan ? clockLabel(m.diputuskan) : ''}
          {m.penyebab ? ` · penyebab: ${m.penyebab}` : ''} · kebutuhan +{liter(m.liter)}.
        </Banner>
      )}
      {cek && (
        <Card>
          <CardTitle icon={Milk} title="Neraca minggu ini" sub="Sisa minggu lalu + susu sudah diterima + susu akan datang − kebutuhan plan. Dihitung ulang setiap tombol truk." />
          <MilkSummary cek={cek} />
        </Card>
      )}
      {cek && <Causes cek={cek} />}
      {cek && !cek.cukup && <Options key={`${minggu}-${cek.selisih_l}`} {...data} cek={cek} onSaved={onSaved} />}
    </div>
  )
}
