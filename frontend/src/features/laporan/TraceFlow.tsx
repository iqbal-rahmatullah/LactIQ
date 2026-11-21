import { memo, useMemo, useState } from 'react'
import { BaseEdge, Controls, Handle, Position, ReactFlow, getSmoothStepPath, type Edge, type EdgeProps, type Node, type NodeProps } from '@xyflow/react'
import { Lock, Power, ShieldAlert, Undo2, Warehouse } from 'lucide-react'
import { Button, MachineImg } from '@/components/ui/primitives'
import { cn } from '@/lib/cn'
import { num } from '@/lib/format'
import { TRACE, TRACE_FLOW, TRACE_FORWARD } from '@/mocks/reports'

type TNodeData = { id: string; img: string; sub: string; dim: boolean; dead: boolean; held: boolean }
type TEdgeData = { color: string; liters: number; offset: number; dim: boolean; label: string; dead: boolean; stopped: boolean; cross: boolean }

const MIX = { key: 'mix', label: 'Campuran', color: 'var(--color-pipe-mix)', liters: TRACE.liquidL }
const hidden = '!size-1 !min-h-0 !min-w-0 !border-0 !bg-transparent'

const TNode = memo(function TNode({ data }: NodeProps<Node<TNodeData, 't'>>) {
  return (
    <div
      className={cn(
        'relative flex w-[104px] flex-col items-center gap-1 rounded-xl p-1 text-center transition duration-300',
        data.dim && 'opacity-20',
        data.dead && 'bg-danger-soft ring-2 ring-danger',
      )}
    >
      {data.dead && (
        <span className="absolute -top-2 -right-1 grid size-5 place-items-center rounded-full bg-danger text-white" title="Jalur dimatikan">
          <Power className="size-3" />
        </span>
      )}
      {data.held && (
        <span className="absolute -top-3 left-1/2 flex -translate-x-1/2 items-center gap-1 rounded-full bg-danger px-2 py-0.5 text-[9px] font-extrabold whitespace-nowrap text-white">
          <Lock className="size-2.5" /> Ditahan
        </span>
      )}
      <Handle type="target" position={Position.Left} className={hidden} isConnectable={false} />
      <Handle type="source" position={Position.Right} className={hidden} isConnectable={false} />
      {data.img ? (
        <MachineImg file={data.img} alt="" className="h-12 w-20" />
      ) : (
        <span className="grid h-12 w-12 place-items-center rounded-2xl bg-white ring-1 ring-line">
          <Warehouse className="size-6 text-muted" aria-hidden />
        </span>
      )}
      <span className="text-[11px] leading-none font-extrabold">{data.id}</span>
      <span className="text-[10px] leading-tight font-semibold text-muted">{data.sub}</span>
    </div>
  )
})

const TPipe = memo(function TPipe(props: EdgeProps<Edge<TEdgeData, 'tp'>>) {
  const { id, sourceX, sourceY, targetX, targetY, sourcePosition, targetPosition, data } = props
  const d = data!
  const [path, lx, ly] = getSmoothStepPath({
    sourceX,
    sourceY: sourceY + d.offset,
    targetX,
    targetY: targetY + d.offset,
    sourcePosition,
    targetPosition,
    borderRadius: 12,
  })
  const core = 2 + (d.liters / TRACE.liquidL) * 8
  return (
    <g style={{ opacity: d.dim ? 0.12 : 1, transition: 'opacity .3s' }}>
      <title>{`${d.label} · ${num(d.liters)} L`}</title>
      <path d={path} fill="none" stroke="var(--color-casing)" strokeWidth={core + 6} strokeLinecap="round" />
      <BaseEdge
        id={id}
        path={path}
        interactionWidth={18}
        style={{ stroke: d.dead ? 'var(--color-danger)' : d.color, strokeWidth: core, strokeLinecap: 'round' }}
      />
      {d.cross && (
        <g transform={`translate(${lx} ${ly})`} style={{ pointerEvents: 'none' }}>
          <circle r={10} fill="white" stroke="var(--color-danger)" strokeWidth={2.5} />
          <path d="M-4 -4 L4 4 M4 -4 L-4 4" stroke="var(--color-danger)" strokeWidth={2.5} strokeLinecap="round" />
        </g>
      )}
      {!d.dim && !d.dead && !d.stopped && (
        <path
          d={path}
          fill="none"
          stroke="white"
          strokeOpacity={0.7}
          strokeWidth={1.5}
          strokeDasharray="4 8"
          className="animate-flow"
          style={{ pointerEvents: 'none' }}
        />
      )}
    </g>
  )
})

const NODE_TYPES = { t: TNode }
const EDGE_TYPES = { tp: TPipe }

interface TraceFlowProps {
  suspect: { key: string; reason: string } | null
  onMark: (key: string) => void
  onUnmark: () => void
}

export function TraceFlow({ suspect, onMark, onUnmark }: TraceFlowProps) {
  const [focus, setFocus] = useState<string | null>(suspect?.key ?? null)
  const sources = useMemo(() => Object.fromEntries([...TRACE.sources, MIX].map((s) => [s.key, s])), [])

  const { nodes, edges } = useMemo(() => {
    // pipa yang dilalui dua farm digambar sejajar (geser sedikit) supaya keduanya kelihatan
    const shared = new Map<string, string[]>()
    for (const [a, b, src] of TRACE_FLOW.edges) shared.set(`${a}>${b}`, [...(shared.get(`${a}>${b}`) ?? []), src])
    const onPath = new Map<string, Set<string>>()
    for (const [a, b, src] of TRACE_FLOW.edges) for (const n of [a, b]) onPath.set(n, (onPath.get(n) ?? new Set()).add(src))
    const visible = (srcs: Set<string> | string[]) => !focus || [...srcs].some((s) => s === focus || s === 'mix')

    const nodes: Node<TNodeData, 't'>[] = TRACE_FLOW.nodes.map((n) => ({
      id: n.id,
      type: 't',
      position: { x: n.x * 132, y: n.y * 112 },
      data: {
        id: n.id,
        img: n.img,
        sub: n.sub,
        dim: !visible(onPath.get(n.id) ?? new Set()),
        // hanya mesin yang dilalui farm itu saja yang dimatikan; mesin bersama tetap jalan untuk farm lain
        dead: !!suspect && [...(onPath.get(n.id) ?? [])].every((src) => src === suspect.key),
        held: !!suspect && n.id === TRACE.orderId,
      },
      draggable: false,
      selectable: false,
    }))
    const edges: Edge<TEdgeData, 'tp'>[] = TRACE_FLOW.edges.map(([a, b, src]) => {
      const group = shared.get(`${a}>${b}`)!
      const s = sources[src]
      const offset = group.length > 1 ? (group.indexOf(src) - (group.length - 1) / 2) * 7 : 0
      return {
        id: `${a}>${b}#${src}`,
        source: a,
        target: b,
        type: 'tp',
        data: {
          color: s.color,
          liters: b.startsWith('FL') || a.startsWith('FL') ? s.liters / 2 : s.liters,
          offset,
          dim: !visible([src]),
          label: s.label,
          dead: src === suspect?.key,
          stopped: !!suspect && src === 'mix',
          cross: src === suspect?.key && a.startsWith('T-'),
        },
      }
    })
    return { nodes, edges }
  }, [focus, sources, suspect])

  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center gap-1.5" role="radiogroup" aria-label="Fokus sumber susu">
        {[{ key: null, label: 'Semua sumber', color: '' }, ...TRACE.sources].map((s) => {
          const on = focus === s.key
          return (
            <button
              key={s.label}
              type="button"
              role="radio"
              aria-checked={on}
              onClick={() => setFocus(s.key)}
              className={cn(
                'flex cursor-pointer items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-bold ring-1 transition',
                on ? 'bg-ink text-white ring-ink' : 'bg-white text-ink ring-line hover:ring-brand/40',
              )}
            >
              {s.color && <span className="size-2.5 rounded-full" style={{ background: s.color }} />}
              {s.label}
            </button>
          )
        })}
      </div>
      <MarkBar focus={focus} suspect={suspect} onMark={onMark} onUnmark={onUnmark} />
      <div className="h-[360px] overflow-hidden rounded-2xl bg-white ring-1 ring-line sm:h-[420px]">
        <ReactFlow
          nodes={nodes}
          edges={edges}
          nodeTypes={NODE_TYPES}
          edgeTypes={EDGE_TYPES}
          fitView
          fitViewOptions={{ padding: 0.04, minZoom: 0.6 }}
          minZoom={0.3}
          maxZoom={2}
          nodesDraggable={false}
          nodesConnectable={false}
          elementsSelectable={false}
          zoomOnScroll={false}
          preventScrolling={false}
          aria-label={`Aliran mesin ${TRACE.orderId} dari truk sampai pack`}
        >
          <Controls showInteractive={false} position="bottom-right" />
        </ReactFlow>
      </div>
      <p className="text-xs text-muted">
        Tebal pipa = banyaknya liter. Pipa sejajar = mesin yang sama dipakai dua farm di jam berbeda. Setelah premix, susu sudah tercampur (warna merah muda).
        Geser diagram untuk melihat bagian lain; arahkan kursor ke pipa untuk melihat liter.
      </p>
    </div>
  )
}

function MarkBar({ focus, suspect, onMark, onUnmark }: { focus: string | null } & TraceFlowProps) {
  if (suspect) {
    const f = TRACE_FORWARD[suspect.key]
    return (
      <div className="flex flex-wrap items-center gap-2 rounded-2xl bg-danger-soft px-4 py-3 ring-1 ring-danger/30">
        <ShieldAlert className="size-5 shrink-0 text-danger" aria-hidden />
        <span className="min-w-0 flex-1 text-[13px] font-bold text-danger">
          Jalur susu {f.truck} ({f.farm}) dimatikan · {suspect.reason}. {TRACE.orderId} ditahan.
        </span>
        <Button size="sm" variant="secondary" icon={Undo2} onClick={onUnmark}>
          Batalkan tanda
        </Button>
      </div>
    )
  }
  const f = focus ? TRACE_FORWARD[focus] : undefined
  const src = TRACE.sources.find((s) => s.key === focus)
  if (!f || !src)
    return (
      <p className="rounded-2xl bg-bg px-4 py-3 text-[13px] text-muted">
        Pilih farm di atas untuk melihat jalurnya. Kalau susunya bermasalah, jalurnya bisa langsung dimatikan dari sini.
      </p>
    )
  return (
    <div className="flex flex-wrap items-center gap-2 rounded-2xl bg-bg px-4 py-3">
      <span className="size-3 shrink-0 rounded-full" style={{ background: src.color }} />
      <span className="min-w-0 flex-1 text-[13px]">
        <b>{src.label}</b> · tiba {f.arrived} · {num(src.liters)} L masuk ke {TRACE.orderId} ({Math.round((src.liters / TRACE.liquidL) * 100)}%)
      </span>
      <Button size="sm" variant="danger" icon={ShieldAlert} onClick={() => onMark(src.key)}>
        Tandai susu bermasalah
      </Button>
    </div>
  )
}
