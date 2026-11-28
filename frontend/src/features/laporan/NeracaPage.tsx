import { Fragment, useState, type ReactNode } from 'react'
import { useLoaderData, useNavigate, useRevalidator, useSearchParams } from 'react-router'
import {
  ArrowDown,
  ArrowRight,
  Box,
  CalendarClock,
  CircleCheck,
  CircleHelp,
  Container,
  EyeOff,
  Flame,
  History,
  Info,
  ServerCrash,
  Sparkles,
  Thermometer,
  TriangleAlert,
  Truck,
  Waves,
  type LucideIcon,
} from 'lucide-react'
import { Banner, Button, ButtonLink, Card, CardTitle, Pill, Segmented } from '@/components/ui/primitives'
import { PageHeader } from '@/components/ui/PageHeader'
import { productionDay } from '@/features/penerimaan/bayPlan'
import { api, errorText, type NeracaDay, type NeracaPlanDay } from '@/lib/api'
import { cn } from '@/lib/cn'
import { num } from '@/lib/format'
import { weekRange } from '@/lib/weeks'
import { useClock } from '@/stores/clock'
import { useToast } from '@/stores/toast'
import type { NeracaData, RencanaData } from './loaders'

const dayFmt = new Intl.DateTimeFormat('id-ID', { weekday: 'short', day: 'numeric', timeZone: 'UTC' })
const longFmt = new Intl.DateTimeFormat('id-ID', { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' })
const monthFmt = new Intl.DateTimeFormat('id-ID', { month: 'short', timeZone: 'UTC' })
const at = (day: string) => new Date(`${day}T00:00:00Z`)
const short = (day: string) => dayFmt.format(at(day)).replace(',', '')
const pctText = (v: number) => `${(v * 100).toFixed(1).replace('.', ',')}%`
const hours = (h: number) => String(h).replace('.', ',')
const signed = (v: number) => `${Math.round(v) > 0 ? '+' : Math.round(v) < 0 ? '−' : ''}${num(Math.abs(v))}`
const share = (v: number, of: number) => (of ? Math.min(1, Math.max(0, v / of)) : 0)
/** Selisih dua titik terukur dianggap rapat kalau ≤ 2% (beda jam batas hari saja). */
const TIGHT = 0.02
/** Isi tangki simpan dalam setara susu segar; log lama (sebelum kolom ini ada) memakai liter produk. */
const milkIn = (d: NeracaDay) => d.sfp_milk_l ?? d.sfp_in_l
const notIn = (d: NeracaDay) => d.received_l - milkIn(d)

function Stage({
  icon: Icon,
  title,
  value,
  sub,
  tone,
  extra,
}: {
  icon: LucideIcon
  title: string
  value?: number
  sub: string
  tone: 'brand' | 'muted' | 'ok' | 'warn'
  extra?: ReactNode
}) {
  return (
    <div
      className={cn(
        'flex min-w-0 flex-1 flex-col gap-1 rounded-2xl p-4',
        tone === 'brand' && 'bg-brand-soft',
        tone === 'ok' && 'bg-ok-soft',
        tone === 'warn' && 'bg-warn-soft',
        tone === 'muted' && 'bg-white ring-1 ring-brand/30',
      )}
    >
      <span className="flex items-center gap-1.5 text-xs font-bold text-muted">
        <Icon className="size-4" aria-hidden />
        {title}
      </span>
      {value !== undefined && <span className="text-2xl font-extrabold">{num(value)} L</span>}
      <span className="text-xs leading-snug text-muted">{sub}</span>
      {extra}
    </div>
  )
}

/** Tahap berurutan dengan panah: mendatar di desktop, menurun di HP. */
function Chain({ stages }: { stages: ReactNode[] }) {
  return (
    <div className="flex flex-col gap-2 lg:flex-row lg:items-stretch">
      {stages.map((s, i) => (
        <Fragment key={i}>
          {i > 0 && (
            <span className="grid place-items-center text-muted" aria-hidden>
              <ArrowRight className="hidden size-5 lg:block" />
              <ArrowDown className="size-5 lg:hidden" />
            </span>
          )}
          {s}
        </Fragment>
      ))}
    </div>
  )
}

function Header({ tampilan, sub }: { tampilan: NeracaData['tampilan']; sub: string }) {
  const navigate = useNavigate()
  return (
    <>
      <PageHeader title="Neraca volume" sub={sub} />
      <Segmented
        label="Sumber neraca"
        value={tampilan}
        onChange={(v) => navigate(v === 'rencana' ? '/laporan?tampilan=rencana' : '/laporan')}
        className="grid w-full sm:inline-flex sm:w-auto sm:self-start"
        options={[
          { value: 'realisasi', label: 'Realisasi (log pabrik)', icon: History },
          { value: 'rencana', label: 'Rencana (jadwal produksi)', icon: CalendarClock },
        ]}
      />
    </>
  )
}

function DayPicker({ days, selected, href }: { days: string[]; selected: string; href: (day: string) => string }) {
  const navigate = useNavigate()
  return (
    <div role="group" aria-label="Pilih hari" className="flex flex-wrap gap-1 rounded-2xl bg-white p-1 ring-1 ring-line">
      {days.map((d) => (
        <button
          key={d}
          type="button"
          aria-pressed={d === selected}
          onClick={() => navigate(href(d))}
          className={cn(
            'cursor-pointer rounded-full px-3 py-1.5 text-[13px] font-bold',
            d === selected ? 'bg-brand-soft text-brand' : 'text-muted hover:bg-bg',
          )}
        >
          {short(d)}
        </button>
      ))}
    </div>
  )
}

function Flow({ d }: { d: NeracaDay }) {
  const milk = d.sfp_milk_l === null ? '' : ` · setara susu ${num(d.sfp_milk_l)} L`
  return (
    <Chain
      stages={[
        <Stage key="truk" icon={Truck} title="Truk diterima" value={d.received_l} sub={`${d.trucks} truk · timbang masuk − timbang keluar`} tone="brand" />,
        <Stage
          key="tidak"
          icon={EyeOff}
          title="Tidak terukur"
          sub="Bay · degassing · tangki mentah · thermizer · separator. Log hanya mencatat tahap ini saat mesin rusak."
          tone="muted"
        />,
        <Stage key="sfp" icon={Box} title="Masuk tangki simpan" value={d.sfp_in_l} sub={`15 tangki simpan (SFP) · liter produk${milk}`} tone="brand" />,
        <Stage key="st" icon={Flame} title="Disterilkan" value={d.sterilized_l} sub="5 sterilizer" tone="brand" />,
        <Stage
          key="fl"
          icon={CircleCheck}
          title="Diisi filler"
          value={d.filled_l}
          sub={`Baik ${num(d.good_l)} L (${num(d.good_packs)} pack) · reject ${num(d.reject_l)} L · sampel QC ${num(d.sample_l)} L`}
          tone="ok"
        />,
      ]}
    />
  )
}

/** Susu diterima dipecah: masuk proses (setara susu di tangki simpan) dan sisanya. */
function Intake({ d }: { d: NeracaDay }) {
  const parts = [
    {
      name: 'Masuk proses',
      liters: milkIn(d),
      color: 'bg-brand',
      sub: d.sfp_milk_l === null ? 'ke tangki simpan (liter produk; setara susu belum dihitung)' : 'ke tangki simpan, dihitung setara susu segar',
    },
    { name: 'Tidak masuk proses', liters: notIn(d), color: 'bg-warn-dot', sub: 'kelebihan pasokan' },
  ]
  return (
    <li className="flex flex-col gap-2.5 pb-3.5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="text-sm font-extrabold">Truk → tangki simpan</span>
        <Pill tone="warn" icon={CircleHelp}>
          Tujuan belum tercatat
        </Pill>
      </div>
      <span className="flex h-2.5 overflow-hidden rounded-full bg-line" aria-hidden>
        {parts.map((p) => (
          <span key={p.name} className={p.color} style={{ width: `${share(p.liters, d.received_l) * 100}%` }} />
        ))}
      </span>
      <div className="grid gap-3 sm:grid-cols-2">
        {parts.map((p) => (
          <div key={p.name} className="flex items-start gap-2 text-sm">
            <span className={cn('mt-1.5 size-2.5 shrink-0 rounded-full', p.color)} aria-hidden />
            <div className="min-w-0">
              <div className="flex flex-wrap gap-x-2">
                <span className="font-bold">{p.name}</span>
                <b>{num(p.liters)} L</b>
              </div>
              <span className="block text-xs text-muted">{pctText(p.liters / d.received_l)} dari susu diterima</span>
              <span className="block text-xs text-muted">{p.sub}</span>
            </div>
          </div>
        ))}
      </div>
      <p className="text-xs text-muted">
        Susu yang diterima lebih banyak dari yang diproses (kelebihan pasokan). Ke mana sisanya belum tercatat di log pabrik dan sedang ditanyakan ke mitra,
        jadi tidak disebut loss. Angka harian juga dipengaruhi susu yang masih menunggu di tangki mentah saat 06.00.
      </p>
    </li>
  )
}

function Segments({ d }: { d: NeracaDay }) {
  const rows = [
    {
      name: 'Tangki simpan → sterilizer',
      diff: d.sfp_in_l - d.sterilized_l,
      base: d.sfp_in_l,
      what: d.sterilized_l > d.sfp_in_l ? 'sterilizer memakai lebih banyak' : 'dari isi tangki simpan',
      note: 'Beda jam saja: sebagian susu diisi ke tangki simpan sebelum 06.00 dan disterilkan sesudahnya, atau sebaliknya.',
    },
    {
      name: 'Sterilizer → filler',
      diff: d.sterilized_l - d.filled_l,
      base: d.sterilized_l,
      what: d.filled_l > d.sterilized_l ? 'filler mengisi lebih banyak' : 'masih di aseptic tank',
      note: 'Beda jam saja: susu yang disterilkan menjelang 06.00 diisi filler sesudah pergantian hari.',
    },
  ]
  const top = Math.max(...rows.map((r) => Math.abs(r.diff)), 1)
  return (
    <ul className="flex flex-col divide-y divide-line">
      <Intake d={d} />
      {rows.map((r) => {
        const part = r.base ? r.diff / r.base : 0
        return (
          <li key={r.name} className="flex flex-col gap-2 py-3.5 last:pb-0">
            <div className="grid items-center gap-2 sm:grid-cols-[12rem_1fr_11rem_auto] sm:gap-4">
              <span className="text-sm font-extrabold">{r.name}</span>
              <span className="h-2.5 rounded-full bg-line">
                <span className="block h-full rounded-full bg-idle" style={{ width: `${(Math.abs(r.diff) / top) * 100}%` }} />
              </span>
              <span className="text-sm">
                <b>
                  {r.diff > 0 ? '' : '−'}
                  {num(Math.abs(r.diff))} L
                </b>
                <span className="block text-xs text-muted">
                  {pctText(Math.abs(part))} · {r.what}
                </span>
              </span>
              {Math.abs(part) <= TIGHT ? (
                <Pill tone="ok" icon={CircleCheck} className="justify-self-start">
                  Rapat
                </Pill>
              ) : (
                <Pill tone="warn" className="justify-self-start">
                  Perlu dicek
                </Pill>
              )}
            </div>
            <p className="text-xs text-muted">{r.note}</p>
          </li>
        )
      })}
    </ul>
  )
}

function Trend({ days, selected, average }: { days: NeracaDay[]; selected: string; average: number }) {
  const gap = (d: NeracaDay) => notIn(d) / d.received_l
  const top = Math.max(...days.map(gap), 0.01)
  return (
    <div className="flex flex-col gap-3">
      <div className="flex h-44 items-end gap-2" role="img" aria-label={`Susu tidak masuk proses ${days.length} hari terakhir`}>
        {days.map((d) => (
          <div key={d.day} className="flex h-full flex-1 flex-col items-center justify-end gap-1" title={`${short(d.day)}: ${pctText(gap(d))}`}>
            <span className={cn('text-[11px] font-bold', d.day === selected ? 'text-ink' : 'text-muted')}>{pctText(gap(d))}</span>
            <span
              className={cn('w-full max-w-10 rounded-t-md', d.day === selected ? 'bg-warn-dot' : 'bg-warn-soft')}
              style={{ height: `${(Math.max(0, gap(d)) / top) * 75}%` }}
            />
            <span className={cn('text-[11px]', d.day === selected ? 'font-extrabold' : 'text-muted')}>{short(d.day)}</span>
          </div>
        ))}
      </div>
      <p className="text-xs text-muted">
        Rata-rata semua hari lengkap: <b className="text-ink">{pctText(average)}</b>. Besarnya mirip setiap hari: pasokan susu memang lebih banyak dari yang
        diproses. Tujuan sisanya belum tercatat dan sedang ditanyakan ke mitra.
      </p>
    </div>
  )
}

function Realisasi({ days, error }: { days: NeracaDay[]; error?: string }) {
  const [params] = useSearchParams()
  const full = days.filter((d) => d.complete)
  const selected = full.find((d) => d.day === params.get('hari')) ?? full.at(-1)
  if (!selected)
    return (
      <>
        <Header tampilan="realisasi" sub="Volume per tahap per hari produksi (06.00–06.00) dari log pabrik." />
        <Banner
          tone={error ? 'danger' : 'warn'}
          icon={error ? ServerCrash : Info}
          title={error ? 'Neraca belum termuat dari server' : 'Log pabrik belum diimpor'}
        >
          {error ?? 'Neraca dihitung dari log filler, proses, dan penerimaan. Minta admin mengimpor log pabrik dulu.'}
        </Banner>
      </>
    )
  const idx = full.indexOf(selected)
  const week = full.slice(Math.max(0, idx - 6), idx + 1)
  const received = full.reduce((a, d) => a + d.received_l, 0)
  const average = received ? full.reduce((a, d) => a + notIn(d), 0) / received : 0
  const range = `${monthFmt.format(at(full[0].day))}–${monthFmt.format(at(full.at(-1)!.day))}`

  return (
    <>
      <Header
        tampilan="realisasi"
        sub={`${longFmt.format(at(selected.day))} · 06.00–06.00 · dari log pabrik (riwayat ${range}; November belum punya data realisasi)`}
      />

      <Card>
        <CardTitle
          icon={Waves}
          title="Aliran susu hari ini"
          sub="Liter yang tercatat di log pabrik, dari truk sampai filler. Satu hari produksi = 06.00 sampai 06.00 besok."
          right={<DayPicker days={full.slice(-7).map((d) => d.day)} selected={selected.day} href={(d) => `/laporan?hari=${d}`} />}
        />
        <Flow d={selected} />
      </Card>

      <div className="grid gap-5 xl:grid-cols-[1.5fr_1fr]">
        <Card>
          <CardTitle title="Selisih per segmen" sub="Masuk dikurangi keluar di antara dua titik yang terukur." />
          <Segments d={selected} />
        </Card>
        <Card>
          <CardTitle title={`Susu tidak masuk proses · ${week.length} hari`} sub="Persen dari susu yang diterima (tangki simpan dihitung setara susu)." />
          <Trend days={week} selected={selected.day} average={average} />
        </Card>
      </div>

      <Banner icon={Info} title="Cara membaca neraca ini">
        Dihitung dari log riwayat pabrik. Tangki simpan berisi produk (susu + bahan premix), jadi untuk dibandingkan dengan susu yang diterima isinya dihitung
        setara susu segar memakai porsi susu segar tiap produk di master (cokelat dan stroberi 90%). Tahap tanpa log ditandai tidak terukur, dan susu yang tidak
        masuk proses tidak disebut loss sampai mitra mengonfirmasi tujuannya.
      </Banner>
    </>
  )
}

/** Hasil susun = usulan yang disetujui di Jadwal blok; neraca muncul setelah jadwal berlaku (aturan inti #4). */
function Susun({ minggu, usulan }: { minggu: number; usulan: number | null }) {
  const revalidator = useRevalidator()
  const push = useToast((s) => s.push)
  const clock = useClock((s) => s.iso)
  const [busy, setBusy] = useState(false)
  if (usulan !== null)
    return (
      <Banner
        tone="brand"
        icon={CalendarClock}
        title={`Usulan jadwal V${usulan} menunggu persetujuan`}
        actions={
          <ButtonLink to="/rencana" icon={ArrowRight}>
            Periksa & setujui di Jadwal blok
          </ButtonLink>
        }
      >
        Minggu {minggu} belum punya jadwal berlaku. Neraca rencana muncul setelah usulan ini disetujui.
      </Banner>
    )
  const susun = async () => {
    setBusy(true)
    try {
      const { data, error } = await api.POST('/api/schedule/weeks/{week}/generate', {
        params: { path: { week: minggu }, query: { usulan: true, sekarang: clock } },
      })
      if (!data) return push(`Usulan jadwal belum tersusun: ${errorText(error)}`, 'danger')
      push(`Usulan V${data.run_id} tersusun. Periksa lalu setujui di Jadwal blok.`, 'ok')
      await revalidator.revalidate()
    } catch {
      push(`Usulan jadwal belum tersusun: ${errorText(null)}`, 'danger')
    } finally {
      setBusy(false)
    }
  }
  return (
    <Banner
      tone="warn"
      icon={CalendarClock}
      title={`Jadwal produksi minggu ${minggu} belum disusun`}
      actions={
        <Button icon={Sparkles} disabled={busy} onClick={susun}>
          {busy ? 'Menghitung…' : 'Susun jadwal produksi'}
        </Button>
      }
    >
      <span role="status">
        {busy
          ? 'Penjadwal sedang menyusun usulan jadwal 7 hari dari target SKU dan jadwal truk, biasanya ±1 menit.'
          : 'Neraca rencana dihitung dari jadwal produksi yang berlaku. Hasil susun berupa usulan yang disetujui dulu di Jadwal blok.'}
      </span>
    </Banner>
  )
}

function PlanFlow({ d, capacity }: { d: NeracaPlanDay; capacity: number }) {
  const over = d.raw_over_h > 0
  return (
    <Chain
      stages={[
        <Stage key="truk" icon={Truck} title="Susu masuk" value={d.received_l} sub={`${d.trucks} truk · jam susu siap`} tone="brand" />,
        <Stage
          key="mentah"
          icon={Container}
          title="Tangki susu mentah"
          value={d.raw_end_l}
          sub={`Isi 06.00 besok (hari ini ${num(d.raw_start_l)} L) · terendah ${num(d.raw_min_l)} L · tertinggi ${num(d.raw_max_l)} L dari ${num(capacity)} L`}
          tone={over ? 'warn' : 'brand'}
          extra={
            over && (
              <Pill tone="warn" icon={TriangleAlert} className="self-start">
                Lewat kapasitas ±{hours(d.raw_over_h)} jam
              </Pill>
            )
          }
        />,
        <Stage key="th" icon={Thermometer} title="Ditarik thermizer" value={d.thermizer_l} sub="susu segar untuk diproses" tone="brand" />,
        <Stage key="sfp" icon={Box} title="Masuk tangki simpan" value={d.sfp_in_l} sub="liter produk (susu + bahan premix)" tone="brand" />,
        <Stage key="fl" icon={CircleCheck} title="Diisi filler" value={d.filled_l} sub={`${num(d.packs)} pack`} tone="ok" />,
      ]}
    />
  )
}

const cell = 'py-2.5 pr-4 text-right whitespace-nowrap tabular-nums'

function PlanTable({ days, selected, today }: { days: NeracaPlanDay[]; selected: string; today: string }) {
  const total = (k: 'received_l' | 'thermizer_l' | 'surplus_l' | 'filled_l' | 'packs') => days.reduce((a, d) => a + d[k], 0)
  return (
    <div className="overflow-x-auto">
      <table className="w-full min-w-[60rem] text-sm">
        <thead className="text-xs text-muted">
          <tr className="text-right [&>th]:pr-4 [&>th]:pb-2 [&>th]:font-bold">
            <th className="text-left">Hari</th>
            <th>Susu masuk</th>
            <th>Ditarik thermizer</th>
            <th>Selisih pasokan</th>
            <th>Tangki mentah 06.00 → 06.00</th>
            <th>Terendah – tertinggi</th>
            <th>Diisi filler</th>
            <th>Pack</th>
            <th className="text-left">Kapasitas</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-line">
          {days.map((d) => (
            <tr key={d.day} className={cn(d.day === selected && 'bg-brand-soft/60')}>
              <td className="py-2.5 pr-4 font-bold whitespace-nowrap">
                {short(d.day)}
                {d.day === today && (
                  <Pill tone="brand" className="ml-2">
                    hari ini
                  </Pill>
                )}
              </td>
              <td className={cell}>{num(d.received_l)} L</td>
              <td className={cell}>{num(d.thermizer_l)} L</td>
              <td className={cn(cell, d.surplus_l > 0 ? 'text-ink' : 'text-muted')}>{signed(d.surplus_l)} L</td>
              <td className={cell}>
                {num(d.raw_start_l)} → {num(d.raw_end_l)} L
              </td>
              <td className={cell}>
                {num(d.raw_min_l)} – {num(d.raw_max_l)} L
              </td>
              <td className={cell}>{num(d.filled_l)} L</td>
              <td className={cell}>{num(d.packs)}</td>
              <td className="py-2.5">
                {d.raw_over_h > 0 ? (
                  <Pill tone="warn" icon={TriangleAlert}>
                    Lewat ±{hours(d.raw_over_h)} jam
                  </Pill>
                ) : (
                  <Pill tone="ok">Aman</Pill>
                )}
              </td>
            </tr>
          ))}
        </tbody>
        <tfoot className="border-t-2 border-line font-extrabold">
          <tr>
            <td className="py-2.5 pr-4">Seminggu</td>
            <td className={cell}>{num(total('received_l'))} L</td>
            <td className={cell}>{num(total('thermizer_l'))} L</td>
            <td className={cell}>{signed(total('surplus_l'))} L</td>
            <td className={cell}>
              {num(days[0].raw_start_l)} → {num(days.at(-1)!.raw_end_l)} L
            </td>
            <td />
            <td className={cell}>{num(total('filled_l'))} L</td>
            <td className={cell}>{num(total('packs'))}</td>
            <td />
          </tr>
        </tfoot>
      </table>
    </div>
  )
}

function Rencana({ data: { minggu, plan, usulan, error } }: { data: RencanaData }) {
  const [params] = useSearchParams()
  const clock = useClock((s) => s.iso)
  const sub = `Rencana minggu ${minggu} (${weekRange(minggu)}) · dari jadwal produksi yang berlaku · 06.00–06.00`
  if (!plan)
    return (
      <>
        <Header tampilan="rencana" sub={sub} />
        {error ? (
          <Banner tone="danger" icon={ServerCrash} title="Neraca rencana belum termuat dari server">
            {error}
          </Banner>
        ) : (
          <Susun minggu={minggu} usulan={usulan} />
        )}
      </>
    )
  const today = productionDay(clock)
  const selected = plan.days.find((d) => d.day === params.get('hari')) ?? plan.days.find((d) => d.day === today) ?? plan.days[0]
  const over = plan.days.filter((d) => d.raw_over_h > 0)
  const peak = Math.max(...plan.days.map((d) => d.raw_max_l))
  const cap = plan.raw_capacity_l

  return (
    <>
      <Header tampilan="rencana" sub={sub} />
      {over.length > 0 ? (
        <Banner tone="warn" icon={TriangleAlert} title={`Tangki susu mentah melewati kapasitas ${num(cap)} L`}>
          {over.map((d) => `${short(d.day)} ±${hours(d.raw_over_h)} jam`).join(' · ')}, puncak {num(peak)} L. Truk perlu menunggu, atau susu langsung ke
          thermizer lewat bay 3–4.
        </Banner>
      ) : (
        <Banner tone="ok" icon={CircleCheck} title="Isi tangki susu mentah aman sepanjang minggu">
          Tertinggi {num(peak)} L dari kapasitas {num(cap)} L.
        </Banner>
      )}

      <Card>
        <CardTitle
          icon={Waves}
          title={`Aliran susu menurut rencana · ${longFmt.format(at(selected.day))}`}
          sub="Dari truk sampai filler. Isi filler yang melewati 06.00 dibagi menurut jam."
          right={<DayPicker days={plan.days.map((d) => d.day)} selected={selected.day} href={(d) => `/laporan?tampilan=rencana&hari=${d}`} />}
        />
        <PlanFlow d={selected} capacity={cap} />
        <p className="mt-4 text-[13px] text-muted">
          Selisih pasokan hari ini: <b className="text-ink">{signed(selected.surplus_l)} L</b>.{' '}
          {selected.surplus_l >= 0
            ? 'Susu masuk lebih banyak dari yang ditarik thermizer, jadi isi tangki mentah naik.'
            : 'Thermizer menarik lebih banyak dari susu yang masuk, jadi isi tangki mentah turun.'}
        </p>
      </Card>

      <Card>
        <CardTitle title={`Neraca per hari · minggu ${minggu}`} sub="Selisih pasokan = susu masuk − susu ditarik thermizer. Geser tabel ke samping di HP." />
        <PlanTable days={plan.days} selected={selected.day} today={today} />
      </Card>

      <Banner icon={Info} title="Cara membaca neraca rencana">
        Angka dari penjadwal: susu masuk menurut jam susu siap tiap truk saat jadwal disusun, ditarik thermizer sesuai jadwal, lalu diisi filler. Kalau usulan
        susun ulang disetujui, neraca ini ikut berubah.
      </Banner>
    </>
  )
}

export function NeracaPage() {
  const data = useLoaderData() as NeracaData
  return <div className="flex flex-col gap-5">{data.tampilan === 'rencana' ? <Rencana data={data} /> : <Realisasi days={data.days} error={data.error} />}</div>
}
