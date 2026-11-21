import { memo } from 'react'
import { Handle, Position, type Node, type NodeProps } from '@xyflow/react'
import { cn } from '@/lib/cn'
import { Thermometer } from 'lucide-react'
import { Dot, MachineImg, Progress } from '@/components/ui/primitives'
import { machineFile, tankFile } from '@/lib/machines'
import { STATUS_LABEL, STATUS_TONE } from '@/components/ui/tone'
import { ORDER_BY_ID } from '@/mocks/orders'
import { useShallow } from 'zustand/react/shallow'
import { SENSOR_ACTIVE, SENSOR_MACHINE, useProduction } from '@/stores/production'

const SFP_IDS = Array.from({ length: 15 }, (_, i) => `SFP-${String(i + 1).padStart(2, '0')}`)
import { IMG_SIZE, type LineData, type MachineData, type StageData } from './layout'
import { useRouteSet } from './route'

const hidden = '!size-1.5 !min-h-0 !min-w-0 !border-0 !bg-transparent'

function Handles() {
  return (
    <>
      <Handle id="l" type="target" position={Position.Left} className={hidden} isConnectable={false} />
      <Handle id="t" type="target" position={Position.Top} className={hidden} isConnectable={false} />
      <Handle id="tb" type="target" position={Position.Bottom} className={hidden} isConnectable={false} />
      <Handle id="r" type="source" position={Position.Right} className={hidden} isConnectable={false} />
      <Handle id="b" type="source" position={Position.Bottom} className={hidden} isConnectable={false} />
      <Handle id="st" type="source" position={Position.Top} className={hidden} isConnectable={false} />
    </>
  )
}

export const MachineNode = memo(function MachineNode({ data }: NodeProps<Node<MachineData, 'machine'>>) {
  const m = useProduction((s) => s.machines[data.id])
  const selected = useProduction((s) => s.selectedId === data.id)
  const route = useRouteSet()
  const sensorAlert = useProduction((s) => data.id === SENSOR_MACHINE && SENSOR_ACTIVE.includes(s.kerak))
  const openSensor = useProduction((s) => s.openSensor)
  const dim = route !== null && !route.has(data.id)
  const [w, h] = IMG_SIZE[m.kind]
  const tone = STATUS_TONE[m.status]
  const big = m.kind === 'sterilizer' || m.kind === 'filler'
  const occupied = m.kind === 'bay' && m.status === 'menunggu'

  return (
    <div
      className={cn(
        'group relative flex cursor-pointer flex-col items-center gap-1 rounded-xl p-1 transition duration-300',
        selected && 'bg-white ring-[3px] ring-brand',
        m.status === 'berhenti' && !selected && 'bg-danger-soft/70 ring-2 ring-danger',
        sensorAlert && m.status !== 'berhenti' && !selected && 'bg-warn-soft/80 ring-2 ring-warn-dot',
        dim && 'opacity-25 saturate-0',
      )}
      title={`${m.id} · ${m.name} · ${STATUS_LABEL[m.status]}`}
    >
      <Handles />
      {sensorAlert && (
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation()
            openSensor(true)
          }}
          className="nodrag absolute -top-3 -right-3 z-10 grid size-7 cursor-pointer place-items-center rounded-full bg-warn-dot text-white shadow-pop ring-2 ring-white"
          aria-label={`Peringatan sensor ${data.id}: suhu turun. Buka grafik.`}
          title="Peringatan sensor · klik untuk lihat grafik"
        >
          <span className="absolute inset-0 animate-ping rounded-full bg-warn-dot/60" />
          <Thermometer className="relative size-4" />
        </button>
      )}
      <div style={{ width: w, height: h }} className="transition group-hover:-translate-y-0.5">
        <MachineImg file={machineFile(m, occupied)} alt={m.name} className={cn('size-full', (m.status === 'diam' || m.status === 'cip') && 'opacity-75')} />
      </div>
      <span className="flex items-center gap-1 text-[10px] leading-none font-extrabold">
        <Dot tone={tone} pulse={m.status === 'berhenti'} className="size-1.5" />
        <span className={cn(m.status === 'berhenti' && 'text-danger')}>{m.id}</span>
      </span>
      {big && (
        <span
          className={cn(
            'rounded-full px-2 py-0.5 text-[9px] leading-tight font-bold whitespace-nowrap',
            m.status === 'berhenti' ? 'bg-danger text-white' : m.status === 'menunggu' ? 'bg-warn-soft text-warn' : 'bg-ok-soft text-ok',
          )}
        >
          {m.status === 'jalan' ? (m.reading ?? 'Jalan') : STATUS_LABEL[m.status]}
        </span>
      )}
      <span className="sr-only">{STATUS_LABEL[m.status]}</span>
    </div>
  )
})

export const StorageNode = memo(function StorageNode() {
  const tanks = useProduction(useShallow((s) => SFP_IDS.map((id) => s.machines[id])))
  const selectedId = useProduction((s) => s.selectedId)
  const select = useProduction((s) => s.select)
  const route = useRouteSet()
  return (
    <div className="w-[420px] rounded-2xl bg-white/70 p-3 ring-1 ring-[#CFE6EE]">
      <Handles />
      <div className="mb-2 flex items-center justify-between text-[10px] font-extrabold tracking-wide text-lab uppercase">
        <span>Tangki simpan · 15</span>
        <span className="text-muted normal-case">{tanks.filter((t) => (t.level ?? 0) > 0).length} berisi</span>
      </div>
      <div className="grid grid-cols-8 gap-x-1.5 gap-y-2">
        {tanks.map((t) => {
          const dim = route !== null && !route.has(t.id)
          return (
            <button
              key={t.id}
              type="button"
              onClick={(e) => {
                e.stopPropagation()
                select(t.id)
              }}
              className={cn(
                'nodrag flex cursor-pointer flex-col items-center gap-0.5 rounded-lg p-0.5 transition hover:bg-brand-soft',
                selectedId === t.id && 'bg-brand-soft ring-2 ring-brand',
                dim && 'opacity-25',
              )}
              aria-label={`${t.id} ${t.content ?? ''}`}
            >
              <MachineImg file={tankFile('tangki', t.level)} alt="" className="h-[39px] w-[26px]" />
              <span className="flex items-center gap-0.5 text-[8px] leading-none font-extrabold">
                <Dot tone={STATUS_TONE[t.status]} className="size-1" />
                {t.id.replace('SFP-', '')}
              </span>
            </button>
          )
        })}
      </div>
    </div>
  )
})

export const StageNode = memo(function StageNode({ data, width, height }: NodeProps<Node<StageData, 'stage'>>) {
  return (
    <div className="rounded-3xl" style={{ width, height, background: data.tint }}>
      <span className="m-3 inline-block rounded-full px-3 py-1 text-[11px] font-extrabold text-white" style={{ background: data.color }}>
        {data.title}
      </span>
    </div>
  )
})

export const LineNode = memo(function LineNode({ data }: NodeProps<Node<LineData, 'line'>>) {
  const at = useProduction((s) => s.machines[data.at])
  const order = at.orderId ? ORDER_BY_ID[at.orderId] : undefined
  const route = useRouteSet()
  const dim = route !== null && !route.has(data.at)
  if (!order) return null
  return (
    <div className={cn('w-[240px] rounded-xl bg-white/80 p-2.5 ring-1 ring-line transition', dim && 'opacity-25')}>
      <div className="flex items-center justify-between gap-2 text-[11px] font-extrabold">
        <span className="truncate">
          {order.id} · {order.sku}
        </span>
        <span className="text-muted">{Math.round(order.progress * 100)}%</span>
      </div>
      <Progress value={order.progress} color={order.color} className="mt-1.5 h-1.5" />
    </div>
  )
})
