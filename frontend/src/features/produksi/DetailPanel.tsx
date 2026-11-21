import { Crosshair, Thermometer, X } from 'lucide-react'
import { Card, Dot, Field, MachineImg, Pill, Progress } from '@/components/ui/primitives'
import { STATUS_LABEL, STATUS_TONE } from '@/components/ui/tone'
import { machineFile } from '@/lib/machines'
import { liter, pct } from '@/lib/format'
import { ORDERS, ORDER_BY_ID } from '@/mocks/orders'
import { SENSOR_ACTIVE, SENSOR_MACHINE, useProduction } from '@/stores/production'
import { DownControl } from './DownControl'

function Summary() {
  const machines = useProduction((s) => s.machines)
  const setOrderFilter = useProduction((s) => s.setOrderFilter)
  const orderFilter = useProduction((s) => s.orderFilter)
  const all = Object.values(machines)
  const fl = all.filter((m) => m.kind === 'filler')
  const st = all.filter((m) => m.kind === 'sterilizer')
  return (
    <>
      <h2 className="text-lg font-extrabold">Ringkasan sekarang</h2>
      <div className="grid grid-cols-3 gap-2">
        {[
          [`${fl.filter((m) => m.status === 'jalan').length}/10`, 'filler jalan', 'text-ok'],
          [`${st.filter((m) => m.status === 'jalan').length}/5`, 'sterilizer', 'text-ok'],
          [`${all.filter((m) => m.status === 'berhenti').length}`, 'berhenti', 'text-danger'],
        ].map(([v, l, c]) => (
          <div key={l} className="rounded-2xl bg-bg p-3">
            <div className={`text-xl font-extrabold ${c}`}>{v}</div>
            <div className="text-[11px] text-muted">{l}</div>
          </div>
        ))}
      </div>
      <div className="text-[11px] font-extrabold tracking-wide text-muted uppercase">Order berjalan · klik untuk lacak</div>
      <ul className="flex flex-col gap-2">
        {ORDERS.filter((o) => o.status !== 'terjadwal').map((o) => {
          const on = orderFilter === o.id
          return (
            <li key={o.id}>
              <button
                type="button"
                onClick={() => setOrderFilter(on ? null : o.id)}
                className={`flex w-full cursor-pointer flex-col gap-1.5 rounded-2xl p-3 text-left ring-1 transition ${on ? 'bg-brand-soft ring-brand' : 'bg-bg ring-transparent hover:ring-line'}`}
              >
                <span className="flex items-center gap-2 text-[13px] font-extrabold">
                  {o.id}
                  <span className="truncate font-semibold text-muted">{o.sku}</span>
                  <Crosshair className={`ml-auto size-4 ${on ? 'text-brand' : 'text-muted'}`} aria-hidden />
                </span>
                <Progress value={o.progress} color={o.color} className="h-1.5" />
                <span className="text-[11px] text-muted">
                  {pct(o.progress)} · {o.fillers.join(' + ')} · selesai {o.end}
                </span>
              </button>
            </li>
          )
        })}
      </ul>
      <p className="text-xs text-muted">Klik mesin, tangki, atau pipa di peta untuk melihat detail dan menandainya berhenti.</p>
    </>
  )
}

export function DetailPanel() {
  const selectedId = useProduction((s) => s.selectedId)
  const machine = useProduction((s) => (selectedId ? s.machines[selectedId] : undefined))
  const pipe = useProduction((s) => (selectedId ? s.pipes[selectedId] : undefined))
  const down = useProduction((s) => (selectedId ? (s.downtimes[selectedId] ?? s.pipeDown[selectedId]) : undefined))
  const select = useProduction((s) => s.select)
  const openSensor = useProduction((s) => s.openSensor)
  const sensorAlert = useProduction((s) => selectedId === SENSOR_MACHINE && SENSOR_ACTIVE.includes(s.kerak))

  const close = () => {
    select(null)
  }

  if (!selectedId || (!machine && !pipe)) {
    return (
      <Card className="flex flex-col gap-4">
        <Summary />
      </Card>
    )
  }

  const isPipe = !!pipe
  const status = isPipe ? (down ? 'berhenti' : pipe.flowing ? 'jalan' : 'diam') : machine!.status
  const order = machine?.orderId ? ORDER_BY_ID[machine.orderId] : undefined

  return (
    <Card className="flex flex-col gap-4">
      <div className="flex items-start gap-3">
        {isPipe ? (
          <span className="grid h-14 w-16 place-items-center rounded-2xl bg-casing">
            <span className="h-2 w-10 rounded-full bg-brand" />
          </span>
        ) : (
          <MachineImg file={machineFile(machine!)} alt="" className="h-14 w-20" />
        )}
        <div className="min-w-0 flex-1">
          <h2 className="text-lg leading-tight font-extrabold">{isPipe ? pipe.name : `${machine!.id} · ${machine!.name}`}</h2>
          <div className="mt-1 flex flex-wrap items-center gap-1.5">
            <Pill tone={STATUS_TONE[status]}>
              <Dot tone={STATUS_TONE[status]} className="size-1.5" />
              {STATUS_LABEL[status]}
            </Pill>
            {isPipe && <Pill tone="brand">Aliran {pipe.kind}</Pill>}
          </div>
        </div>
        <button
          type="button"
          onClick={close}
          className="grid size-9 cursor-pointer place-items-center rounded-full text-muted hover:bg-bg"
          aria-label="Tutup detail"
        >
          <X className="size-5" />
        </button>
      </div>

      <>
        {sensorAlert && (
          <button
            type="button"
            onClick={() => openSensor(true)}
            className="flex cursor-pointer items-start gap-2.5 rounded-2xl bg-warn-soft p-3.5 text-left ring-1 ring-warn-dot/50 transition hover:ring-warn-dot"
          >
            <Thermometer className="mt-0.5 size-5 shrink-0 text-warn" aria-hidden />
            <span className="text-[13px] text-warn">
              <b className="block">Peringatan sensor · suhu keluar turun 1,1 °C dalam 90 menit</b>
              Polanya mirip kerak. Klik untuk lihat grafik dan minta cek lapangan.
            </span>
          </button>
        )}
        {!isPipe && (
          <div className="grid grid-cols-2 gap-2">
            {machine!.level !== undefined && <Field label="Isi" value={pct(machine!.level)} />}
            {machine!.volumeL !== undefined && <Field label="Volume" value={liter(machine!.volumeL)} />}
            {machine!.content && <Field label="Isi tangki" value={machine!.content} />}
            {machine!.reading && <Field label="Sensor / hitungan" value={machine!.reading} />}
          </div>
        )}
        {order && (
          <div className="rounded-2xl bg-bg p-3.5">
            <div className="text-[11px] font-bold tracking-wide text-muted uppercase">Sedang mengerjakan</div>
            <div className="mt-1 font-extrabold">
              {order.id} · {order.sku}
            </div>
            <Progress value={order.progress} color={order.color} className="mt-2" />
            <div className="mt-1.5 text-xs text-muted">
              {pct(order.progress)} · perkiraan selesai {order.end} · batas {order.due}
            </div>
          </div>
        )}
        <DownControl id={selectedId} isPipe={isPipe} />
      </>
    </Card>
  )
}
