import { useEffect, useRef } from 'react'
import { CheckCircle2, Info, TriangleAlert } from 'lucide-react'
import { useLoadingBar } from 'react-top-loading-bar'
import { cn } from '@/lib/cn'
import { useToast } from '@/stores/toast'

const ICON = { ok: CheckCircle2, info: Info, danger: TriangleAlert }

export function Toaster() {
  const toasts = useToast((s) => s.toasts)
  const { start, complete } = useLoadingBar()
  const last = useRef(0)
  useEffect(() => {
    const newest = toasts.at(-1)?.id ?? 0
    if (newest <= last.current) return
    last.current = newest
    start('continuous', 30)
    setTimeout(complete, 350) // tanpa cleanup: toast berikutnya tidak boleh membatalkan "complete"
  }, [toasts, start, complete])
  return (
    <div aria-live="polite" className="pointer-events-none fixed inset-x-0 top-20 z-50 flex flex-col items-center gap-2 px-4 lg:top-24">
      {toasts.map((t) => {
        const Icon = ICON[t.tone]
        return (
          <div
            key={t.id}
            className={cn(
              'pointer-events-auto flex max-w-md items-center gap-2.5 rounded-2xl px-4 py-3 text-sm font-semibold text-white shadow-pop',
              t.tone === 'ok' && 'bg-ok',
              t.tone === 'info' && 'bg-navy',
              t.tone === 'danger' && 'bg-danger',
            )}
          >
            <Icon className="size-5 shrink-0" aria-hidden />
            {t.text}
          </div>
        )
      })}
    </div>
  )
}
