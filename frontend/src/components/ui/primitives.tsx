import type { ComponentProps, ReactNode } from 'react'
import type { LucideIcon } from 'lucide-react'
import { Link } from 'react-router'
import { cn } from '@/lib/cn'
import { TONE, type Tone } from './tone'

type ButtonVariant = 'primary' | 'secondary' | 'danger' | 'ghost' | 'soft'
const BTN: Record<ButtonVariant, string> = {
  primary: 'bg-brand text-white shadow-[0_8px_20px_-8px_rgb(20_100_250/0.6)] hover:bg-brand-strong',
  secondary: 'bg-white text-ink ring-1 ring-line hover:bg-bg',
  danger: 'bg-danger text-white shadow-[0_8px_20px_-8px_rgb(229_72_77/0.6)] hover:brightness-95',
  ghost: 'text-ink hover:bg-bg',
  soft: 'bg-brand-soft text-brand hover:bg-brand/15',
}

interface ButtonProps extends ComponentProps<'button'> {
  variant?: ButtonVariant
  size?: 'sm' | 'md'
  icon?: LucideIcon
}

const buttonClass = (variant: ButtonVariant, size: 'sm' | 'md', className?: string) =>
  cn(
    'inline-flex shrink-0 cursor-pointer items-center justify-center gap-2 rounded-full font-bold whitespace-nowrap transition active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-50',
    size === 'md' ? 'h-11 px-5 text-sm' : 'h-9 px-4 text-[13px]',
    BTN[variant],
    className,
  )

/** Tautan yang tampil seperti tombol (jangan bungkus <Button> dengan <Link>). */
export function ButtonLink({
  to,
  variant = 'primary',
  size = 'md',
  icon: Icon,
  className,
  children,
}: {
  to: string
  variant?: ButtonVariant
  size?: 'sm' | 'md'
  icon?: LucideIcon
  className?: string
  children: ReactNode
}) {
  return (
    <Link to={to} className={buttonClass(variant, size, className)}>
      {Icon && <Icon className={size === 'md' ? 'size-[18px]' : 'size-4'} aria-hidden />}
      {children}
    </Link>
  )
}

export function Button({ variant = 'primary', size = 'md', icon: Icon, className, children, ...rest }: ButtonProps) {
  return (
    <button type="button" className={buttonClass(variant, size, className)} {...rest}>
      {Icon && <Icon className={size === 'md' ? 'size-[18px]' : 'size-4'} aria-hidden />}
      {children}
    </button>
  )
}

export function Card({ className, ...rest }: ComponentProps<'section'>) {
  return <section className={cn('rounded-card bg-card p-5 shadow-card ring-1 ring-line/60 sm:p-6', className)} {...rest} />
}

export function CardTitle({
  icon: Icon,
  title,
  sub,
  right,
  className,
}: {
  icon?: LucideIcon
  title: string
  sub?: string
  right?: ReactNode
  className?: string
}) {
  return (
    <div className={cn('mb-4 flex flex-wrap items-start gap-3', className)}>
      {Icon && (
        <span className="grid size-9 shrink-0 place-items-center rounded-xl bg-brand-soft text-brand">
          <Icon className="size-[18px]" aria-hidden />
        </span>
      )}
      {/* basis 14rem: kalau sempit, konten kanan turun ke baris baru alih-alih memeras judul */}
      <div className="min-w-0 flex-[1_1_14rem]">
        <h2 className="text-base leading-tight font-extrabold">{title}</h2>
        {sub && <p className="mt-0.5 text-[13px] text-muted">{sub}</p>}
      </div>
      {right}
    </div>
  )
}

export function Pill({
  tone = 'idle',
  icon: Icon,
  children,
  className,
  solid,
}: {
  tone?: Tone
  icon?: LucideIcon
  children: ReactNode
  className?: string
  solid?: boolean
}) {
  const t = TONE[tone]
  return (
    <span
      className={cn(
        'inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[11px] leading-none font-bold whitespace-nowrap',
        solid ? cn(t.dot, 'text-white') : cn(t.bg, t.fg),
        className,
      )}
    >
      {Icon && <Icon className="size-3.5" aria-hidden />}
      {children}
    </span>
  )
}

export function Dot({ tone = 'ok', pulse, className }: { tone?: Tone; pulse?: boolean; className?: string }) {
  return <span className={cn('inline-block size-2 shrink-0 rounded-full', TONE[tone].dot, pulse && 'animate-pulse-soft', className)} />
}

export function Kpi({
  icon: Icon,
  label,
  value,
  sub,
  tone = 'brand',
  emphasize,
}: {
  icon: LucideIcon
  label: string
  value: string
  sub?: string
  tone?: Tone
  emphasize?: boolean
}) {
  const t = TONE[tone]
  return (
    <Card className="flex flex-col gap-3 p-4 sm:p-5">
      <div className="flex items-center gap-2.5">
        <span className={cn('grid size-9 place-items-center rounded-xl', t.bg, t.fg)}>
          <Icon className="size-[18px]" aria-hidden />
        </span>
        <span className="text-[13px] font-semibold text-muted">{label}</span>
      </div>
      <div className={cn('text-[26px] leading-none font-extrabold tracking-tight', emphasize && t.fg)}>{value}</div>
      {sub && <p className="text-xs text-muted">{sub}</p>}
    </Card>
  )
}

export function Progress({ value, color, className }: { value: number; color?: string; className?: string }) {
  return (
    <div
      className={cn('h-2 w-full overflow-hidden rounded-full bg-slate-200/80', className)}
      role="progressbar"
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={Math.round(value * 100)}
    >
      <div className="h-full rounded-full bg-brand transition-[width] duration-500" style={{ width: `${Math.min(100, value * 100)}%`, background: color }} />
    </div>
  )
}

export function Field({
  label,
  value,
  icon: Icon,
  note,
  tone,
  right,
}: {
  label: string
  value: ReactNode
  icon?: LucideIcon
  note?: string
  tone?: Tone
  right?: ReactNode
}) {
  return (
    <div className="rounded-2xl bg-bg p-3.5">
      <div className="text-[11px] font-bold tracking-wide text-muted uppercase">{label}</div>
      <div className={cn('mt-1 flex items-center gap-2 text-lg font-extrabold', tone && TONE[tone].fg)}>
        {Icon && <Icon className="size-[18px]" aria-hidden />}
        {value}
        {right}
      </div>
      {note && <p className="mt-1 text-xs text-muted">{note}</p>}
    </div>
  )
}

export function Segmented<T extends string>({
  value,
  onChange,
  options,
  className,
  label,
}: {
  value: T
  onChange: (v: T) => void
  options: { value: T; label: string; icon?: LucideIcon; tone?: Tone }[]
  className?: string
  label: string
}) {
  return (
    <div role="radiogroup" aria-label={label} className={cn('inline-flex gap-1 rounded-2xl bg-bg p-1', className)}>
      {options.map((o) => {
        const on = o.value === value
        const Icon = o.icon
        return (
          <button
            key={o.value}
            type="button"
            role="radio"
            aria-checked={on}
            onClick={() => onChange(o.value)}
            className={cn(
              'inline-flex flex-1 cursor-pointer items-center justify-center gap-1.5 rounded-xl px-3.5 py-2 text-[13px] font-bold whitespace-nowrap transition',
              on ? cn('bg-white shadow-sm', o.tone ? TONE[o.tone].fg : 'text-brand') : 'text-muted hover:text-ink',
            )}
          >
            {Icon && <Icon className="size-4" aria-hidden />}
            {o.label}
          </button>
        )
      })}
    </div>
  )
}

export function ChoiceChips({ options, value, onChange, label }: { options: string[]; value: string; onChange: (v: string) => void; label: string }) {
  return (
    <div role="radiogroup" aria-label={label} className="flex flex-wrap gap-2">
      {options.map((o) => (
        <button
          key={o}
          type="button"
          role="radio"
          aria-checked={o === value}
          onClick={() => onChange(o)}
          className={cn(
            'cursor-pointer rounded-full px-3.5 py-2 text-[13px] font-bold ring-1 transition',
            o === value ? 'bg-brand text-white ring-brand' : 'bg-white text-ink ring-line hover:ring-brand/40',
          )}
        >
          {o}
        </button>
      ))}
    </div>
  )
}

export function ReasonChips({
  options,
  value,
  onChange,
  other,
  onOtherChange,
  label,
}: {
  options: string[]
  value: string
  onChange: (v: string) => void
  other: string
  onOtherChange: (v: string) => void
  label: string
}) {
  return (
    <div className="flex flex-col gap-2">
      <ChoiceChips label={label} options={options} value={value} onChange={onChange} />
      {value === 'Lainnya' && (
        <input
          autoFocus
          value={other}
          onChange={(e) => onOtherChange(e.target.value)}
          placeholder="Tulis alasannya"
          aria-label={`${label}: lainnya`}
          className="h-11 w-full rounded-2xl bg-white px-4 text-sm ring-1 ring-line outline-none focus:ring-2 focus:ring-brand"
        />
      )}
    </div>
  )
}

export function Banner({
  tone = 'brand',
  icon: Icon,
  title,
  children,
  actions,
  className,
}: {
  tone?: Tone
  icon: LucideIcon
  title: string
  children?: ReactNode
  actions?: ReactNode
  className?: string
}) {
  const t = TONE[tone]
  return (
    <div className={cn('flex flex-col gap-3 rounded-3xl p-4 ring-1 sm:flex-row sm:items-center sm:p-5', t.bg, t.ring, className)}>
      <div className="flex min-w-0 flex-1 items-start gap-3">
        <Icon className={cn('mt-0.5 size-6 shrink-0', t.fg)} aria-hidden />
        <div className="min-w-0">
          <p className={cn('font-extrabold', tone === 'brand' ? 'text-ink' : t.fg)}>{title}</p>
          {children && <div className="mt-0.5 text-[13px] text-muted">{children}</div>}
        </div>
      </div>
      {actions && <div className="flex flex-wrap gap-2">{actions}</div>}
    </div>
  )
}

export function MachineImg({ file, alt, className }: { file: string; alt: string; className?: string }) {
  return <img src={`/machines/${file}`} alt={alt} className={cn('object-contain', className)} draggable={false} />
}
