import { ArrowRight, CircleCheck, Droplets, ListChecks, Sparkles, TriangleAlert } from 'lucide-react'
import { Button, Kpi, Pill } from '@/components/ui/primitives'
import { Dialog } from '@/components/ui/Dialog'
import { cn } from '@/lib/cn'
import { BOARD_LANES, blockClock } from '@/mocks/schedule'
import { AiSummary } from '@/features/assistant/AiSummary'
import type { Change, Plan } from './reflow'

const laneLabel = (id: string) => BOARD_LANES.find((l) => l.id === id)?.label ?? id
const delta = (h: number) => {
  const m = Math.round(h * 60)
  if (!m) return 'tetap'
  const abs = Math.abs(m)
  return `${m > 0 ? '+' : '−'}${abs >= 60 ? `${Math.floor(abs / 60)} j ` : ''}${abs % 60 ? `${abs % 60} m` : ''}`.trim()
}
const lateText = (late: number) => (late > 0 ? `Telat ${String(Math.round(late * 10) / 10).replace('.', ',')} j` : 'Tepat waktu')

interface Props {
  open: boolean
  onClose: () => void
  title: string
  before: Plan
  after: Plan
  changes: Change[]
  action: { label: string; onClick: () => void; disabled?: boolean }
}

/** Detail usulan dari pergeseran jadwal: apa yang dipindah, apa yang ikut bergeser, dan dampaknya. */
export function ChangeDialog({ open, onClose, title, before, after, changes, action }: Props) {
  const axis = Math.ceil(Math.max(66, ...changes.flatMap((c) => [c.before.end, c.after.end])) / 6) * 6
  const at = (h: number) => `${(h / axis) * 100}%`
  const manual = changes.filter((c) => c.manual).length
  const lateNow = changes.filter((c) => c.after.late > 0).map((c) => c.after.id)
  return (
    <Dialog
      open={open}
      onClose={onClose}
      size="xl"
      icon={Sparkles}
      title={title}
      sub="Jadwal yang berlaku tidak berubah sampai usulan disetujui."
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            Tutup
          </Button>
          <Button icon={CircleCheck} disabled={action.disabled} onClick={action.onClick}>
            {action.label}
          </Button>
        </>
      }
    >
      <div className="flex flex-col gap-5">
        {changes.length > 0 && (
          <AiSummary
            text={`${manual} order dipindah manual${changes.length - manual ? ` dan ${changes.length - manual} order ikut bergeser` : ''}. Order tepat waktu ${before.onTime} → ${after.onTime}${lateNow.length ? ` (yang telat: ${lateNow.join(', ')})` : ''}. CIP & ganti produk ${before.changeovers} → ${after.changeovers}.${after.clashes.length ? ` Ada ${after.clashes.length} bentrok aseptic tank yang harus diselesaikan dulu.` : ''}`}
            advice={
              after.clashes.length
                ? 'pindahkan salah satu order yang bentrok sebelum diusulkan.'
                : lateNow.length
                  ? `cek ${lateNow.join(', ')}; coba lini lain atau urutan lain supaya tidak telat.`
                  : 'aman diusulkan.'
            }
          />
        )}
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          <Kpi
            icon={CircleCheck}
            label="Order tepat waktu"
            value={`${before.onTime} → ${after.onTime}`}
            sub={`dari ${after.orders.length} order`}
            tone={after.onTime < before.onTime ? 'danger' : 'ok'}
          />
          <Kpi icon={Droplets} label="CIP & ganti produk" value={`${before.changeovers} → ${after.changeovers}`} sub="Di filler" tone="idle" />
          <Kpi
            icon={ListChecks}
            label="Order berubah"
            value={`${changes.length}`}
            sub={`${manual} dipindah, ${changes.length - manual} ikut bergeser`}
            tone="brand"
          />
          <Kpi
            icon={TriangleAlert}
            label="Bentrok AT bersama"
            value={`${after.clashes.length}`}
            sub={after.clashes.length ? after.clashes.map(([a, b]) => `${a} & ${b}`).join(', ') : 'Tidak ada'}
            tone={after.clashes.length ? 'danger' : 'ok'}
          />
        </div>

        {changes.length === 0 ? (
          <p className="rounded-2xl bg-bg p-4 text-[13px] text-muted">Belum ada order yang berubah.</p>
        ) : (
          <section>
            <h3 className="mb-2 text-[11px] font-extrabold tracking-wide text-muted uppercase">Yang berubah</h3>
            <ul className="flex flex-col gap-2">
              {changes.map((c) => {
                const { before: b, after: a } = c
                return (
                  <li key={a.id} className={cn('rounded-2xl p-3.5 ring-1', a.late > 0 ? 'bg-danger-soft ring-danger/30' : 'bg-bg ring-transparent')}>
                    <div className="flex flex-wrap items-center gap-2 text-[13px]">
                      <span className="size-3 rounded-full" style={{ background: a.color }} />
                      <b>
                        {a.id} · {a.sku}
                      </b>
                      <Pill tone={c.manual ? 'violet' : 'idle'}>{c.cause}</Pill>
                      {b.lane !== a.lane && (
                        <Pill tone="brand">
                          {laneLabel(b.lane)} → {laneLabel(a.lane)}
                        </Pill>
                      )}
                      <Pill tone={a.late > 0 ? 'danger' : 'ok'} className="ml-auto">
                        {b.late !== a.late ? `${lateText(b.late)} → ${lateText(a.late)}` : lateText(a.late)}
                      </Pill>
                    </div>
                    <div className="mt-2 grid gap-x-4 gap-y-1 text-xs sm:grid-cols-2">
                      <span className="flex flex-wrap items-center gap-1.5">
                        <span className="text-muted">Mulai</span> {blockClock(b.start)} <ArrowRight className="size-3 text-brand" aria-hidden />{' '}
                        <b>{blockClock(a.start)}</b>
                        <span className="text-muted">({delta(a.start - b.start)})</span>
                      </span>
                      <span className="flex flex-wrap items-center gap-1.5">
                        <span className="text-muted">Selesai</span> {blockClock(b.end)} <ArrowRight className="size-3 text-brand" aria-hidden />{' '}
                        <b>{blockClock(a.end)}</b>
                        <span className="text-muted">
                          ({delta(a.end - b.end)}) · batas {blockClock(a.due)}
                        </span>
                      </span>
                    </div>
                    {/* bar sebelum (putus-putus) dan sesudah (berwarna) di sumbu waktu yang sama */}
                    <div className="relative mt-2.5 h-6 rounded-md bg-white">
                      <span
                        className="absolute top-0.5 h-2 rounded-sm border border-dashed border-slate-400"
                        style={{ left: at(b.start), width: at(b.end - b.start) }}
                        title="Sebelum"
                      />
                      <span
                        className="absolute bottom-0.5 h-2.5 rounded-sm"
                        style={{ left: at(a.start), width: at(a.end - a.start), background: a.color }}
                        title="Sesudah"
                      />
                      <span className="absolute inset-y-0 w-0.5 bg-danger/70" style={{ left: at(a.due) }} title="Batas" />
                    </div>
                  </li>
                )
              })}
            </ul>
            <p className="mt-2 text-[11px] text-muted">Bar putus-putus = sebelum · bar berwarna = sesudah · garis merah = batas order.</p>
          </section>
        )}
      </div>
    </Dialog>
  )
}
