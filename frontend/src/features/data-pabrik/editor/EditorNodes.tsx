import { memo } from 'react'
import { Handle, Position, type Node, type NodeProps } from '@xyflow/react'
import { Power, Split, Users } from 'lucide-react'
import { MachineImg } from '@/components/ui/primitives'
import { cn } from '@/lib/cn'
import { usePlantConfig } from '@/stores/plantConfig'
import { useProduction } from '@/stores/production'
import { CATALOG, type EquipData, type GroupData } from './catalog'

/* Mode sambung "loose": titik mana pun bisa disambung ke titik mana pun. */
const HANDLE = '!size-2.5 !rounded-full !border-2 !border-white !bg-brand opacity-0 transition group-hover:opacity-100'
function Handles({ show }: { show?: boolean }) {
  const c = cn(HANDLE, show && 'opacity-100')
  return (
    <>
      <Handle id="l" type="source" position={Position.Left} className={c} />
      <Handle id="r" type="source" position={Position.Right} className={c} />
      <Handle id="t" type="source" position={Position.Top} className={c} />
      <Handle id="b" type="source" position={Position.Bottom} className={c} />
    </>
  )
}

export const EquipNode = memo(function EquipNode({ id, data, selected }: NodeProps<Node<EquipData, 'equip'>>) {
  const info = CATALOG[data.kind]
  const [w, h] = info.size
  const file = info.file(data.level)
  const down = useProduction((s) => !!s.downtimes[id] || s.machines[id]?.status === 'berhenti')
  const header = data.kind === 'header'
  return (
    <div
      className={cn(
        'group relative flex flex-col items-center gap-1 rounded-xl p-1.5 transition',
        selected ? 'bg-white ring-[3px] ring-brand' : 'hover:bg-white/80 hover:ring-2 hover:ring-brand/30',
        down && !selected && 'bg-danger-soft/70 ring-2 ring-danger',
        data.warn && 'ring-2 ring-warn-dot ring-offset-2',
      )}
      title={`${data.label} · ${info.label}`}
    >
      <Handles show={selected} />
      {header ? (
        <span className="grid size-[26px] rotate-45 place-items-center rounded-md border-2 border-[#8EA3C7] bg-white">
          <Split className="size-3.5 -rotate-45 text-[#5B6B8C]" aria-hidden />
        </span>
      ) : file ? (
        <div style={{ width: w, height: h }}>
          <MachineImg file={file} alt={info.label} className="size-full" />
        </div>
      ) : null}
      <span className={cn('leading-none font-extrabold whitespace-nowrap', header ? 'text-[8px] text-muted' : 'text-[10px]', down && 'text-danger')}>
        {data.label}
      </span>
      {down && (
        <span className="absolute -top-2 -right-2 grid size-5 place-items-center rounded-full bg-danger text-white" title="Berhenti">
          <Power className="size-3" />
        </span>
      )}
      {data.warn && (
        <span className="absolute -bottom-5 rounded-full bg-warn-dot px-1.5 text-[9px] font-bold whitespace-nowrap text-white">belum tersambung</span>
      )}
    </div>
  )
})

/** Pipa yang tersambung ke grup berlaku untuk semua anggotanya. */
export const GroupNode = memo(function GroupNode({ id, data, selected }: NodeProps<Node<GroupData, 'egroup'>>) {
  const count = usePlantConfig((s) => s.nodes.filter((n) => n.parentId === id).length)
  return (
    <div
      className={cn(
        'group size-full rounded-2xl border-2 border-dashed bg-white/70 transition',
        selected ? 'border-brand bg-brand-soft/40' : 'border-[#9FB4D6]',
      )}
    >
      <Handles show={selected} />
      <span className="absolute top-1.5 left-3 flex items-center gap-1.5 text-[10px] font-extrabold tracking-wide whitespace-nowrap text-lab uppercase">
        <Users className="size-3" aria-hidden />
        {data.label} · {count}
      </span>
    </div>
  )
})
