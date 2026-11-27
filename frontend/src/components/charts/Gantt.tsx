import { Fragment } from 'react'
import { cn } from '@/lib/cn'
import type { GanttBlock, GanttGroup, GanttRow } from '@/types/domain'
import { MachineImg } from '@/components/ui/primitives'

interface GanttProps {
  groups?: GanttGroup[]
  rows?: GanttRow[]
  start: number
  end: number
  step: number
  axisLabel?: (h: number) => string
  now?: number
  /** Lebar minimum area waktu (px) supaya tetap terbaca di layar kecil; sisanya bisa digeser. */
  minWidth?: number
  rowHeight?: number
  onBlockClick?: (row: GanttRow, block: GanttBlock) => void
}

const defaultAxis = (h: number) => `${String(Math.floor(h) % 24).padStart(2, '0')}.00`

function Block({ b, start, span, onClick }: { b: GanttBlock; start: number; span: number; onClick?: () => void }) {
  // blok yang mulai sebelum / berakhir sesudah jendela waktu dipotong supaya tidak meluber ke kolom nama
  const from = Math.max(b.start, start)
  const to = Math.min(b.end, start + span)
  if (to <= from) return null
  const left = ((from - start) / span) * 100
  const width = Math.max(0.6, ((to - from) / span) * 100)
  const cutLeft = b.start < start
  const cutRight = b.end > start + span
  const isTruck = b.variant === 'truck'
  return (
    <button
      type="button"
      onClick={onClick}
      title={`${b.label ?? ''}${cutLeft ? ' (lanjutan dari sebelumnya)' : ''}${cutRight ? ' (berlanjut)' : ''}`}
      className={cn(
        'absolute top-1 bottom-1 flex cursor-pointer items-center justify-center overflow-hidden rounded-md px-1.5 text-[11px] font-bold text-white transition hover:brightness-110 focus-visible:z-10',
        b.variant === 'new' && 'ring-2 ring-navy ring-offset-1',
        b.variant === 'ghost' && 'border-2 border-dashed border-slate-400 bg-transparent! text-muted',
        b.variant === 'down' && 'bg-[repeating-linear-gradient(135deg,#E5484D_0_8px,#F07A7E_8px_16px)]',
        b.variant === 'cip' && 'text-[10px] text-white/90',
        b.variant === 'prep' && 'bg-[repeating-linear-gradient(135deg,#CBD5E1_0_6px,#E2E8F0_6px_12px)] text-[10px] text-slate-700',
        isTruck && 'overflow-visible',
        cutLeft && 'rounded-l-none border-l-2 border-dashed border-white/80',
        cutRight && 'rounded-r-none border-r-2 border-dashed border-white/80',
      )}
      style={{ left: `${left}%`, width: `${width}%`, background: b.variant === 'down' || b.variant === 'ghost' || b.variant === 'prep' ? undefined : b.color }}
    >
      {isTruck ? (
        <span className="absolute left-[calc(100%+4px)] text-[10px] whitespace-nowrap text-slate-600">{b.label}</span>
      ) : (
        <span className="truncate">{b.label}</span>
      )}
    </button>
  )
}

export function Gantt({ groups, rows, start, end, step, axisLabel = defaultAxis, now, minWidth = 640, rowHeight = 34, onBlockClick }: GanttProps) {
  const span = end - start
  const ticks: number[] = []
  for (let h = start; h <= end; h += step) ticks.push(h)
  const all: GanttGroup[] = groups ?? [{ title: '', img: '', rows: rows ?? [] }]

  return (
    <div className="overflow-x-auto">
      <div className="grid grid-cols-[96px_1fr] gap-x-2 sm:grid-cols-[112px_1fr]" style={{ minWidth: minWidth + 112 }}>
        <div />
        <div className="relative mb-1 h-5">
          {ticks.map((h) => (
            <span
              key={h}
              className="absolute -translate-x-1/2 text-[11px] font-semibold whitespace-nowrap text-muted first:translate-x-0 last:-translate-x-full"
              style={{ left: `${((h - start) / span) * 100}%` }}
            >
              {axisLabel(h)}
            </span>
          ))}
        </div>
        {all.map((g) => (
          <Fragment key={g.title || 'rows'}>
            {g.title && (
              <div className="col-span-2 mt-3 mb-1 flex items-center gap-2 first:mt-0">
                {g.img && <MachineImg file={g.img} alt="" className="h-5 w-7" />}
                <span className="text-[11px] font-extrabold tracking-wide text-muted uppercase">{g.title}</span>
              </div>
            )}
            {g.rows.map((r) => (
              <Fragment key={r.id}>
                <div className={cn('flex items-center gap-1.5 truncate text-xs font-extrabold', r.muted && 'text-danger')} style={{ height: rowHeight + 6 }}>
                  {r.img && <MachineImg file={r.img} alt="" className="h-5 w-7 shrink-0" />}
                  <span className="truncate">{r.label}</span>
                </div>
                <div className="relative my-[3px] overflow-hidden rounded-lg bg-[#EEF2F9]" style={{ height: rowHeight }}>
                  {ticks.slice(1, -1).map((h) => (
                    <span key={h} className="absolute inset-y-0 w-px bg-white" style={{ left: `${((h - start) / span) * 100}%` }} />
                  ))}
                  {r.blocks.map((b, i) => (
                    <Block key={i} b={b} start={start} span={span} onClick={onBlockClick ? () => onBlockClick(r, b) : undefined} />
                  ))}
                  {now !== undefined && <span className="absolute inset-y-0 z-10 w-0.5 bg-danger" style={{ left: `${((now - start) / span) * 100}%` }} />}
                </div>
              </Fragment>
            ))}
          </Fragment>
        ))}
      </div>
    </div>
  )
}
