import { CircleCheck, Clock3, Factory, FlaskConical, ShieldCheck, Sparkles, TriangleAlert } from 'lucide-react'
import { Kpi, MachineImg, Pill } from '@/components/ui/primitives'
import { cn } from '@/lib/cn'
import { jam, num } from '@/lib/format'
import type { Proposal } from '@/stores/production'
import { AiSummary } from '@/features/assistant/AiSummary'
import { useReceiving } from '@/stores/receiving'
import { BUFFER_H, dueHour, labOptions, lateImpact, type LabOption } from './receivingPlan'

const AXIS = [6, 24] as const
const at = (h: number) => `${((Math.min(Math.max(h, AXIS[0]), AXIS[1]) - AXIS[0]) / (AXIS[1] - AXIS[0])) * 100}%`

function Why({ items }: { items: string[] }) {
  return (
    <section className="rounded-2xl bg-bg p-4">
      <h3 className="mb-1.5 flex items-center gap-1.5 text-[11px] font-extrabold tracking-wide text-muted uppercase">
        <Sparkles className="size-3.5 text-brand" aria-hidden /> Kenapa begini
      </h3>
      <ul className="list-disc space-y-1 pl-5 text-[13px] leading-relaxed">
        {items.map((t) => (
          <li key={t}>{t}</li>
        ))}
      </ul>
    </section>
  )
}

export function LateTruckBody({ p }: { p: Extract<Proposal, { kind: 'truk-telat' }> }) {
  const truck = useReceiving((s) => s.trucks.find((t) => t.id === p.truckId))
  if (!truck) return null
  const r = lateImpact(truck, p.lateMin)
  return (
    <div className="flex flex-col gap-5">
      <AiSummary
        text={`${truck.id} (${truck.farm}) tiba ${jam(r.eta)}, telat ${p.lateMin} menit dari jadwal ${truck.scheduledAt}. ${BUFFER_H * 60} menit pertama ditutup stok ${truck.targetTank}, ${r.shift ? `jadi ${r.order.id} hanya mundur ${Math.round(r.shift * 60)} menit dan selesai ${jam(r.newEnd)}` : `jadi tidak ada order yang bergeser`}${r.late ? `, lewat batas ${r.order.due}.` : `; ${r.order.id} tetap selesai sebelum batas ${r.order.due}.`}`}
        advice={r.late ? 'setujui dan bawa sisa ke blok berikutnya, atau tambah jam kerja.' : 'setujui; dampaknya kecil.'}
      />
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Kpi icon={Clock3} label="Tiba telat" value={`${p.lateMin} menit`} sub={`Jadwal ${truck.scheduledAt} → tiba ${jam(r.eta)} (aktual)`} tone="warn" />
        <Kpi
          icon={Factory}
          label="Order terdampak"
          value={r.order.id}
          sub={r.shift ? `Selesai ${r.order.end} → ${jam(r.newEnd)}` : 'Tidak bergeser'}
          tone={r.shift ? 'warn' : 'ok'}
        />
        <Kpi icon={ShieldCheck} label="Ditutup stok tangki" value={`${BUFFER_H * 60} menit`} sub={`Stok ${truck.targetTank} jalan dulu`} tone="brand" />
        <Kpi
          icon={r.late ? TriangleAlert : CircleCheck}
          label="Order tepat waktu"
          value={r.late ? 'Tidak' : 'Ya'}
          sub={`Batas ${r.order.due}`}
          tone={r.late ? 'danger' : 'ok'}
          emphasize={r.late}
        />
      </div>

      <section className="rounded-2xl bg-white p-4 ring-1 ring-line">
        <h3 className="mb-10 text-[13px] font-extrabold">Kedatangan {truck.id} hari ini</h3>
        <div className="relative mx-2 h-3 rounded-full bg-bg">
          <span
            className="absolute inset-y-0 rounded-full bg-ok/25"
            style={{ left: at(r.sched), width: `calc(${at(r.sched + BUFFER_H)} - ${at(r.sched)})` }}
            title="Ditutup stok tangki"
          />
          <span
            className="absolute inset-y-0 rounded-full bg-warn-dot"
            style={{ left: at(r.sched + BUFFER_H), width: `calc(${at(Math.max(r.eta, r.sched + BUFFER_H))} - ${at(r.sched + BUFFER_H)})` }}
          />
          <span
            className="absolute top-1/2 size-3.5 -translate-x-1/2 -translate-y-1/2 rounded-full bg-slate-400 ring-2 ring-white"
            style={{ left: at(r.sched) }}
          >
            <span className="absolute top-5 left-1/2 -translate-x-1/2 text-[11px] font-bold whitespace-nowrap text-muted">Jadwal {truck.scheduledAt}</span>
          </span>
          <span className="absolute top-1/2 -translate-x-1/2 -translate-y-[85%]" style={{ left: at(r.eta) }}>
            <MachineImg file="truk.png" alt="" className="h-7 w-16" />
            <span
              className={cn('absolute top-12 left-1/2 -translate-x-1/2 text-[11px] font-extrabold whitespace-nowrap', r.late ? 'text-danger' : 'text-warn')}
            >
              Tiba {jam(r.eta)} (aktual)
            </span>
          </span>
        </div>
        <div className="mx-2 mt-12 flex justify-between text-[10px] font-semibold text-muted">
          {[6, 9, 12, 15, 18, 21, 24].map((h) => (
            <span key={h}>{String(h % 24).padStart(2, '0')}.00</span>
          ))}
        </div>
        <p className="mt-2 flex items-center gap-1.5 text-[11px] text-muted">
          <span className="inline-block h-2 w-5 rounded-full bg-ok/25" /> ditutup stok tangki
          <span className="ml-3 inline-block h-2 w-5 rounded-full bg-warn-dot" /> menggeser jadwal
        </p>
      </section>

      <Why
        items={[
          `Stok di ${truck.targetTank} cukup untuk ${BUFFER_H * 60} menit produksi, jadi telat ${BUFFER_H * 60} menit pertama tidak menggeser order.`,
          r.shift ? `${r.order.id} mulai mundur ${Math.round(r.shift * 60)} menit dan selesai ${jam(r.newEnd)}.` : 'Tidak ada order yang bergeser.',
          r.late
            ? `Setelah digeser, ${r.order.id} lewat batas ${r.order.due}. Pertimbangkan tambah jam kerja atau bawa sisa ke blok berikutnya.`
            : `${r.order.id} tetap selesai sebelum batas ${r.order.due}.`,
        ]}
      />
    </div>
  )
}

export function LabFailBody({
  p,
  choice,
  onChoice,
}: {
  p: Extract<Proposal, { kind: 'lab-gagal' }>
  choice: LabOption['id'] | null
  onChoice: (c: LabOption['id']) => void
}) {
  const truck = useReceiving((s) => s.trucks.find((t) => t.id === p.truckId))
  if (!truck) return null
  const { order, shortL, options, recommended } = labOptions(truck)
  const due = dueHour(order)
  const dueLeft = due === null ? 'Bukan hari ini' : `${Math.floor(due - 10.5)} j ${Math.round(((due - 10.5) % 1) * 60)} m`
  return (
    <div className="flex flex-col gap-5">
      <AiSummary
        text={`Muatan ${truck.id} (${num(shortL)} L) tidak lolos lab: ${p.reason.toLowerCase()}. ${truck.targetTank} kekurangan susu untuk ${order.id}. ${options
          .map(
            (o) =>
              `Opsi ${o.id} (${o.title.toLowerCase()}): ${order.id} selesai ${jam(o.endH)}${o.packs < order.qtyPack ? `, jadi ${num(o.packs)} pack` : ''}${o.ok ? '' : ', lewat batas'}.`,
          )
          .join(' ')}`}
        advice={`opsi ${recommended}, karena ${recommended === 'C' ? 'tidak ada truk yang tiba sebelum batas' : 'order tetap penuh dan selesai sebelum batas'}.`}
      />
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Kpi icon={FlaskConical} label="Susu ditolak" value={`${num(shortL)} L`} sub={`${truck.id} · ${truck.farm} · ${p.reason}`} tone="danger" />
        <Kpi icon={Factory} label="Order berisiko" value={order.id} sub={`${order.sku} · batas ${order.due}`} tone="warn" />
        <Kpi icon={Clock3} label="Waktu ke batas order" value={dueLeft} sub={`Batas ${order.due}`} tone="warn" />
        <Kpi icon={CircleCheck} label="Bay & tangki" value="Dibebaskan" sub={`${truck.bay ?? 'Bay'} siap truk berikutnya`} tone="ok" />
      </div>

      <section>
        <h3 className="mb-2 text-[11px] font-extrabold tracking-wide text-muted uppercase">Pilih cara menutup kekurangan susu</h3>
        <div className="grid gap-3 sm:grid-cols-3" role="radiogroup" aria-label="Opsi">
          {options.map((o) => {
            const on = (choice ?? recommended) === o.id
            return (
              <button
                key={o.id}
                type="button"
                role="radio"
                aria-checked={on}
                onClick={() => onChoice(o.id)}
                className={cn(
                  'relative flex cursor-pointer flex-col gap-2 rounded-2xl p-4 text-left ring-2 transition',
                  on ? 'bg-brand-soft ring-brand' : 'bg-white ring-line hover:ring-brand/40',
                )}
              >
                {o.id === recommended && (
                  <Pill tone="brand" solid className="absolute -top-2.5 right-3">
                    Disarankan
                  </Pill>
                )}
                <span className="flex items-center gap-2">
                  <span className={cn('grid size-7 place-items-center rounded-full text-sm font-extrabold', on ? 'bg-brand text-white' : 'bg-bg')}>{o.id}</span>
                  <span className="font-extrabold">{o.title}</span>
                </span>
                {o.trucks.length > 0 && (
                  <span className="flex gap-1">
                    {o.trucks.map((t) => (
                      <MachineImg key={t.id} file="truk.png" alt="" className="h-6 w-14" />
                    ))}
                  </span>
                )}
                <span className="text-xs text-muted">{o.detail}</span>
                <span className="mt-auto flex flex-wrap gap-1.5 pt-1">
                  <Pill tone={o.ok ? 'ok' : 'danger'}>
                    {order.id} selesai {jam(o.endH)}
                  </Pill>
                  <Pill tone={o.packs < order.qtyPack ? 'warn' : 'idle'}>{num(o.packs)} pack</Pill>
                </span>
              </button>
            )
          })}
        </div>
      </section>

      <Why
        items={[
          `Muatan ${truck.id} tidak dibongkar, jadi ${truck.targetTank} kekurangan ${num(shortL)} L untuk ${order.id}.`,
          'Opsi A dan B menambah truk baru; setelah disetujui, truknya muncul di Penerimaan.',
          `Opsi C tidak butuh susu baru, tapi ${order.id} dikurangi dan sisanya dibawa ke blok berikutnya.`,
        ]}
      />
    </div>
  )
}
