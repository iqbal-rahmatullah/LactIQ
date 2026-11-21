import { useMemo, useState } from 'react'
import { useShallow } from 'zustand/react/shallow'
import {
  CalendarClock,
  CalendarRange,
  CircleCheck,
  Droplets,
  GanttChartSquare,
  ListChecks,
  Milk,
  PencilRuler,
  Redo2,
  RotateCcw,
  Sparkles,
  Undo2,
} from 'lucide-react'
import { Gantt } from '@/components/charts/Gantt'
import { Banner, Button, Card, CardTitle, Kpi, Pill, Segmented } from '@/components/ui/primitives'
import { PageHeader } from '@/components/ui/PageHeader'
import { num } from '@/lib/format'
import { BLOCK_GANTT, BLOCK_HOURS, BOARD_LANES, BOARD_ORDERS, WEEK_SPLIT, blockAxisLabel, blockClock } from '@/mocks/schedule'
import { useSettings } from '@/stores/settings'
import { useToast } from '@/stores/toast'
import { ChangeDialog } from './ChangeDialog'
import { diffPlans, reflow, type BoardOrder } from './reflow'
import { ScheduleBoard } from './ScheduleBoard'

type Status = 'usulan' | 'disetujui' | 'draf'

export function BlokPage() {
  const [orders, setOrders] = useState<BoardOrder[]>(BOARD_ORDERS)
  const [past, setPast] = useState<BoardOrder[][]>([])
  const [future, setFuture] = useState<BoardOrder[][]>([])
  const [base, setBase] = useState<BoardOrder[]>(BOARD_ORDERS) // versi terakhir yang diusulkan
  const [active, setActive] = useState<BoardOrder[]>(BOARD_ORDERS) // jadwal yang berlaku
  const [detail, setDetail] = useState(false)
  const [version, setVersion] = useState(1)
  const [status, setStatus] = useState<Status>('usulan')
  const [view, setView] = useState<'atur' | 'hulu'>('atur')
  const push = useToast((s) => s.push)
  const rules = useSettings(
    useShallow((s) => ({
      cip_flavour_min: s.cip_flavour_min,
      cip_ch_st_min: s.cip_ch_st_min,
      changeover_variant_min: s.changeover_variant_min,
      changeover_size_min: s.changeover_size_min,
    })),
  )
  const plan = useMemo(() => reflow(orders, BOARD_LANES, rules), [orders, rules])
  // posisi pembanding = jadwal usulan terakhir setelah dirapatkan, supaya hanya order yang diseret yang ditandai dipindah
  const basePlan = useMemo(() => reflow(base, BOARD_LANES, rules), [base, rules])
  const activePlan = useMemo(() => reflow(active, BOARD_LANES, rules), [active, rules])
  const differs = (from: BoardOrder[], to: BoardOrder[]) =>
    new Set(
      to
        .filter((o) => {
          const b = from.find((x) => x.id === o.id)!
          return b.lane !== o.lane || b.start !== o.start
        })
        .map((o) => o.id),
    )
  const manualIds = differs(base, orders)
  // detail: draf dibandingkan usulan terakhir; usulan dibandingkan jadwal yang berlaku
  const [dBefore, dAfter, dManual] = status === 'draf' ? [basePlan, plan, manualIds] : [activePlan, basePlan, differs(active, base)]
  const changes = diffPlans(dBefore, dAfter, dManual)
  const moved = changes.filter((c) => c.manual).length
  const shifted = changes.length - moved
  const propose = () => {
    setVersion((v) => v + 1)
    setBase(orders)
    setStatus('usulan')
    setDetail(false)
    push(`Draf dijadikan usulan V${version + 1}. Jadwal aktif tetap V${version} sampai disetujui.`)
  }
  const approve = () => {
    setActive(base)
    setStatus('disetujui')
    setDetail(false)
    push(`Jadwal Blok 1 V${version} disetujui dan dibagikan ke semua lini.`)
  }
  const total = plan.orders.length

  const commit = (next: BoardOrder[]) => {
    setPast((p) => [...p.slice(-30), orders])
    setFuture([])
    setOrders(next)
    setStatus('draf')
  }
  const undo = () => {
    const prev = past.at(-1)
    if (!prev) return
    setFuture((f) => [orders, ...f])
    setPast((p) => p.slice(0, -1))
    setOrders(prev)
    setStatus('draf')
  }
  const redo = () => {
    const [next, ...rest] = future
    if (!next) return
    setPast((p) => [...p, orders])
    setFuture(rest)
    setOrders(next)
    setStatus('draf')
  }

  return (
    <div className="flex flex-col gap-5">
      <PageHeader
        title="Jadwal blok 3 hari"
        sub="Blok 1 · Sen 9 – Rab 11 Nov 2026 · dari plan mingguan W46 dan jadwal truk November"
        actions={
          <Pill tone={status === 'disetujui' ? 'ok' : status === 'draf' ? 'violet' : 'warn'}>
            {status === 'disetujui'
              ? `V${version} disetujui`
              : status === 'draf'
                ? `Draf V${version + 1} · belum diusulkan`
                : `V${version} menunggu persetujuan`}
          </Pill>
        }
      />

      <div className="grid grid-cols-2 gap-3 sm:gap-4 xl:grid-cols-4">
        <Kpi icon={ListChecks} label="Order Blok 1" value="12" sub="Semua punya jam selesai" />
        <Kpi
          icon={CircleCheck}
          label="Tepat waktu"
          value={`${plan.onTime} / ${total}`}
          sub={plan.onTime === total ? 'Tidak ada yang lewat batas' : `${total - plan.onTime} order lewat batas`}
          tone={plan.onTime === total ? 'ok' : 'danger'}
        />
        <Kpi icon={Milk} label="Susu Blok 1" value="Cukup" sub="Butuh 186.000 L · truk + stok 192.000 L" tone="ok" />
        <Kpi icon={Droplets} label="CIP & ganti produk" value={`${plan.changeovers} kali`} sub="Di filler, dihitung otomatis" tone="idle" />
      </div>

      <Card>
        <CardTitle
          icon={CalendarRange}
          title="Target mingguan → dua blok 3 hari"
          right={
            <div className="flex gap-1.5">
              <Pill tone="brand" solid>
                Blok 1 · Sen–Rab
              </Pill>
              <Pill tone="brand">Blok 2 · Kam–Sab</Pill>
            </div>
          }
        />
        <ul className="flex flex-col gap-3">
          {WEEK_SPLIT.map((w) => (
            <li key={w.sku} className="grid gap-1.5 sm:grid-cols-[210px_90px_1fr] sm:items-center sm:gap-4">
              <span className="text-sm font-extrabold">{w.sku}</span>
              <span className="text-xs font-bold text-muted">{num(w.total)}</span>
              <div className="flex h-8 gap-1">
                <div className="flex items-center justify-center rounded-lg text-[11px] font-extrabold text-white" style={{ flex: w.b1, background: w.color }}>
                  Blok 1 · {num(w.b1)}
                </div>
                {w.b2 > 0 && (
                  <div
                    className="flex items-center justify-center rounded-lg text-[11px] font-extrabold text-ink"
                    style={{ flex: w.b2, background: `${w.color}55` }}
                  >
                    Blok 2 · {num(w.b2)}
                  </div>
                )}
              </div>
            </li>
          ))}
        </ul>
      </Card>

      <Card>
        <CardTitle
          icon={CalendarClock}
          title={view === 'atur' ? 'Atur jadwal filler' : 'Jadwal per aset · hulu ke hilir'}
          sub={
            view === 'atur'
              ? 'Seret blok order untuk mencoba urutan atau lini lain. Hasilnya jadi draf; jadwal aktif tidak berubah sampai usulan disetujui.'
              : `Satu warna = satu order, dari truk sampai filler. Menampilkan V${version} yang diusulkan, belum termasuk draf.`
          }
          right={
            <Segmented
              label="Tampilan jadwal"
              value={view}
              onChange={setView}
              options={[
                { value: 'atur', label: 'Atur (seret)', icon: PencilRuler },
                { value: 'hulu', label: 'Hulu ke hilir', icon: GanttChartSquare },
              ]}
            />
          }
        />
        {view === 'atur' ? (
          <div className="flex flex-col gap-3">
            <div className="flex flex-wrap items-center gap-1.5">
              <Button size="sm" variant="secondary" icon={Undo2} disabled={!past.length} onClick={undo}>
                Urungkan
              </Button>
              <Button size="sm" variant="secondary" icon={Redo2} disabled={!future.length} onClick={redo}>
                Ulangi
              </Button>
              <Button size="sm" variant="ghost" icon={RotateCcw} disabled={status !== 'draf' || !moved} onClick={() => commit(base)}>
                Kembalikan semua
              </Button>
              <span className="ml-auto flex flex-wrap gap-1.5">
                <Pill tone={plan.onTime === total ? 'ok' : 'danger'}>
                  {plan.onTime}/{total} tepat waktu
                </Pill>
                <Pill tone="idle">{plan.changeovers} CIP & ganti</Pill>
                {plan.clashes.length > 0 && <Pill tone="warn">{plan.clashes.length} bentrok AT</Pill>}
                {moved > 0 && <Pill tone="violet">{moved} dipindah</Pill>}
              </span>
            </div>
            <ScheduleBoard
              lanes={BOARD_LANES}
              plan={plan}
              original={basePlan.orders}
              onMove={(id, lane, start, pinned = true) => commit(orders.map((o) => (o.id === id ? { ...o, lane, start, pinned } : o)))}
            />
          </div>
        ) : (
          <Gantt
            groups={BLOCK_GANTT}
            start={BLOCK_HOURS.start}
            end={BLOCK_HOURS.end}
            step={BLOCK_HOURS.step}
            axisLabel={blockAxisLabel}
            minWidth={1100}
            rowHeight={28}
          />
        )}
      </Card>

      <Card>
        <CardTitle icon={ListChecks} title="Jam selesai per order" sub={`${total} order di Blok 1${status === 'draf' ? ' · termasuk draf ubahan' : ''}`} />
        <div className="overflow-x-auto">
          <table className="w-full min-w-[820px] border-separate border-spacing-y-1.5 text-left text-[13px]">
            <thead className="text-xs text-muted">
              <tr>
                {['Order', 'SKU', 'Jumlah', 'Filler', 'Mulai', 'Selesai', 'Batas', 'Status'].map((h) => (
                  <th key={h} className="px-3 py-1 font-bold">
                    {h}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {[...plan.orders]
                .sort((a, b) => a.id.localeCompare(b.id))
                .map((o) => (
                  <tr key={o.id} className="bg-bg [&>td]:px-3 [&>td]:py-2.5 [&>td:first-child]:rounded-l-xl [&>td:last-child]:rounded-r-xl">
                    <td className="font-extrabold">
                      <span className="mr-2 inline-block size-2.5 rounded-full" style={{ background: o.color }} />
                      {o.id}
                    </td>
                    <td>{o.sku}</td>
                    <td className="font-bold">{num(o.qty)}</td>
                    <td>{BOARD_LANES.find((l) => l.id === o.lane)?.label}</td>
                    <td>{blockClock(o.start)}</td>
                    <td className="font-bold">{blockClock(o.end)}</td>
                    <td>{blockClock(o.due)}</td>
                    <td>{o.late > 0 ? <Pill tone="danger">Telat</Pill> : <Pill tone="ok">Tepat waktu</Pill>}</td>
                  </tr>
                ))}
            </tbody>
          </table>
        </div>
      </Card>
      {status !== 'disetujui' && (
        <div className="sticky bottom-24 z-30 lg:bottom-6 max-sm:[&_p]:text-[13px] max-sm:[&_p+div]:hidden [&>div]:shadow-pop max-sm:[&>div]:flex-row max-sm:[&>div]:items-center max-sm:[&>div]:p-3">
          {status === 'usulan' && (
            <Banner
              icon={Sparkles}
              title={`Usulan Jadwal Blok 1 · V${version} · ${total} order, ${plan.onTime === total ? 'semua tepat waktu' : `${plan.onTime} tepat waktu`}`}
              actions={
                <>
                  {changes.length > 0 && (
                    <Button variant="secondary" icon={ListChecks} onClick={() => setDetail(true)}>
                      Lihat detail
                    </Button>
                  )}
                  <Button icon={CircleCheck} onClick={approve}>
                    Setujui jadwal
                  </Button>
                </>
              }
            >
              Berlaku setelah disetujui. Sisa yang belum selesai di akhir blok otomatis dibawa ke Blok 2.
            </Banner>
          )}
          {status === 'draf' && (
            <Banner
              tone="violet"
              icon={PencilRuler}
              title={`Draf ubahan manual · ${moved} dipindah${shifted ? `, ${shifted} ikut bergeser` : ''} · ${plan.onTime}/${total} tepat waktu${plan.clashes.length ? ` · ${plan.clashes.length} bentrok AT` : ''}`}
              actions={
                <Button icon={Sparkles} onClick={() => setDetail(true)}>
                  Lihat detail & usulkan
                </Button>
              }
            >
              {plan.clashes.length
                ? `Selesaikan dulu: ${plan.clashes.map(([a, b]) => `${a} dan ${b}`).join(', ')} jalan bersamaan di aseptic tank yang sama dengan produk berbeda.`
                : 'Jadwal aktif belum berubah. Lihat detail pergeseran, lalu jadikan usulan.'}
            </Banner>
          )}
        </div>
      )}
      <ChangeDialog
        open={detail}
        onClose={() => setDetail(false)}
        title={status === 'draf' ? `Detail draf · ${changes.length} order berubah` : `Usulan Jadwal Blok 1 V${version} · ${changes.length} order berubah`}
        before={dBefore}
        after={dAfter}
        changes={changes}
        action={
          status === 'draf'
            ? { label: plan.clashes.length ? 'Selesaikan bentrok dulu' : 'Jadikan usulan', onClick: propose, disabled: plan.clashes.length > 0 }
            : { label: 'Setujui jadwal', onClick: approve }
        }
      />
    </div>
  )
}
