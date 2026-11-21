import { useEffect, useRef, type ReactNode } from 'react'
import { X, type LucideIcon } from 'lucide-react'
import { cn } from '@/lib/cn'
import { TONE, type Tone } from './tone'

interface DialogProps {
  open: boolean
  onClose: () => void
  title: string
  sub?: string
  icon?: LucideIcon
  tone?: Tone
  size?: 'md' | 'lg' | 'xl'
  footer?: ReactNode
  children: ReactNode
}

/** <dialog> bawaan: fokus terkunci, Esc menutup, latar tidak bisa diklik. */
export function Dialog({ open, onClose, title, sub, icon: Icon, tone = 'brand', size = 'md', footer, children }: DialogProps) {
  const ref = useRef<HTMLDialogElement>(null)

  useEffect(() => {
    const d = ref.current
    if (!d) return
    if (open && !d.open) d.showModal()
    if (!open && d.open) d.close()
  }, [open])

  const t = TONE[tone]
  return (
    <dialog
      ref={ref}
      onClose={onClose}
      onClick={(e) => e.target === ref.current && onClose()}
      aria-labelledby="dialog-title"
      className={cn(
        'm-auto max-h-[92dvh] w-[calc(100%-1.5rem)] overflow-hidden rounded-[28px] bg-white p-0 text-ink shadow-pop',
        size === 'md' && 'max-w-xl',
        size === 'lg' && 'max-w-3xl',
        size === 'xl' && 'max-w-5xl',
      )}
    >
      {open && (
        <div className="flex max-h-[92dvh] flex-col">
          <header className="flex items-start gap-3 border-b border-line px-5 py-4 sm:px-7 sm:py-5">
            {Icon && (
              <span className={cn('grid size-11 shrink-0 place-items-center rounded-2xl', t.bg, t.fg)}>
                <Icon className="size-[22px]" aria-hidden />
              </span>
            )}
            <div className="min-w-0 flex-1">
              <h2 id="dialog-title" className="text-lg leading-snug font-extrabold sm:text-xl">
                {title}
              </h2>
              {sub && <p className="mt-0.5 text-[13px] text-muted">{sub}</p>}
            </div>
            <button
              type="button"
              onClick={onClose}
              className="grid size-9 cursor-pointer place-items-center rounded-full text-muted hover:bg-bg"
              aria-label="Tutup"
            >
              <X className="size-5" />
            </button>
          </header>
          <div className="flex-1 overflow-y-auto px-5 py-5 sm:px-7">{children}</div>
          {footer && <footer className="flex flex-wrap items-center justify-end gap-2 border-t border-line bg-bg/60 px-5 py-4 sm:px-7">{footer}</footer>}
        </div>
      )}
    </dialog>
  )
}
