import { Check, Clock3, X } from 'lucide-react'
import { cn } from '@/lib/cn'

export type StepState = 'done' | 'active' | 'todo' | 'fail' | 'warn'
export interface Step {
  label: string
  time?: string
  state: StepState
  /** Jam perkiraan LactIQ (belum terjadi): ditampilkan dengan tanda ≈. */
  estimate?: boolean
}

const DOT: Record<StepState, string> = {
  done: 'bg-ok text-white',
  active: 'bg-brand text-white ring-4 ring-brand/20',
  todo: 'bg-white text-muted ring-2 ring-line',
  fail: 'bg-danger text-white',
  warn: 'bg-warn-dot text-white ring-4 ring-warn-dot/20',
}

export function Stepper({ steps, className }: { steps: Step[]; className?: string }) {
  return (
    <ol className={cn('flex overflow-x-auto pb-1', className)}>
      {steps.map((s, i) => (
        <li key={s.label} className="relative flex min-w-[92px] flex-1 flex-col items-center gap-1.5 text-center">
          {i > 0 && (
            <span className={cn('absolute top-[15px] right-1/2 h-[3px] w-full -translate-x-[15px]', s.state === 'todo' ? 'bg-line' : 'bg-ok')} aria-hidden />
          )}
          <span className={cn('relative z-10 grid size-[30px] place-items-center rounded-full text-xs font-extrabold', DOT[s.state])}>
            {s.state === 'done' && <Check className="size-4" />}
            {s.state === 'fail' && <X className="size-4" />}
            {s.state === 'warn' && <Clock3 className="size-4" />}
            {(s.state === 'active' || s.state === 'todo') && i + 1}
          </span>
          <span className={cn('text-xs font-bold', s.state === 'todo' ? 'text-muted' : s.state === 'fail' ? 'text-danger' : 'text-ink')}>{s.label}</span>
          {s.time && (
            <span className={cn('text-[11px]', s.state === 'warn' ? 'text-warn' : s.state === 'fail' ? 'text-danger' : 'text-muted', s.estimate && 'italic')}>
              {s.estimate ? `≈ ${s.time}` : s.time}
            </span>
          )}
        </li>
      ))}
    </ol>
  )
}
