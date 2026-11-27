import { Fragment } from 'react'
import { useLoaderData, useNavigate, useSearchParams } from 'react-router'
import { ArrowDown, ArrowRight, Box, CircleCheck, CircleHelp, EyeOff, Flame, Info, ServerCrash, Truck, Waves, type LucideIcon } from 'lucide-react'
import { Banner, Card, CardTitle, Pill } from '@/components/ui/primitives'
import { PageHeader } from '@/components/ui/PageHeader'
import type { NeracaDay } from '@/lib/api'
import { cn } from '@/lib/cn'
import { num } from '@/lib/format'
import type { NeracaData } from './loaders'

const dayFmt = new Intl.DateTimeFormat('id-ID', { weekday: 'short', day: 'numeric', timeZone: 'UTC' })
const longFmt = new Intl.DateTimeFormat('id-ID', { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' })
const monthFmt = new Intl.DateTimeFormat('id-ID', { month: 'short', timeZone: 'UTC' })
const at = (day: string) => new Date(`${day}T00:00:00Z`)
const short = (day: string) => dayFmt.format(at(day)).replace(',', '')
const pctText = (v: number) => `${(v * 100).toFixed(1).replace('.', ',')}%`
/** Selisih dua titik terukur dianggap rapat kalau ≤ 2% (beda jam batas hari saja). */
const TIGHT = 0.02

function Stage({ icon: Icon, title, value, sub, tone }: { icon: LucideIcon; title: string; value?: number; sub: string; tone: 'brand' | 'muted' | 'ok' }) {
  return (
    <div
      className={cn(
        'flex min-w-0 flex-1 flex-col gap-1 rounded-2xl p-4',
        tone === 'brand' && 'bg-brand-soft',
        tone === 'ok' && 'bg-ok-soft',
        tone === 'muted' && 'bg-white ring-1 ring-brand/30',
      )}
    >
      <span className="flex items-center gap-1.5 text-xs font-bold text-muted">
        <Icon className="size-4" aria-hidden />
        {title}
      </span>
      {value !== undefined && <span className="text-2xl font-extrabold">{num(value)} L</span>}
      <span className="text-xs leading-snug text-muted">{sub}</span>
    </div>
  )
}

function Flow({ d }: { d: NeracaDay }) {
  const stages = [
    <Stage key="truk" icon={Truck} title="Truk diterima" value={d.received_l} sub={`${d.trucks} truk · timbang masuk − timbang keluar`} tone="brand" />,
    <Stage
      key="tidak"
      icon={EyeOff}
      title="Tidak terukur"
      sub="Bay · degassing · tangki mentah · thermizer · separator. Log hanya mencatat tahap ini saat mesin rusak."
      tone="muted"
    />,
    <Stage key="sfp" icon={Box} title="Masuk tangki simpan" value={d.sfp_in_l} sub="15 tangki simpan (SFP) · liter produk" tone="brand" />,
    <Stage key="st" icon={Flame} title="Disterilkan" value={d.sterilized_l} sub="5 sterilizer" tone="brand" />,
    <Stage
      key="fl"
      icon={CircleCheck}
      title="Diisi filler"
      value={d.filled_l}
      sub={`Baik ${num(d.good_l)} L (${num(d.good_packs)} pack) · reject ${num(d.reject_l)} L · sampel QC ${num(d.sample_l)} L`}
      tone="ok"
    />,
  ]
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

function Segments({ d }: { d: NeracaDay }) {
  const rows = [
    {
      name: 'Truk → tangki simpan',
      diff: d.received_l - d.sfp_in_l,
      base: d.received_l,
      what: 'dari susu diterima',
      unknown: true,
      note: 'Di antaranya ada lima tahap tanpa log isi, dan tidak ada catatan truk ↔ tangki. Belum tentu loss: perlu konfirmasi mitra.',
    },
    {
      name: 'Tangki simpan → sterilizer',
      diff: d.sfp_in_l - d.sterilized_l,
      base: d.sfp_in_l,
      what: d.sterilized_l > d.sfp_in_l ? 'sterilizer memakai lebih banyak' : 'dari isi tangki simpan',
      unknown: false,
      note: 'Beda jam saja: sebagian susu diisi ke tangki simpan sebelum 06.00 dan disterilkan sesudahnya, atau sebaliknya.',
    },
    {
      name: 'Sterilizer → filler',
      diff: d.sterilized_l - d.filled_l,
      base: d.sterilized_l,
      what: d.filled_l > d.sterilized_l ? 'filler mengisi lebih banyak' : 'masih di aseptic tank',
      unknown: false,
      note: 'Beda jam saja: susu yang disterilkan menjelang 06.00 diisi filler sesudah pergantian hari.',
    },
  ]
  const top = Math.max(...rows.map((r) => Math.abs(r.diff)), 1)
  return (
    <ul className="flex flex-col divide-y divide-line">
      {rows.map((r) => {
        const share = r.base ? r.diff / r.base : 0
        const tight = !r.unknown && Math.abs(share) <= TIGHT
        return (
          <li key={r.name} className="flex flex-col gap-2 py-3.5 first:pt-0">
            <div className="grid items-center gap-2 sm:grid-cols-[12rem_1fr_11rem_auto] sm:gap-4">
              <span className="text-sm font-extrabold">{r.name}</span>
              <span className="h-2.5 rounded-full bg-line">
                <span className={cn('block h-full rounded-full', r.unknown ? 'bg-warn-dot' : 'bg-idle')} style={{ width: `${(Math.abs(r.diff) / top) * 100}%` }} />
              </span>
              <span className="text-sm">
                <b>
                  {r.diff > 0 ? '' : '−'}
                  {num(Math.abs(r.diff))} L
                </b>
                <span className="block text-xs text-muted">
                  {pctText(Math.abs(share))} · {r.what}
                </span>
              </span>
              {r.unknown ? (
                <Pill tone="warn" icon={CircleHelp}>
                  Belum terjelaskan
                </Pill>
              ) : tight ? (
                <Pill tone="ok" icon={CircleCheck}>
                  Rapat
                </Pill>
              ) : (
                <Pill tone="warn">Perlu dicek</Pill>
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
  const gap = (d: NeracaDay) => (d.received_l - d.sfp_in_l) / d.received_l
  const top = Math.max(...days.map(gap), 0.01)
  return (
    <div className="flex flex-col gap-3">
      <div className="flex h-44 items-end gap-2" role="img" aria-label={`Selisih truk ke tangki simpan ${days.length} hari terakhir`}>
        {days.map((d) => (
          <div key={d.day} className="flex h-full flex-1 flex-col items-center justify-end gap-1" title={`${short(d.day)}: ${pctText(gap(d))}`}>
            <span className={cn('text-[11px] font-bold', d.day === selected ? 'text-ink' : 'text-muted')}>{pctText(gap(d))}</span>
            <span className={cn('w-full max-w-10 rounded-t-md', d.day === selected ? 'bg-warn-dot' : 'bg-warn-soft')} style={{ height: `${(gap(d) / top) * 75}%` }} />
            <span className={cn('text-[11px]', d.day === selected ? 'font-extrabold' : 'text-muted')}>{short(d.day)}</span>
          </div>
        ))}
      </div>
      <p className="text-xs text-muted">
        Rata-rata semua hari lengkap: <b className="text-ink">{pctText(average)}</b>. Selisihnya muncul setiap hari dengan besar yang mirip; penyebabnya belum
        diketahui dan sedang ditanyakan ke mitra.
      </p>
    </div>
  )
}

export function NeracaPage() {
  const { days, error } = useLoaderData() as NeracaData
  const [params] = useSearchParams()
  const navigate = useNavigate()
  const full = days.filter((d) => d.complete)
  const selected = full.find((d) => d.day === params.get('hari')) ?? full.at(-1)
  if (!selected)
    return (
      <div className="flex flex-col gap-5">
        <PageHeader title="Neraca volume" sub="Volume per tahap per hari produksi (06.00–06.00) dari log pabrik." />
        <Banner tone={error ? 'danger' : 'warn'} icon={error ? ServerCrash : Info} title={error ? 'Neraca belum termuat dari server' : 'Log pabrik belum diimpor'}>
          {error ?? 'Neraca dihitung dari log filler, proses, dan penerimaan. Minta admin mengimpor log pabrik dulu.'}
        </Banner>
      </div>
    )
  const idx = full.indexOf(selected)
  const week = full.slice(Math.max(0, idx - 6), idx + 1)
  const picker = full.slice(-7)
  const received = full.reduce((a, d) => a + d.received_l, 0)
  const average = received ? full.reduce((a, d) => a + d.received_l - d.sfp_in_l, 0) / received : 0
  const range = `${monthFmt.format(at(full[0].day))}–${monthFmt.format(at(full.at(-1)!.day))}`

  return (
    <div className="flex flex-col gap-5">
      <PageHeader
        title="Neraca volume"
        sub={`${longFmt.format(at(selected.day))} · 06.00–06.00 · dari log pabrik (riwayat ${range}; November belum punya data realisasi)`}
        actions={
          <div role="group" aria-label="Pilih hari" className="flex flex-wrap gap-1 rounded-full bg-white p-1 ring-1 ring-line">
            {picker.map((d) => (
              <button
                key={d.day}
                type="button"
                aria-pressed={d.day === selected.day}
                onClick={() => navigate(`/laporan?hari=${d.day}`)}
                className={cn('cursor-pointer rounded-full px-3 py-1.5 text-[13px] font-bold', d.day === selected.day ? 'bg-brand-soft text-brand' : 'text-muted hover:bg-bg')}
              >
                {short(d.day)}
              </button>
            ))}
          </div>
        }
      />

      <Card>
        <CardTitle icon={Waves} title="Aliran susu hari ini" sub="Liter yang tercatat di log pabrik, dari truk sampai filler. Satu hari produksi = 06.00 sampai 06.00 besok." />
        <Flow d={selected} />
      </Card>

      <div className="grid gap-5 xl:grid-cols-[1.5fr_1fr]">
        <Card>
          <CardTitle title="Selisih per segmen" sub="Masuk dikurangi keluar di antara dua titik yang terukur. Panjang bar = liter." />
          <Segments d={selected} />
        </Card>
        <Card>
          <CardTitle title={`Selisih truk → tangki simpan · ${week.length} hari`} sub="Persen dari susu yang diterima." />
          <Trend days={week} selected={selected.day} average={average} />
        </Card>
      </div>

      <Banner icon={Info} title="Cara membaca neraca ini">
        Dihitung dari log riwayat pabrik. Begitu log hari berjalan masuk, neraca dihitung dengan cara yang sama. Tahap tanpa log ditandai tidak terukur, dan
        selisihnya tidak disebut loss sampai mitra mengonfirmasi.
      </Banner>
    </div>
  )
}
