import type { ReactNode } from 'react'
import { CircleCheck, TriangleAlert } from 'lucide-react'
import { Pill } from '@/components/ui/primitives'
import type { MilkCheck } from '@/lib/api'
import { cn } from '@/lib/cn'
import { liter, num } from '@/lib/format'

function Box({ label, value, note, tone, children }: { label: string; value: string; note?: string; tone?: 'ok' | 'danger'; children?: ReactNode }) {
  return (
    <div
      className={cn(
        'flex min-w-0 flex-col gap-1 rounded-2xl p-3.5 ring-1 sm:flex-[1_1_11rem]',
        tone === 'ok' ? 'bg-ok-soft ring-ok/30' : tone === 'danger' ? 'bg-danger-soft ring-danger/40' : 'bg-bg ring-line',
      )}
    >
      <span className="text-[11px] font-bold tracking-wide text-muted uppercase">{label}</span>
      <span className={cn('text-lg leading-tight font-extrabold', tone === 'ok' && 'text-ok', tone === 'danger' && 'text-danger')}>{value}</span>
      {note && <span className="text-xs text-muted">{note}</span>}
      {children}
    </div>
  )
}

const Op = ({ children }: { children: string }) => (
  <span className="grid size-8 shrink-0 place-items-center self-center rounded-full bg-white text-base font-extrabold text-muted ring-1 ring-line" aria-hidden>
    {children}
  </span>
)

/** Neraca susu seminggu sebagai rumus kotak. Semua angka dari backend. */
export function MilkSummary({ cek, action }: { cek: MilkCheck; action?: ReactNode }) {
  const m = cek.mundur_dari
  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-col items-stretch gap-2 sm:flex-row sm:flex-wrap" aria-label="Neraca susu minggu ini">
        <Box label="Sisa minggu lalu" value={liter(cek.sisa_minggu_lalu_l)} note={cek.sisa_perkiraan ? 'Tersedia − kebutuhan minggu lalu' : 'Isi tangki 1 Nov 06.00'}>
          {cek.sisa_perkiraan && (
            <Pill tone="warn" className="self-start">
              perkiraan sampai neraca volume ada
            </Pill>
          )}
        </Box>
        <Op>+</Op>
        <Box label="Sudah diterima" value={liter(cek.diterima_l)} note={`${num(cek.diterima_truk)} truk · volume resmi timbang keluar`} />
        <Op>+</Op>
        <Box label="Akan datang" value={liter(cek.akan_datang_l)} note={`${num(cek.akan_datang_truk)} truk · susu siap sebelum Minggu 06.00`} />
        <Op>−</Op>
        <Box label="Kebutuhan" value={liter(cek.kebutuhan_susu_l)}>
          <span className="text-xs text-muted">Plan minggu {cek.minggu}: {liter(cek.kebutuhan_plan_l)}</span>
          {m && (
            <span className="self-start rounded-lg bg-warn-soft px-2 py-1 text-xs font-bold text-warn">
              + Mundur dari minggu {m.minggu}: <span className="whitespace-nowrap">{liter(cek.kebutuhan_mundur_l)}</span>
            </span>
          )}
        </Box>
        <Op>=</Op>
        <Box
          label={cek.cukup ? 'Cukup' : 'Tidak cukup'}
          value={cek.cukup ? `Lebih ${liter(cek.selisih_l)}` : `Kurang ${liter(-cek.selisih_l)}`}
          note={cek.cukup ? 'Tidak perlu tindakan' : `≈ ${num(cek.saran_truk)} truk · setara ${num(cek.kurang_pack)} pack`}
          tone={cek.cukup ? 'ok' : 'danger'}
        />
      </div>
      {action && (
        <div
          className={cn(
            'flex flex-wrap items-center gap-3 rounded-2xl p-3.5 text-[13px] font-semibold',
            cek.cukup ? 'bg-ok-soft text-ok' : 'bg-danger-soft text-danger',
          )}
        >
          {cek.cukup ? <CircleCheck className="size-5 shrink-0" aria-hidden /> : <TriangleAlert className="size-5 shrink-0" aria-hidden />}
          <span className="min-w-48 flex-1">
            {cek.cukup ? `Susu minggu ${cek.minggu} cukup, lebih ${liter(cek.selisih_l)}.` : `Susu minggu ${cek.minggu} kurang ${liter(-cek.selisih_l)}.`}
          </span>
          {action}
        </div>
      )}
    </div>
  )
}
