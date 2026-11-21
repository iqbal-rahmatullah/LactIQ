import { useState, type KeyboardEvent, type PointerEvent } from 'react'
import { Hand, Hourglass, Repeat, RotateCcw, Sparkles, TriangleAlert } from 'lucide-react'
import { MachineImg, Pill } from '@/components/ui/primitives'
import { cn } from '@/lib/cn'
import { num } from '@/lib/format'
import { blockAxisLabel, blockClock } from '@/mocks/schedule'
import { useToast } from '@/stores/toast'
import { family, type BoardOrder, type Lane, type Placed, type Plan } from './reflow'

const ROW_H = 64
const PX_PER_HOUR = 40 // lebar tetap supaya teks tidak terpotong; kanvas digeser ke samping
const SNAP = 0.5 // jam
const snap = (h: number) => Math.max(0, Math.round(h / SNAP) * SNAP)
const jam = (h: number) => String(Math.round(h * 10) / 10).replace('.', ',')

interface Drag {
  id: string
  pointer: number
  x0: number
  y0: number
  dx: number
  dy: number
  pxPerHour: number
  lane0: number
}

interface Props {
  lanes: Lane[]
  plan: Plan
  original: BoardOrder[]
  /** pinned=false mengembalikan order ke posisi otomatis (dirapatkan). */
  onMove: (id: string, lane: string, start: number, pinned?: boolean) => void
}

export function ScheduleBoard({ lanes, plan, original, onMove }: Props) {
  const push = useToast((s) => s.push)
  const [drag, setDrag] = useState<Drag | null>(null)
  const [selected, setSelected] = useState<string | null>(null)

  const maxEnd = Math.max(66, ...plan.orders.map((o) => o.end))
  const end = Math.ceil(maxEnd / 6) * 6
  const ticks = Array.from({ length: end / 3 + 1 }, (_, i) => i * 3)
  const pct = (h: number) => `${(h / end) * 100}%`
  const clashIds = new Set(plan.clashes.flat())
  const byId = Object.fromEntries(original.map((o) => [o.id, o]))

  const dragged = drag ? plan.orders.find((o) => o.id === drag.id) : undefined
  const targetLane = drag ? Math.min(lanes.length - 1, Math.max(0, drag.lane0 + Math.round(drag.dy / ROW_H))) : -1
  const targetStart = drag && dragged ? snap(dragged.start + drag.dx / drag.pxPerHour) : 0
  const fits = (lane: Lane, o: Placed) => lane.fits.includes(family(o.sku))

  const tryMove = (o: Placed, lane: Lane, start: number) => {
    if (!fits(lane, o)) {
      push(`${o.id} (${family(o.sku)}) tidak bisa diisi di ${lane.label}.`, 'danger')
      return
    }
    if (lane.id === o.lane && start === o.start) return
    onMove(o.id, lane.id, start)
    setSelected(o.id)
  }

  const down = (e: PointerEvent<HTMLButtonElement>, o: Placed) => {
    if (e.button !== 0) return
    e.currentTarget.setPointerCapture(e.pointerId)
    const track = e.currentTarget.parentElement!.getBoundingClientRect()
    setDrag({
      id: o.id,
      pointer: e.pointerId,
      x0: e.clientX,
      y0: e.clientY,
      dx: 0,
      dy: 0,
      pxPerHour: track.width / end,
      lane0: lanes.findIndex((l) => l.id === o.lane),
    })
  }
  const move = (e: PointerEvent) => drag && e.pointerId === drag.pointer && setDrag({ ...drag, dx: e.clientX - drag.x0, dy: e.clientY - drag.y0 })
  const up = (o: Placed) => {
    if (!drag) return
    setDrag(null)
    if (Math.hypot(drag.dx, drag.dy) < 5) {
      setSelected(selected === o.id ? null : o.id)
      return
    }
    tryMove(o, lanes[targetLane], targetStart)
  }
  const key = (e: KeyboardEvent, o: Placed) => {
    const i = lanes.findIndex((l) => l.id === o.lane)
    const step = { ArrowLeft: -SNAP, ArrowRight: SNAP }[e.key]
    if (step) {
      e.preventDefault()
      const prev = plan.orders.filter((x) => x.lane === o.lane && x.id !== o.id && x.end <= o.start + 0.01).sort((a, b) => b.end - a.end)[0]
      // sudah mepet order sebelumnya: geser ke depan order itu (tukar urutan)
      const target = step < 0 && prev && o.start - prev.end <= (o.gap?.min ?? 0) / 60 + 0.01 ? Math.max(0, prev.start - SNAP) : snap(o.start + step)
      tryMove(o, lanes[i], target)
    }
    const dir = { ArrowUp: -1, ArrowDown: 1 }[e.key]
    if (dir) {
      e.preventDefault()
      const next =
        dir < 0
          ? lanes
              .slice(0, i)
              .reverse()
              .find((l) => fits(l, o))
          : lanes.slice(i + 1).find((l) => fits(l, o))
      if (next) tryMove(o, next, o.start)
      else push(`Tidak ada lini lain yang cocok untuk ${o.id}.`, 'danger')
    }
  }

  const sel = plan.orders.find((o) => o.id === selected)

  return (
    <div className="flex flex-col gap-3">
      <div className="flex items-start gap-1.5 text-[11px] font-bold text-muted">
        <Hand className="mt-px size-3.5 shrink-0 text-brand" aria-hidden />
        Seret order ke jam atau lini lain. Order sesudahnya ikut bergeser, CIP dan ganti produk dihitung otomatis. Keyboard: panah ← → geser 30 menit, ↑ ↓
        pindah lini.
      </div>

      <div className="overflow-x-auto rounded-2xl ring-1 ring-line">
        <div className="grid grid-cols-[var(--lw)_1fr] select-none [--lw:112px] sm:[--lw:176px]" style={{ width: `calc(var(--lw) + ${end * PX_PER_HOUR}px)` }}>
          <div className="sticky left-0 z-20 border-b border-line bg-white" />
          <div className="relative h-8 border-b border-line bg-white">
            {ticks.map((h) => (
              <span
                key={h}
                className="absolute top-2 -translate-x-1/2 text-[11px] font-semibold whitespace-nowrap text-muted first:translate-x-0 last:-translate-x-full"
                style={{ left: pct(h) }}
              >
                {blockAxisLabel(h)}
              </span>
            ))}
          </div>

          {lanes.map((lane, li) => {
            const dropHere = drag && dragged && li === targetLane
            const blocked = drag && dragged && !fits(lane, dragged)
            return (
              <div key={lane.id} className="contents">
                <div className="sticky left-0 z-20 flex items-center gap-2 border-b border-line bg-white px-3" style={{ height: ROW_H }}>
                  <MachineImg file="filler.png" alt="" className="hidden h-9 w-9 shrink-0 sm:block" />
                  <div className="min-w-0">
                    <div className="text-xs font-extrabold whitespace-nowrap">{lane.label}</div>
                    <div className="text-[10px] leading-tight font-semibold text-muted">
                      {lane.at} · {lane.fits.join(', ')}
                    </div>
                  </div>
                </div>
                <div
                  className={cn(
                    'relative border-b border-line transition-colors',
                    dropHere && !blocked && 'bg-brand-soft',
                    dropHere && blocked && 'bg-danger-soft',
                    blocked && 'bg-[repeating-linear-gradient(135deg,transparent_0_10px,rgb(229_72_77/0.08)_10px_20px)]',
                    !drag && 'bg-[#F7F9FD]',
                  )}
                  style={{ height: ROW_H }}
                >
                  {ticks.slice(1, -1).map((h) => (
                    <span key={h} className="absolute inset-y-0 w-px bg-line/70" style={{ left: pct(h) }} />
                  ))}
                  {blocked && <span className="absolute top-1 right-2 text-[10px] font-extrabold text-danger">Tidak cocok untuk {dragged.id}</span>}

                  {original
                    .filter((o) => o.lane === lane.id)
                    .map((o) => {
                      const now = plan.orders.find((p) => p.id === o.id)!
                      if (now.lane === o.lane && Math.abs(now.start - o.start) < 0.01) return null
                      return (
                        <span
                          key={`ghost-${o.id}`}
                          className="absolute top-2 bottom-2 flex items-center rounded-lg border-2 border-dashed border-slate-300 px-2 text-[10px] font-bold text-slate-400"
                          style={{ left: pct(o.start), width: pct(o.dur) }}
                        >
                          <span className="whitespace-nowrap">{o.id} semula</span>
                        </span>
                      )
                    })}

                  {plan.orders
                    .filter((o) => o.lane === lane.id && o.idle)
                    .map((o) => (
                      <span
                        key={`idle-${o.id}`}
                        title={`Filler kosong ${Math.round((o.idle!.end - o.idle!.start) * 60)} menit karena ${o.id} dikunci di jam ini`}
                        className="absolute top-3 bottom-3 flex items-center justify-center rounded-md border-2 border-dashed border-warn-dot/70 bg-warn-soft/60 text-warn"
                        style={{ left: pct(o.idle!.start), width: pct(o.idle!.end - o.idle!.start) }}
                      >
                        <Hourglass className="size-3.5" aria-label="Kosong" />
                      </span>
                    ))}
                  {plan.orders
                    .filter((o) => o.lane === lane.id && o.gap)
                    .map((o) => (
                      <span
                        key={`gap-${o.id}`}
                        title={`${o.gap!.label} ${o.gap!.min} menit`}
                        className="absolute top-3 bottom-3 flex items-center justify-center overflow-hidden rounded-md bg-[repeating-linear-gradient(135deg,#CBD5E1_0_6px,#E2E8F0_6px_12px)] text-[9px] font-extrabold text-slate-600"
                        style={{ left: pct(o.gap!.start), width: pct(o.gap!.end - o.gap!.start) }}
                      >
                        {o.gap!.label === 'CIP' ? (
                          <Sparkles className="size-3.5" aria-label="CIP" />
                        ) : (
                          <Repeat className="size-3.5" aria-label={o.gap!.label} />
                        )}
                      </span>
                    ))}

                  {plan.orders
                    .filter((o) => o.lane === lane.id)
                    .map((o) => {
                      const isDrag = drag?.id === o.id
                      const moved = byId[o.id] && (byId[o.id].lane !== o.lane || Math.abs(byId[o.id].start - o.start) > 0.01)
                      return (
                        <button
                          key={o.id}
                          type="button"
                          onPointerDown={(e) => down(e, o)}
                          onPointerMove={move}
                          onPointerUp={() => up(o)}
                          onPointerCancel={() => setDrag(null)}
                          onKeyDown={(e) => key(e, o)}
                          aria-label={`${o.id} ${o.sku}, ${lane.label}, ${blockClock(o.start)} sampai ${blockClock(o.end)}${o.late ? `, telat ${jam(o.late)} jam` : ''}. Seret atau pakai panah untuk memindah.`}
                          className={cn(
                            'absolute top-2 bottom-2 flex touch-none flex-col justify-center overflow-hidden rounded-lg px-2 text-left text-white shadow-sm transition-shadow outline-none',
                            'cursor-grab focus-visible:ring-4 focus-visible:ring-brand/40 active:cursor-grabbing',
                            isDrag && 'z-30 cursor-grabbing shadow-pop ring-2 ring-white',
                            selected === o.id && !isDrag && 'ring-2 ring-ink ring-offset-1',
                            o.late > 0 && 'ring-2 ring-danger ring-offset-1',
                            clashIds.has(o.id) && 'outline-2 outline-offset-1 outline-warn-dot outline-dashed',
                          )}
                          style={{
                            left: pct(o.start),
                            width: pct(o.dur),
                            background: o.color,
                            transform: isDrag ? `translate(${drag.dx}px, ${drag.dy}px)` : undefined,
                          }}
                        >
                          <span className="flex items-center gap-1 text-[11px] leading-tight font-extrabold whitespace-nowrap">
                            {o.id}
                            {moved && <span className="rounded bg-white/25 px-1 text-[9px]">dipindah</span>}
                            {o.late > 0 && <TriangleAlert className="size-3 shrink-0" aria-hidden />}
                          </span>
                          <span className="text-[10px] font-semibold whitespace-nowrap text-white/85">
                            {isDrag ? `→ ${blockClock(targetStart)} · ${lanes[targetLane]?.label}` : o.late > 0 ? `telat ${jam(o.late)} j` : o.label}
                          </span>
                        </button>
                      )
                    })}
                </div>
              </div>
            )
          })}
        </div>
      </div>

      <ul className="flex flex-wrap items-center gap-x-4 gap-y-1.5 text-[11px] font-semibold text-muted">
        <li className="flex items-center gap-1.5">
          <span className="grid h-5 w-6 place-items-center rounded bg-[repeating-linear-gradient(135deg,#CBD5E1_0_6px,#E2E8F0_6px_12px)] text-slate-600">
            <Sparkles className="size-3" aria-hidden />
          </span>
          CIP (pembersihan)
        </li>
        <li className="flex items-center gap-1.5">
          <span className="grid h-5 w-6 place-items-center rounded bg-[repeating-linear-gradient(135deg,#CBD5E1_0_6px,#E2E8F0_6px_12px)] text-slate-600">
            <Repeat className="size-3" aria-hidden />
          </span>
          Ganti rasa / ukuran
        </li>
        <li className="flex items-center gap-1.5">
          <span className="grid h-5 w-6 place-items-center rounded border-2 border-dashed border-warn-dot/70 bg-warn-soft/60 text-warn">
            <Hourglass className="size-3" aria-hidden />
          </span>
          Filler kosong (order dikunci)
        </li>
        <li className="flex items-center gap-1.5">
          <span className="h-5 w-6 rounded border-2 border-dashed border-slate-300" />
          Posisi semula
        </li>
        <li className="flex items-center gap-1.5">
          <span className="h-5 w-6 rounded bg-brand ring-2 ring-danger ring-offset-1" />
          Lewat batas
        </li>
        <li className="flex items-center gap-1.5">
          <span className="h-5 w-6 rounded bg-brand outline-2 outline-offset-1 outline-warn-dot outline-dashed" />
          Bentrok AT bersama
        </li>
      </ul>

      {sel ? (
        <div className="flex flex-wrap items-center gap-x-4 gap-y-2 rounded-2xl bg-bg px-4 py-3 text-[13px]">
          <span className="size-3 rounded-full" style={{ background: sel.color }} />
          <b>
            {sel.id} · {sel.sku}
          </b>
          <span className="text-muted">{num(sel.qty)} pack</span>
          <span>
            {blockClock(sel.start)} → <b>{blockClock(sel.end)}</b>
          </span>
          <span className="text-muted">batas {blockClock(sel.due)}</span>
          {sel.late > 0 ? <Pill tone="danger">Telat {jam(sel.late)} jam</Pill> : <Pill tone="ok">Tepat waktu</Pill>}
          {clashIds.has(sel.id) && <Pill tone="warn">Bentrok AT bersama</Pill>}
          {byId[sel.id] && (byId[sel.id].lane !== sel.lane || byId[sel.id].start !== sel.start) && (
            <button
              type="button"
              onClick={() => onMove(sel.id, byId[sel.id].lane, byId[sel.id].start, false)}
              className="ml-auto inline-flex cursor-pointer items-center gap-1 text-xs font-bold text-brand hover:underline"
            >
              <RotateCcw className="size-3.5" aria-hidden /> Kembalikan order ini
            </button>
          )}
        </div>
      ) : (
        <p className="text-xs text-muted">Klik order untuk melihat detailnya. Geser kanvas ke samping untuk melihat jam berikutnya.</p>
      )}
    </div>
  )
}
