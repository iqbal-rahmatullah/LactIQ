import { ChevronRight, Info } from 'lucide-react'
import { Pill } from '@/components/ui/primitives'
import { cn } from '@/lib/cn'
import { num } from '@/lib/format'
import { TRACE } from '@/mocks/reports'

export function Composition({ suspectKey }: { suspectKey?: string | null }) {
  const total = TRACE.liquidL
  return (
    <div className="flex flex-col gap-4">
      <div className="flex h-10 gap-1 overflow-hidden rounded-xl">
        {TRACE.sources.map((s) => {
          const p = Math.round((s.liters / total) * 100)
          return (
            <div key={s.label} className="flex items-center justify-center text-xs font-extrabold text-white" style={{ flex: s.liters, background: s.color }}>
              {p >= 15 ? `${s.label} · ${p}%` : `${p}%`}
            </div>
          )
        })}
      </div>
      <ul className="flex flex-col gap-2">
        {TRACE.sources.map((s) => {
          const p = Math.round((s.liters / total) * 100)
          return (
            <li
              key={s.label}
              className={cn(
                'grid items-center gap-2 rounded-2xl p-3 sm:grid-cols-[150px_1fr_90px_50px_auto]',
                suspectKey === s.key ? 'bg-danger-soft' : 'bg-bg',
              )}
            >
              <span className="flex items-center gap-2 text-[13px] font-extrabold">
                <span className="size-3 rounded-full" style={{ background: s.color }} />
                {s.label}
              </span>
              <span className="flex flex-wrap items-center gap-1">
                {s.path.map((x, i) => (
                  <span key={x} className="flex items-center gap-1">
                    {i > 0 && <ChevronRight className="size-3 text-slate-400" aria-hidden />}
                    <span className="rounded-lg bg-white px-2 py-1 text-[11px] font-bold ring-1 ring-line">{x}</span>
                  </span>
                ))}
              </span>
              <span className="text-[13px] font-extrabold">{num(s.liters)} L</span>
              <span className="text-[13px] font-extrabold" style={{ color: s.color }}>
                {p}%
              </span>
              <span>
                {suspectKey === s.key ? (
                  <Pill tone="danger">Diduga bermasalah</Pill>
                ) : s.nonMilk ? (
                  <Pill tone="idle">Bukan susu</Pill>
                ) : (
                  <Pill tone="ok">Normal</Pill>
                )}
              </span>
            </li>
          )
        })}
      </ul>
      <p className="flex items-start gap-2 rounded-2xl bg-brand-soft p-3 text-xs font-semibold text-brand">
        <Info className="mt-0.5 size-4 shrink-0" aria-hidden />
        SFP-02 berisi campuran T-02 dan T-01, jadi porsinya dibagi sesuai liter yang masuk. Persentase dihitung dari catatan transfer antar tangki.
      </p>
    </div>
  )
}
