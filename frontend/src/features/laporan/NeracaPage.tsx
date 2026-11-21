import { useState } from 'react'
import { ChartColumn, CircleCheck, Equal, FlaskConical, Gauge, Milk, Package, Plus, Scale, TriangleAlert, Waves } from 'lucide-react'
import { Banner, Card, CardTitle, Kpi, MachineImg, Pill, Segmented } from '@/components/ui/primitives'
import { PageHeader } from '@/components/ui/PageHeader'
import { cn } from '@/lib/cn'
import { liter, num } from '@/lib/format'
import { BALANCE, LOSS_TREND } from '@/mocks/reports'

const pctText = (v: number, digits = 1) => `${v.toFixed(digits).replace('.', ',')}%`

function Box({ title, value, tone }: { title: string; value: number; tone?: 'out' | 'loss' }) {
  return (
    <div
      className={cn(
        'min-w-[130px] flex-1 rounded-2xl p-3.5 ring-1',
        tone === 'out' ? 'bg-ok-soft ring-[#B7E4C3]' : tone === 'loss' ? 'bg-danger-soft ring-[#F6C7C9]' : 'bg-bg ring-line',
      )}
    >
      <div className="text-xs font-bold text-muted">{title}</div>
      <div className="mt-1 text-lg font-extrabold">{liter(value)}</div>
    </div>
  )
}

const H = 280
const GAP = 14
const MIN_H = 4 // loss sangat kecil; tetap digambar supaya terlihat

interface FlowItem {
  key: string
  label: string
  value: number
  color: string
}

function stack(items: FlowItem[], total: number) {
  const free = H - GAP * (items.length - 1)
  let y = 0
  return items.map((it) => {
    const h = Math.max(MIN_H, (it.value / total) * free)
    const r = { ...it, y, h }
    y += h + GAP
    return r
  })
}

function band(x0: number, y0: number, x1: number, y1: number, h0: number, h1: number) {
  const xm = (x0 + x1) / 2
  return `M${x0} ${y0} C${xm} ${y0} ${xm} ${y1} ${x1} ${y1} L${x1} ${y1 + h1} C${xm} ${y1 + h1} ${xm} ${y0 + h0} ${x0} ${y0 + h0} Z`
}

function FlowLabel({ it, align, total }: { it: ReturnType<typeof stack>[number]; align: 'left' | 'right'; total: number }) {
  return (
    <div
      className={cn('absolute flex flex-col justify-center leading-tight', align === 'left' ? 'right-0 items-end text-right' : 'left-0 items-start')}
      style={{ top: it.y + it.h / 2, transform: 'translateY(-50%)' }}
    >
      <span className="flex items-center gap-1.5 text-[11px] font-bold text-muted sm:text-xs">
        {align === 'right' && <span className="size-2.5 shrink-0 rounded-full" style={{ background: it.color }} />}
        {it.label}
        {align === 'left' && <span className="size-2.5 shrink-0 rounded-full" style={{ background: it.color }} />}
      </span>
      <span className={cn('text-[13px] font-extrabold whitespace-nowrap sm:text-sm', it.key === 'loss' && 'text-danger')}>
        {num(it.value)} L<span className="block text-[11px] font-bold text-muted sm:ml-1 sm:inline">{pctText((it.value / total) * 100)}</span>
      </span>
    </div>
  )
}

function VolumeFlow() {
  const b = BALANCE
  const total = b.inL + b.flavorL
  const left = stack(
    [
      { key: 'in', label: 'Susu masuk', value: b.inL, color: '#2A78D6' },
      { key: 'flavor', label: 'Perisa', value: b.flavorL, color: '#EDA100' },
    ],
    total,
  )
  const right = stack(
    [
      { key: 'product', label: 'Produk jadi', value: b.productL, color: '#1BAF7A' },
      { key: 'stock', label: 'Sisa di tangki', value: b.stockL, color: '#0E7490' },
      { key: 'loss', label: 'Loss', value: b.lossL, color: '#E5484D' },
    ],
    total,
  )
  const W = 600
  const BAR = 12
  const cx = W / 2 - BAR / 2
  const [hover, setHover] = useState<string | null>(null)
  const at = (hs: number[]) => hs.map((_, i) => hs.slice(0, i).reduce((a, h) => a + h, 0))
  const inY = at(left.map((it) => it.h))
  const outH = right.map((it) => (it.key === 'loss' ? MIN_H : it.h))
  const outY = at(outH)

  return (
    <div className="grid grid-cols-[84px_1fr_104px] gap-2 sm:grid-cols-[120px_1fr_150px] sm:gap-3">
      <div className="relative" style={{ height: H }}>
        {left.map((it) => (
          <FlowLabel key={it.key} it={it} align="left" total={total} />
        ))}
      </div>
      <div className="relative" style={{ height: H }}>
        <svg
          viewBox={`0 0 ${W} ${H}`}
          preserveAspectRatio="none"
          className="absolute inset-0 size-full overflow-visible"
          role="img"
          aria-label="Aliran volume susu hari ini"
        >
          {left.map((it, i) => {
            const d = band(BAR, it.y, cx, inY[i], it.h, it.h)
            return (
              <path
                key={it.key}
                d={d}
                fill={it.color}
                fillOpacity={hover && hover !== it.key ? 0.12 : 0.32}
                onMouseEnter={() => setHover(it.key)}
                onMouseLeave={() => setHover(null)}
                className="transition-[fill-opacity]"
              >
                <title>{`${it.label} ${num(it.value)} L`}</title>
              </path>
            )
          })}
          {right.map((it, i) => {
            const d = band(cx + BAR, outY[i], W - BAR, it.y, outH[i], it.h)
            return (
              <path
                key={it.key}
                d={d}
                fill={it.color}
                fillOpacity={hover && hover !== it.key ? 0.12 : it.key === 'loss' ? 0.7 : 0.32}
                onMouseEnter={() => setHover(it.key)}
                onMouseLeave={() => setHover(null)}
                className="transition-[fill-opacity]"
              >
                <title>{`${it.label} ${num(it.value)} L`}</title>
              </path>
            )
          })}
          {left.map((it) => (
            <rect key={it.key} x={0} y={it.y} width={BAR} height={it.h} rx={4} fill={it.color} />
          ))}
          <rect x={cx} y={0} width={BAR} height={H} rx={4} fill="#1B2240" />
          {right.map((it) => (
            <rect key={it.key} x={W - BAR} y={it.y} width={BAR} height={it.h} rx={4} fill={it.color} />
          ))}
        </svg>
        <span className="absolute top-1/2 left-1/2 hidden -translate-x-1/2 -translate-y-1/2 rounded-full bg-ink px-2.5 py-1 text-[11px] font-bold whitespace-nowrap text-white shadow-card sm:block">
          Diproses {num(total)} L
        </span>
      </div>
      <div className="relative" style={{ height: H }}>
        {right.map((it) => (
          <FlowLabel key={it.key} it={it} align="right" total={total} />
        ))}
      </div>
    </div>
  )
}

const LIMIT = 0.5
const Y_MAX = 0.6

function LossTrend() {
  const [hover, setHover] = useState<number | null>(null)
  const last = LOSS_TREND.length - 1
  return (
    <div className="flex flex-col gap-2">
      <div className="relative grid h-[220px] grid-cols-[34px_1fr] gap-2">
        <div className="relative text-[10px] font-semibold text-muted">
          {[0, 0.2, 0.4, 0.6].map((t) => (
            <span key={t} className="absolute right-0 -translate-y-1/2" style={{ top: `${(1 - t / Y_MAX) * 100}%` }}>
              {pctText(t)}
            </span>
          ))}
        </div>
        <div className="relative">
          {[0.2, 0.4, 0.6].map((t) => (
            <span key={t} className="absolute inset-x-0 h-px bg-line/70" style={{ top: `${(1 - t / Y_MAX) * 100}%` }} />
          ))}
          <span className="absolute inset-x-0 border-t-2 border-dashed border-danger" style={{ top: `${(1 - LIMIT / Y_MAX) * 100}%` }}>
            <span className="absolute -top-5 right-0 text-[10px] font-extrabold text-danger">batas {pctText(LIMIT)}</span>
          </span>
          <div className="absolute inset-0 flex items-end gap-2 border-b border-line sm:gap-3">
            {LOSS_TREND.map((d, i) => (
              <div
                key={d.day}
                className="relative flex h-full flex-1 cursor-default items-end justify-center"
                onMouseEnter={() => setHover(i)}
                onMouseLeave={() => setHover(null)}
              >
                <span
                  className={cn('w-full max-w-9 rounded-t-[4px] transition', i === last ? 'bg-brand' : 'bg-brand/35', hover === i && 'bg-brand')}
                  style={{ height: `${(d.pct / Y_MAX) * 100}%` }}
                />
                {(hover === i || (hover === null && i === last)) && (
                  <span
                    className="absolute z-10 -translate-y-1 rounded-lg bg-ink px-2 py-1 text-center text-[10px] leading-tight font-bold whitespace-nowrap text-white shadow-pop"
                    style={{ bottom: `${(d.pct / Y_MAX) * 100}%` }}
                  >
                    {pctText(d.pct, 2)}
                    <span className="block font-medium text-white/75">{num(d.lossL)} L</span>
                  </span>
                )}
              </div>
            ))}
          </div>
        </div>
      </div>
      <div className="grid grid-cols-[34px_1fr] gap-2">
        <span />
        <div className="flex gap-2 sm:gap-3">
          {LOSS_TREND.map((d, i) => (
            <span
              key={d.day}
              className={cn('flex-1 text-center text-[10px] font-bold whitespace-nowrap sm:text-[11px]', i === last ? 'text-ink' : 'text-muted')}
            >
              {d.day}
            </span>
          ))}
        </div>
      </div>
    </div>
  )
}

type Level = 'ok' | 'warn' | 'danger'
const LEVEL: Record<Level, { label: string; dot: string; text: string; ring: string; icon: typeof CircleCheck }> = {
  ok: { label: 'Normal', dot: 'bg-ok-dot', text: 'text-ok', ring: 'ring-ok/40', icon: CircleCheck },
  warn: { label: 'Di atas biasa', dot: 'bg-warn-dot', text: 'text-warn', ring: 'ring-warn-dot/60', icon: TriangleAlert },
  danger: { label: 'Perlu dicek', dot: 'bg-danger', text: 'text-danger', ring: 'ring-danger/60', icon: TriangleAlert },
}
const levelOf = (loss: number, normal: number): Level => (loss > normal * 2 ? 'danger' : loss > normal * 1.2 ? 'warn' : 'ok')

function StageLoss() {
  const stages = BALANCE.stages.map((s) => ({ ...s, loss: s.inL - s.outL, level: levelOf(s.inL - s.outL, s.normalL) }))
  const [sel, setSel] = useState(stages.findIndex((s) => s.level === 'danger'))
  const st = stages[sel]
  const maxSplit = st ? Math.max(...st.split.map(([, l]) => l)) : 1
  return (
    <div className="flex flex-col gap-4">
      <div className="-mx-1 overflow-x-auto px-1 pb-2">
        <ol className="relative flex min-w-[760px] items-end justify-between gap-2 pt-12">
          <span className="absolute inset-x-10 bottom-[52px] h-2.5 rounded-full bg-casing" aria-hidden>
            <span className="absolute inset-x-0 top-1/2 h-1 -translate-y-1/2 rounded-full bg-pipe-milk" />
          </span>
          {stages.map((s, i) => {
            const L = LEVEL[s.level]
            const on = i === sel
            return (
              <li key={s.stage} className="relative z-10 flex flex-1 flex-col items-center">
                <button
                  type="button"
                  onClick={() => setSel(on ? -1 : i)}
                  aria-pressed={on}
                  aria-label={`${s.stage}: loss ${num(s.loss)} liter, ${L.label}. Klik untuk detail.`}
                  className={cn(
                    'group flex w-full max-w-[150px] cursor-pointer flex-col items-center gap-1.5 rounded-2xl p-2 transition hover:bg-bg',
                    on && 'bg-white shadow-card ring-2',
                    on && L.ring,
                  )}
                >
                  <span
                    className={cn(
                      'absolute -top-1 flex items-center gap-1 rounded-full bg-white px-2.5 py-1 text-xs font-extrabold whitespace-nowrap shadow-card ring-1 ring-line',
                      L.text,
                    )}
                  >
                    <span className={cn('size-2 rounded-full', L.dot, s.level === 'danger' && 'animate-pulse-soft')} />−{num(s.loss)} L
                  </span>
                  <MachineImg file={s.img} alt="" className="h-16 w-24 transition group-hover:-translate-y-0.5" />
                  <span className="grid size-5 place-items-center rounded-full bg-ink text-[10px] font-extrabold text-white">{i + 1}</span>
                  <span className="text-center text-[11px] leading-tight font-bold">{s.stage}</span>
                </button>
              </li>
            )
          })}
        </ol>
      </div>

      <ul className="flex flex-wrap gap-x-4 gap-y-1 text-[11px] font-semibold text-muted">
        {(['ok', 'warn', 'danger'] as Level[]).map((l) => (
          <li key={l} className="flex items-center gap-1.5">
            <span className={cn('size-2 rounded-full', LEVEL[l].dot)} />
            {LEVEL[l].label}
            {l === 'ok' ? ' (≤ 1,2× biasanya)' : l === 'warn' ? ' (≤ 2×)' : ' (> 2×)'}
          </li>
        ))}
        <li>Klik tahap untuk detail.</li>
      </ul>

      {st && (
        <div
          className={cn(
            'grid gap-4 rounded-2xl p-4 ring-1 lg:grid-cols-[1fr_1.2fr]',
            st.level === 'danger' ? 'bg-danger-soft/60 ring-danger/30' : 'bg-bg ring-line',
          )}
        >
          <div className="flex flex-col gap-3">
            <div className="flex items-start gap-3">
              <MachineImg file={st.img} alt="" className="h-14 w-20 shrink-0" />
              <div>
                <h3 className="font-extrabold">
                  {sel + 1}. {st.stage}
                </h3>
                <Pill tone={st.level} icon={LEVEL[st.level].icon} className="mt-1">
                  {LEVEL[st.level].label}
                </Pill>
              </div>
            </div>
            <dl className="grid grid-cols-3 gap-2">
              {[
                ['Masuk', `${num(st.inL)} L`],
                ['Keluar', `${num(st.outL)} L`],
                ['Loss', `${num(st.loss)} L`],
              ].map(([k, v]) => (
                <div key={k} className="rounded-xl bg-white p-2.5">
                  <dt className="text-[11px] font-bold text-muted">{k}</dt>
                  <dd className={cn('text-sm font-extrabold', k === 'Loss' && LEVEL[st.level].text)}>{v}</dd>
                </div>
              ))}
            </dl>
            <p className="text-[13px]">
              Biasanya sekitar <b>{num(st.normalL)} L</b> (median 7 hari) · hari ini <b>{(st.loss / st.normalL).toFixed(1).replace('.', ',')}×</b>. {st.note}.
            </p>
            {st.action && (
              <p className="flex items-start gap-2 rounded-xl bg-white p-3 text-[13px] font-semibold">
                <TriangleAlert className="mt-0.5 size-4 shrink-0 text-danger" aria-hidden />
                {st.action}
              </p>
            )}
          </div>
          <div>
            <div className="mb-2 text-[11px] font-extrabold tracking-wide text-muted uppercase">Loss per mesin di tahap ini</div>
            <ul className="flex flex-col gap-2">
              {st.split.map(([id, l]) => (
                <li key={id} className="grid grid-cols-[64px_1fr_64px] items-center gap-2 text-[13px]">
                  <span className="font-extrabold">{id}</span>
                  <span className="h-3 overflow-hidden rounded-full bg-white">
                    <span
                      className={cn('block h-full rounded-full', l > st.normalL ? 'bg-danger' : 'bg-brand')}
                      style={{ width: `${(l / maxSplit) * 100}%` }}
                    />
                  </span>
                  <span className="text-right font-bold">{num(l)} L</span>
                </li>
              ))}
            </ul>
          </div>
        </div>
      )}
    </div>
  )
}

export function NeracaPage() {
  const [tab, setTab] = useState<'hari' | 'rekon'>('hari')
  const b = BALANCE
  const diff = b.inL + b.flavorL - b.productL - b.stockL - b.lossL
  const lossPct = (b.lossL / (b.inL + b.flavorL)) * 100
  return (
    <div className="flex flex-col gap-5">
      <PageHeader
        title="Neraca volume & loss"
        sub={`${b.day} · susu masuk = produk jadi + sisa di tangki (stok) + loss`}
        actions={
          <Segmented
            label="Tampilan neraca"
            value={tab}
            onChange={setTab}
            options={[
              { value: 'hari', label: 'Neraca harian', icon: Scale },
              { value: 'rekon', label: 'Rekonsiliasi & loss', icon: Gauge },
            ]}
          />
        }
      />
      <div className="grid grid-cols-2 gap-3 sm:gap-4 xl:grid-cols-4">
        <Kpi icon={Milk} label="Susu masuk" value={liter(b.inL)} sub="Dari 7 truk" />
        <Kpi icon={Package} label="Jadi produk" value={liter(b.productL)} sub="412.000 pack" tone="ok" />
        <Kpi icon={FlaskConical} label="Sisa di tangki (stok)" value={liter(b.stockL)} sub="Bukan loss · dipakai besok" tone="lab" />
        <Kpi icon={TriangleAlert} label="Loss" value={liter(b.lossL)} sub={`${pctText(lossPct)} · batas ${pctText(LIMIT)}`} tone="danger" emphasize />
      </div>

      {tab === 'hari' ? (
        <>
          <div className="grid gap-5 xl:grid-cols-[1.5fr_1fr]">
            <Card>
              <CardTitle icon={Waves} title="Ke mana susu hari ini?" sub="Tebal aliran = banyaknya liter. Arahkan kursor ke aliran untuk menyorot." />
              <VolumeFlow />
            </Card>
            <Card>
              <CardTitle
                icon={ChartColumn}
                title="Loss 7 hari terakhir"
                sub="Persen dari susu masuk. Garis merah = batas."
                right={
                  <Pill tone="ok" icon={CircleCheck}>
                    Semua di bawah batas
                  </Pill>
                }
              />
              <LossTrend />
            </Card>
          </div>
          <Card>
            <CardTitle icon={Scale} title="Persamaan neraca hari ini" sub="Sisa di tangki dihitung sebagai stok, bukan loss." />
            <div className="flex flex-wrap items-center gap-2">
              <Box title="Susu masuk" value={b.inL} />
              <Plus className="size-5 text-muted" aria-hidden />
              <Box title="Perisa" value={b.flavorL} />
              <Equal className="size-5 text-muted" aria-hidden />
              <Box title="Produk jadi" value={b.productL} tone="out" />
              <Plus className="size-5 text-muted" aria-hidden />
              <Box title="Sisa di tangki" value={b.stockL} tone="out" />
              <Plus className="size-5 text-muted" aria-hidden />
              <Box title="Loss" value={b.lossL} tone="loss" />
            </div>
            <p className="mt-4 flex items-center gap-1.5 text-xs text-muted">
              {diff === 0 && <CircleCheck className="size-4 text-ok" aria-hidden />}
              {num(b.inL)} + {num(b.flavorL)} = {num(b.productL)} + {num(b.stockL)} + {num(b.lossL)}
              {diff === 0 ? ' · seimbang' : ` · selisih ${num(diff)} L`}
            </p>
          </Card>
        </>
      ) : (
        <>
          <Banner tone="warn" icon={TriangleAlert} title="Loss terbesar di tahap mixing · meteran MIX-01 mencurigakan">
            Data realisasi masuk otomatis esok pagi (timbangan, level tangki, hitungan pack). Loss dihitung per tahap supaya lokasinya kelihatan.
          </Banner>
          <Card>
            <CardTitle icon={Gauge} title="Loss per tahap proses" sub="Masuk − keluar di tiap tahap, urut dari truk sampai filler. Klik mesin untuk detail." />
            <StageLoss />
          </Card>
        </>
      )}
    </div>
  )
}
