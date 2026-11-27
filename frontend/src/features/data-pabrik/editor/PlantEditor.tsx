import { useRef, type DragEvent } from 'react'
import { Background, BackgroundVariant, ConnectionMode, Controls, ReactFlow, ReactFlowProvider, useReactFlow } from '@xyflow/react'
import { GripVertical, Hand, Redo2, RotateCcw, Route, Trash2, Undo2 } from 'lucide-react'
import { Button, MachineImg } from '@/components/ui/primitives'
import { StageNode } from '@/features/plant/nodes'
import { PipeRoutes } from '@/features/plant/routing'
import { usePlantConfig } from '@/stores/plantConfig'
import { useToast } from '@/stores/toast'
import { CATALOG, DND_TYPE, PALETTE_ORDER, type EquipKind } from './catalog'
import { EditorPipe } from './EditorPipe'
import { EquipNode, GroupNode } from './EditorNodes'

const NODE_TYPES = { equip: EquipNode, egroup: GroupNode, stage: StageNode }
const EDGE_TYPES = { epipe: EditorPipe }

function Palette({ onAdd }: { onAdd: (kind: EquipKind) => void }) {
  return (
    <div className="flex gap-2 overflow-x-auto pb-1" role="list" aria-label="Komponen pabrik">
      {PALETTE_ORDER.map((kind) => {
        const info = CATALOG[kind]
        const file = info.file(0.65)
        return (
          <button
            key={kind}
            type="button"
            role="listitem"
            draggable
            onDragStart={(e) => {
              e.dataTransfer.setData(DND_TYPE, kind)
              e.dataTransfer.effectAllowed = 'move'
            }}
            onClick={() => onAdd(kind)}
            title="Seret ke kanvas, atau klik untuk menaruh di tengah"
            className="group flex w-26 shrink-0 cursor-grab flex-col items-center gap-1 rounded-2xl bg-bg p-2.5 text-center ring-1 ring-transparent transition hover:-translate-y-0.5 hover:bg-white hover:ring-brand active:cursor-grabbing"
          >
            <span className="flex h-11 w-full items-center justify-center">
              {file ? (
                <MachineImg file={file} alt="" className="h-11 w-full" />
              ) : (
                <span className="size-7 rounded-full border-[3px] border-[#8EA3C7] bg-white" />
              )}
            </span>
            <span className="text-[11px] leading-tight font-extrabold">{info.label}</span>
            <span className="flex items-center gap-0.5 text-[9px] text-muted">
              <GripVertical className="size-3" aria-hidden /> Seret
            </span>
          </button>
        )
      })}
    </div>
  )
}

function EditorCanvas() {
  const { screenToFlowPosition } = useReactFlow()
  const wrap = useRef<HTMLDivElement>(null)
  const nodes = usePlantConfig((s) => s.nodes)
  const edges = usePlantConfig((s) => s.edges)
  const onNodesChange = usePlantConfig((s) => s.onNodesChange)
  const onEdgesChange = usePlantConfig((s) => s.onEdgesChange)
  const connect = usePlantConfig((s) => s.connect)
  const addEquipment = usePlantConfig((s) => s.addEquipment)
  const snapshot = usePlantConfig((s) => s.snapshot)
  const deleteSelected = usePlantConfig((s) => s.deleteSelected)
  const undo = usePlantConfig((s) => s.undo)
  const redo = usePlantConfig((s) => s.redo)
  const canUndo = usePlantConfig((s) => s.past.length > 0)
  const canRedo = usePlantConfig((s) => s.future.length > 0)
  const checkRoutes = usePlantConfig((s) => s.checkRoutes)
  const reset = usePlantConfig((s) => s.reset)
  const push = useToast((s) => s.push)

  const add = (kind: EquipKind, at?: { x: number; y: number }) => {
    const r = wrap.current?.getBoundingClientRect()
    const pos = at ?? screenToFlowPosition({ x: (r?.left ?? 0) + (r?.width ?? 0) / 2, y: (r?.top ?? 0) + (r?.height ?? 0) / 2 })
    const id = addEquipment(kind, pos)
    push(`${id} ditambahkan. Tarik garis dari titik biru di mesin untuk menyambung pipa.`, 'info')
  }

  const onDrop = (e: DragEvent) => {
    e.preventDefault()
    const kind = e.dataTransfer.getData(DND_TYPE) as EquipKind
    if (!kind || !CATALOG[kind]) return
    add(kind, screenToFlowPosition({ x: e.clientX, y: e.clientY }))
  }

  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center gap-1.5">
        <Button size="sm" variant="secondary" icon={Undo2} disabled={!canUndo} onClick={undo} aria-label="Urungkan">
          Urungkan
        </Button>
        <Button size="sm" variant="secondary" icon={Redo2} disabled={!canRedo} onClick={redo} aria-label="Ulangi">
          Ulangi
        </Button>
        <Button
          size="sm"
          variant="secondary"
          icon={Trash2}
          onClick={() => {
            const n = deleteSelected()
            push(n ? `${n} komponen dihapus. Bisa diurungkan.` : 'Pilih mesin atau pipa dulu.', n ? 'info' : 'danger')
          }}
        >
          Hapus
        </Button>
        <span className="mx-1 h-6 w-px bg-line" />
        <Button
          size="sm"
          variant="soft"
          icon={Route}
          onClick={() => {
            const o = checkRoutes()
            push(
              o.length ? `${o.length} mesin belum tersambung: ${o.join(', ')}` : `Cek rute lolos: ${edges.length} pipa, semua mesin tersambung.`,
              o.length ? 'danger' : 'ok',
            )
          }}
        >
          Cek rute
        </Button>
        <Button size="sm" variant="ghost" icon={RotateCcw} onClick={reset} className="ml-auto">
          Kembalikan yang tersimpan
        </Button>
      </div>

      <Palette onAdd={(k) => add(k)} />

      <div
        ref={wrap}
        onDragOver={(e) => {
          e.preventDefault()
          e.dataTransfer.dropEffect = 'move'
        }}
        onDrop={onDrop}
        className="relative h-120 overflow-hidden rounded-2xl bg-white ring-1 ring-line sm:h-145"
      >
        <PipeRoutes edges={edges}>
          <ReactFlow
            nodes={nodes}
            edges={edges}
            nodeTypes={NODE_TYPES}
            edgeTypes={EDGE_TYPES}
            onNodesChange={onNodesChange}
            onEdgesChange={onEdgesChange}
            onConnect={connect}
            connectionMode={ConnectionMode.Loose}
            isValidConnection={(c) => c.source !== c.target}
            connectionLineStyle={{ stroke: '#1464FA', strokeWidth: 4 }}
            onNodeDragStart={() => snapshot()}
            onBeforeDelete={async () => {
              snapshot()
              return true
            }}
            deleteKeyCode={['Backspace', 'Delete']}
            multiSelectionKeyCode={['Shift', 'Meta', 'Control']}
            selectionKeyCode="Shift"
            snapToGrid
            snapGrid={[10, 10]}
            fitView
            fitViewOptions={{ padding: 0.04 }}
            minZoom={0.3}
            maxZoom={2.2}
            zoomOnScroll={false}
            preventScrolling={false}
            aria-label="Editor mesin dan pipa"
          >
            <Background variant={BackgroundVariant.Lines} gap={20} color="#EEF2F9" />
            <Controls showInteractive={false} position="bottom-right" />
          </ReactFlow>
        </PipeRoutes>
        <div className="pointer-events-none absolute top-3 left-3 hidden items-center gap-1.5 rounded-full bg-white/90 px-3 py-1.5 text-[11px] font-bold text-muted shadow-card ring-1 ring-line sm:flex">
          <Hand className="size-3.5 text-brand" aria-hidden />
          Seret untuk memindah · tarik dari titik biru untuk menyambung pipa · Shift + klik untuk pilih banyak lalu kelompokkan
        </div>
      </div>
    </div>
  )
}

export function PlantEditor() {
  return (
    <ReactFlowProvider>
      <EditorCanvas />
    </ReactFlowProvider>
  )
}
