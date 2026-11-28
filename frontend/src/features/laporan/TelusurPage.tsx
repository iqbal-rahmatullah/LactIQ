import { Fragment, useState } from 'react'
import { useLoaderData, useNavigate } from 'react-router'
import {
  ArrowRight,
  Boxes,
  CalendarClock,
  Check,
  Info,
  Layers,
  Lock,
  Package,
  ServerCrash,
  ShieldAlert,
  Timer,
  TrendingDown,
  type LucideIcon,
} from 'lucide-react'
import { Banner, ButtonLink, Card, CardTitle, Kpi, MachineImg, Pill, Progress, Segmented } from '@/components/ui/primitives'
import { PageHeader } from '@/components/ui/PageHeader'
import { liquidColor } from '@/features/rencana/schedule'
import type { Campaign, CampaignTrace, Schedule, TruckTrace } from '@/lib/api'
import { cn } from '@/lib/cn'
import { jamWib, num, pct } from '@/lib/format'
import { clockLabel, useClock } from '@/stores/clock'
import type { TelusurData } from './loaders'

const dayTime = new Intl.DateTimeFormat('id-ID', { timeZone: 'Asia/Jakarta', weekday: 'short', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' })
const when = (iso: string) => dayTime.format(new Date(iso)).replace(',', '')
const span = (a: string, b: string) => `${when(a)}–${jamWib(b)}`
/** Jam tercatat (tombol Selesai degassing) tanpa tanda; perkiraan bertanda ≈. */
const siapLabel = (iso: string, tercatat: boolean) => `${tercatat ? '' : '≈ '}${when(iso)}`
const tankLabel = (s: { tangki_id: string | null; langsung: boolean }) => s.tangki_id ?? (s.langsung ? 'Langsung ke thermizer' : 'belum tercatat')
const FARM_COLOR: Record<string, string> = { 'FARM-01': 'var(--color-ok-dot)', 'FARM-02': 'var(--color-brand)', 'FARM-03': 'var(--color-warn-dot)' }
const farmColor = (f: string | null) => (f ? (FARM_COLOR[f] ?? 'var(--color-violet)') : 'var(--color-idle)')

function CampaignHead({ c, nama, now, schedule }: { c: Campaign; nama: string; now: number; schedule: Schedule }) {
  const p = schedule.jalur.find((x) => x.path_id === c.path_id)
  const done = Date.parse(c.selesai) <= now
  return (
    <Card className="flex flex-col gap-3">
      <div className="flex flex-wrap items-start gap-3">
        <span className="grid size-12 shrink-0 place-items-center rounded-2xl text-white" style={{ background: liquidColor(c.cairan) }}>
          <Package className="size-6" aria-hidden />
        </span>
        <div className="min-w-0 flex-1">
          <h2 className="text-xl font-extrabold">
            {c.kode} · {nama}
          </h2>
          <p className="text-xs text-muted">
            {p ? `${p.sterilizer} → ${p.aseptic_tank} → ${p.fillers.join(' · ')}` : c.path_id} · {span(c.mulai, c.selesai)} · {num(c.packs)} pack · butuh{' '}
            {num(c.susu_l)} L susu segar
          </p>
        </div>
        <Pill tone={done ? 'ok' : 'brand'}>{done ? 'Selesai' : 'Berjalan'}</Pill>
      </div>
      <ul className="grid gap-2 sm:grid-cols-2">
        {c.runs.map((r) => (
          <li key={`${r.filler}-${r.sku_id}`} className="flex flex-wrap items-center gap-2 rounded-xl bg-bg px-3 py-2 text-xs">
            <b>{r.filler}</b>
            <span className="font-bold">{r.sku_id}</span>
            <span className="ml-auto text-muted">
              {num(r.packs)} pack · {r.menit} mnt
            </span>
          </li>
        ))}
      </ul>
    </Card>
  )
}

function Sources({ trace }: { trace: CampaignTrace }) {
  const navigate = useNavigate()
  const farms = new Map<string, number>()
  for (const s of trace.sumber) farms.set(s.farm_id ?? 'Stok awal', (farms.get(s.farm_id ?? 'Stok awal') ?? 0) + s.liter)
  const total = [...farms.values()].reduce((a, b) => a + b, 0) || 1
  const trucks = trace.sumber.filter((s) => s.delivery_id).length
  return (
    <Card className="flex flex-col gap-4">
      <CardTitle
        icon={Layers}
        title="Asal susu (perkiraan)"
        sub={`${num(total)} L susu segar dari ${trucks} truk${farms.has('Stok awal') ? ' dan sisa stok awal minggu' : ''}. Porsi = bagian susu truk yang dipakai saat kampanye ini jalan.`}
      />
      <div className="flex h-9 overflow-hidden rounded-xl" role="img" aria-label="Porsi liter per farm">
        {[...farms].map(([farm, liters]) => (
          <span
            key={farm}
            className="flex items-center justify-center px-2 text-[11px] font-extrabold whitespace-nowrap text-white"
            style={{ flex: liters, background: farmColor(farm === 'Stok awal' ? null : farm) }}
            title={`${farm} · ${num(liters)} L · ${pct(liters / total)}`}
          >
            {liters / total > 0.12 ? `${farm} · ${pct(liters / total)}` : ''}
          </span>
        ))}
      </div>
      <ul className="flex flex-wrap gap-x-4 gap-y-1 text-[11px] font-semibold text-muted">
        {[...farms].map(([farm, liters]) => (
          <li key={farm} className="flex items-center gap-1.5">
            <span className="size-2.5 rounded-full" style={{ background: farmColor(farm === 'Stok awal' ? null : farm) }} />
            {farm} · {num(liters)} L · {pct(liters / total)}
          </li>
        ))}
      </ul>
      <div className="overflow-x-auto">
        <table className="w-full min-w-[820px] border-separate border-spacing-y-1.5 text-left text-[13px]">
          <thead className="text-xs text-muted">
            <tr>
              {['Truk', 'Farm', 'Tangki', 'Susu siap', 'Volume truk', 'Perkiraan masuk', 'Porsi kampanye', ''].map((h) => (
                <th key={h} className="px-3 py-1 font-bold">
                  {h}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {trace.sumber.map((s) => (
              <tr key={s.delivery_id ?? 'awal'} className="bg-bg [&>td]:px-3 [&>td]:py-2.5 [&>td:first-child]:rounded-l-xl [&>td:last-child]:rounded-r-xl">
                <td className="font-extrabold">{s.delivery_id ?? 'Sisa stok awal minggu'}</td>
                <td>
                  <span className="flex items-center gap-1.5">
                    <span className="size-2 rounded-full" style={{ background: farmColor(s.farm_id) }} />
                    {s.farm_id ?? 'truk minggu lalu'}
                  </span>
                </td>
                <td>{s.delivery_id ? tankLabel(s) : '—'}</td>
                <td>{s.siap ? siapLabel(s.siap, s.tercatat) : 'sebelum minggu ini'}</td>
                <td className="text-muted">{num(s.volume_l)} L</td>
                <td className="font-bold">{num(s.liter)} L</td>
                <td>
                  <span className="flex items-center gap-2">
                    <Progress value={s.porsi} color={farmColor(s.farm_id)} className="h-1.5 w-24" />
                    {(s.porsi * 100).toFixed(1).replace('.', ',')}%
                  </span>
                </td>
                <td>
                  {s.delivery_id && (
                    <button
                      type="button"
                      onClick={() => navigate(`/laporan/telusur?truk=${s.delivery_id}`)}
                      className="inline-flex cursor-pointer items-center gap-1 text-xs font-bold whitespace-nowrap text-brand hover:underline"
                    >
                      Telusur maju <ArrowRight className="size-3.5" aria-hidden />
                    </button>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="text-[11px] text-muted">
        Tangki dan jam tanpa tanda = tercatat lewat tombol Selesai degassing. ≈ = perkiraan (truk belum dicatat). Aturan perkiraan: susu yang paling lama siap
        dipakai dulu (susu DG-02 langsung dipakai thermizer), dan tiap kampanye mengambil bagian sesuai laju tariknya saat itu.
      </p>
    </Card>
  )
}

function Chain({ trace, schedule }: { trace: CampaignTrace; schedule: Schedule }) {
  const c = trace.kampanye
  const p = schedule.jalur.find((x) => x.path_id === c.path_id)
  const trucks = trace.sumber.filter((s) => s.siap)
  const farms = [...new Set(trucks.map((s) => s.farm_id))].join(' · ')
  const tanks = [...new Set(trace.sumber.flatMap((s) => (s.tangki_id ? [s.tangki_id] : [])))]
  const direct = trace.sumber.some((s) => s.langsung)
  const tankSub = `${tanks.length ? `${tanks.join(', ')} tercatat` : 'tangki belum tercatat'}${direct ? ' · sebagian langsung ke thermizer' : ''} · porsi diperkirakan`
  const steps: [img: string, title: string, sub: string, uncertain?: boolean][] = [
    ['truk.png', `${trucks.length} truk`, `${farms}${trucks.length ? ` · siap ${when(trucks[0].siap!)}–${jamWib(trucks.at(-1)!.siap!)}` : ''}`],
    ['tangki-65.png', 'Tangki mentah → tangki simpan', tankSub, true],
    ['sterilizer.png', p?.sterilizer ?? '', `sterilisasi ${span(c.mulai, c.selesai)}`],
    ['aseptic-65.png', p?.aseptic_tank ?? '', 'aseptic tank'],
    ['filler.png', p?.fillers.join(' · ') ?? '', 'pengisian'],
  ]
  return (
    <Card>
      <CardTitle
        title="Jalur susu kampanye ini"
        sub="Mesin dari sterilizer sampai filler tercatat pasti di jadwal. Tangki mentah tercatat per truk lewat tombol Selesai degassing; di tangki susu banyak truk tercampur, jadi porsinya perkiraan."
      />
      <div className="overflow-x-auto">
        <div className="flex min-w-[760px] items-center gap-2 rounded-2xl bg-bg p-4">
          {steps.map(([img, title, sub, uncertain], i) => (
            <Fragment key={title}>
              {i > 0 && <ArrowRight className="size-5 shrink-0 text-muted" aria-hidden />}
              <div className={cn('flex flex-1 flex-col items-center gap-1 rounded-xl p-2 text-center', uncertain && 'bg-white ring-1 ring-brand/30')}>
                <MachineImg file={img} alt="" className="h-14 w-20" />
                <span className="text-xs font-extrabold">{title}</span>
                <span className={cn('text-[11px] leading-snug', uncertain ? 'text-warn' : 'text-muted')}>{sub}</span>
              </div>
            </Fragment>
          ))}
          <ArrowRight className="size-5 shrink-0 text-muted" aria-hidden />
          <div className="flex flex-1 flex-col items-center gap-1 text-center">
            <MachineImg file="karton.png" alt="" className="h-14 w-14" />
            <span className="text-xs font-extrabold">{num(c.packs)} pack</span>
            <span className="text-[11px] text-muted">{trace.nama}</span>
          </div>
        </div>
      </div>
    </Card>
  )
}

function Backward({ data, now }: { data: TelusurData; now: number }) {
  const navigate = useNavigate()
  const s = data.schedule!
  const recent = s.kampanye.filter((c) => Date.parse(c.mulai) <= now && Date.parse(c.selesai) >= now - 24 * 3_600_000).reverse()
  const picked = data.campaign?.kampanye.kode
  return (
    <div className="grid gap-5 xl:grid-cols-[300px_1fr]">
      <Card className="flex h-fit flex-col gap-2">
        <CardTitle title="Kampanye 24 jam terakhir" sub="Pilih kampanye untuk melihat asal susunya." />
        {recent.map((c) => (
          <button
            key={c.kode}
            type="button"
            aria-pressed={c.kode === picked}
            onClick={() => navigate(`/laporan/telusur?kampanye=${c.kode}`)}
            className={cn(
              'flex cursor-pointer items-stretch gap-2.5 rounded-xl p-2.5 text-left ring-1 transition',
              c.kode === picked ? 'bg-brand-soft ring-brand' : 'bg-bg ring-transparent hover:ring-line',
            )}
          >
            <span className="w-1 shrink-0 rounded-full" style={{ background: liquidColor(c.cairan) }} />
            <span className="min-w-0 text-[13px]">
              <b className="block">
                {c.kode} · {s.nama_cairan[c.cairan] ?? c.cairan}
              </b>
              <span className="text-xs text-muted">
                {span(c.mulai, c.selesai)} · {Date.parse(c.selesai) <= now ? 'selesai' : 'berjalan'}
              </span>
            </span>
          </button>
        ))}
        {!recent.length && <p className="text-xs text-muted">Belum ada kampanye yang jalan dalam 24 jam terakhir.</p>}
        <p className="text-[11px] text-muted">Kampanye terjadwal belum bisa ditelusuri karena susunya belum dipakai.</p>
      </Card>
      {data.campaign ? (
        <div className="flex min-w-0 flex-col gap-5">
          <CampaignHead c={data.campaign.kampanye} nama={data.campaign.nama} now={now} schedule={s} />
          <Sources trace={data.campaign} />
          <Chain trace={data.campaign} schedule={s} />
        </div>
      ) : (
        <Card className="text-sm text-muted">Pilih kampanye di kiri.</Card>
      )}
    </div>
  )
}

function FollowUp({ label }: { label: string }) {
  const [on, setOn] = useState(false)
  return (
    <label className="flex cursor-pointer items-center gap-2.5 text-[13px]">
      <input type="checkbox" checked={on} onChange={(e) => setOn(e.target.checked)} className="size-4 accent-brand" />
      {label}
    </label>
  )
}

function Forward({ t, clock }: { t: TruckTrace; clock: string }) {
  const [held, setHeld] = useState<Set<string>>(new Set())
  const fewer = t.pack_satu_hari ? 1 - t.pack_ditahan / t.pack_satu_hari : 0
  const codes = t.dipakai.map((u) => u.kampanye.kode).join(', ')
  // susu DG-02 tidak pernah masuk tangki: sisanya = belum ditarik thermizer menurut jadwal
  const left = t.langsung ? 'Belum ditarik thermizer' : `Masih di ${t.tangki_id ?? 'tangki'}`
  const rows: [string, string][] = [
    ['Tanggal', clockLabel(clock)],
    ['Bahan dicurigai', `Susu ${t.delivery_id} · ${t.farm_id} · ${num(t.volume_l)} L`],
    ['Susu siap', `${when(t.siap)} (${t.tercatat ? 'tercatat' : 'perkiraan'})`],
    ['Tangki', tankLabel(t)],
    ['Perkiraan dipakai', t.dipakai_mulai && t.dipakai_selesai ? span(t.dipakai_mulai, t.dipakai_selesai) : 'belum dipakai'],
    ['Kampanye', codes || '—'],
    ['Produk ditahan', `${num(t.pack_ditahan)} pack`],
    [left, `${num(t.sisa_l)} L (perkiraan)`],
    [
      'Dasar',
      t.tercatat
        ? 'Jam pompa & tangki tercatat; pemakaian diperkirakan (paling lama siap dipakai dulu)'
        : 'Jam susu siap perkiraan + paling lama siap dipakai dulu',
    ],
  ]
  const kpis: [LucideIcon, string, string, string][] = [
    [Timer, 'Perkiraan dipakai', t.dipakai_mulai && t.dipakai_selesai ? span(t.dipakai_mulai, t.dipakai_selesai) : '—', 'Susu paling lama dipakai dulu'],
    [Boxes, 'Kampanye mungkin terdampak', `${t.dipakai.length} kampanye`, codes || 'Belum dipakai'],
    [Package, 'Pack ditahan', `${num(t.pack_ditahan)} pack`, 'Kampanye ditahan utuh karena susu di dalamnya sudah tercampur'],
    [
      TrendingDown,
      'Dibanding cara sekarang',
      fewer > 0 ? `${pct(fewer)} lebih sedikit` : '—',
      `Cara sekarang: tarik satu hari produksi penuh, ±${num(t.pack_satu_hari)} pack`,
    ],
  ]
  return (
    <div className="flex flex-col gap-5">
      <Banner
        tone="warn"
        icon={ShieldAlert}
        title={`Susu truk ${t.delivery_id} (${t.farm_id} · ${num(t.volume_l)} L · siap ${siapLabel(t.siap, t.tercatat)}) ditandai bermasalah`}
      >
        LactIQ memperkirakan kampanye yang mungkin memakai susunya.
      </Banner>
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 sm:gap-4 xl:grid-cols-4">
        {kpis.map(([icon, label, value, sub]) => (
          <Kpi
            key={label}
            icon={icon}
            label={label}
            value={value}
            sub={sub}
            tone={label === 'Pack ditahan' ? 'warn' : label.startsWith('Dibanding') ? 'ok' : 'brand'}
          />
        ))}
      </div>
      <div className="grid gap-5 xl:grid-cols-[1.6fr_1fr]">
        <Card className="flex flex-col gap-3">
          <CardTitle
            icon={Lock}
            title="Yang harus ditahan"
            sub="Kampanye yang sedang jalan saat susu truk ini diperkirakan dipakai. Liter = susu truk ini di kampanye itu."
          />
          {t.dipakai.map((u) => {
            const on = held.has(u.kampanye.kode)
            return (
              <div key={u.kampanye.kode} className="flex flex-wrap items-center gap-3 rounded-2xl bg-danger-soft/60 p-3.5">
                <span className="w-1 self-stretch rounded-full" style={{ background: liquidColor(u.kampanye.cairan) }} />
                <div className="min-w-0 flex-1 text-[13px]">
                  <b className="block">
                    {u.kampanye.kode} · {u.nama} · {num(u.kampanye.packs)} pack
                  </b>
                  <span className="text-xs text-muted">
                    {u.kampanye.runs.map((r) => `${r.filler} ${r.sku_id} ${num(r.packs)}`).join(' · ')} · {span(u.kampanye.mulai, u.kampanye.selesai)}
                  </span>
                </div>
                <span className="text-right text-sm">
                  <b>{num(u.liter)} L</b>
                  <span className="block text-[11px] text-muted">susu truk ini</span>
                </span>
                <button
                  type="button"
                  aria-pressed={on}
                  onClick={() => setHeld((h) => new Set(on ? [...h].filter((x) => x !== u.kampanye.kode) : [...h, u.kampanye.kode]))}
                  className={cn(
                    'inline-flex cursor-pointer items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-bold ring-1',
                    on ? 'bg-danger text-white ring-danger' : 'bg-white text-danger ring-danger/40',
                  )}
                >
                  {on ? <Check className="size-3.5" aria-hidden /> : <Lock className="size-3.5" aria-hidden />}
                  {on ? 'Ditahan' : 'Tahan di gudang'}
                </button>
              </div>
            )
          })}
          {!t.dipakai.length && <p className="text-sm text-muted">Susu truk ini belum dipakai kampanye mana pun.</p>}
          <div className="flex items-start gap-2.5 rounded-2xl bg-bg p-3.5 text-[13px]">
            <Boxes className="mt-0.5 size-4 shrink-0 text-muted" aria-hidden />
            <span>
              <b>{`${left}: ${num(t.sisa_l)} L (perkiraan).`}</b>{' '}
              <span className="text-muted">
                {t.sisa_l > 0 ? 'Kunci tangki simpan yang masih berisi susu ini sebelum dipakai.' : 'Tidak ada tangki yang perlu dikunci.'}
              </span>
            </span>
          </div>
        </Card>
        <Card className="flex h-fit flex-col gap-3">
          <CardTitle title="Laporan penarikan (perkiraan)" sub="Ringkasan untuk QA dan audit." />
          <dl className="grid grid-cols-[8rem_1fr] gap-x-3 gap-y-2 rounded-2xl p-3.5 text-[13px] ring-1 ring-line">
            {rows.map(([k, v]) => (
              <Fragment key={k}>
                <dt className="text-muted">{k}</dt>
                <dd className="font-bold">{v}</dd>
              </Fragment>
            ))}
          </dl>
          <div className="text-[13px] font-extrabold">Tindak lanjut</div>
          <FollowUp label={`Tahan ${t.dipakai.length} kampanye di gudang`} />
          <FollowUp label={`Uji ulang sampel susu ${t.delivery_id}`} />
          <FollowUp label="Simpan laporan penarikan" />
        </Card>
      </div>
    </div>
  )
}

export function TelusurPage() {
  const data = useLoaderData() as TelusurData
  const navigate = useNavigate()
  const clock = useClock((s) => s.iso)
  const now = Date.parse(clock)
  const mode = data.truck ? 'maju' : 'mundur'
  return (
    <div className="flex flex-col gap-5">
      <PageHeader
        title="Telusur asal susu"
        sub={`Jam pompa & tangki tercatat, porsi perkiraan · ${clockLabel(clock)} · jadwal yang berlaku`}
        actions={
          data.schedule && (
            <Segmented
              label="Arah telusur"
              value={mode}
              onChange={(m) =>
                navigate(m === 'mundur' ? '/laporan/telusur' : `/laporan/telusur?truk=${data.campaign?.sumber.find((x) => x.delivery_id)?.delivery_id ?? ''}`)
              }
              options={[
                { value: 'mundur', label: 'Telusur mundur' },
                { value: 'maju', label: 'Telusur maju (tarik produk)' },
              ]}
            />
          )
        }
      />
      <Banner icon={Info} title="Yang tercatat dan yang perkiraan">
        Tercatat: jam selesai pompa dan tangki tujuan (RMT) dari tombol Selesai degassing di Penerimaan; susu lewat DG-02 langsung ke thermizer. Perkiraan:
        porsi susu tiap truk di kampanye (di tangki susu banyak truk tercampur, jadi dihitung paling lama siap dipakai dulu) dan jam susu siap truk yang belum
        dicatat (bertanda ≈).
      </Banner>
      {data.error && (
        <Banner tone="danger" icon={ServerCrash} title="Telusur belum termuat">
          {data.error}
        </Banner>
      )}
      {!data.schedule ? (
        !data.error && (
          <Banner
            tone="warn"
            icon={CalendarClock}
            title={`Belum ada jadwal berlaku minggu ${data.minggu}`}
            actions={<ButtonLink to="/rencana">Buka Jadwal blok</ButtonLink>}
          >
            Telusur memakai kampanye dari jadwal yang sudah disetujui.
          </Banner>
        )
      ) : data.truck ? (
        <Forward t={data.truck} clock={clock} />
      ) : (
        <Backward data={data} now={now} />
      )}
    </div>
  )
}
