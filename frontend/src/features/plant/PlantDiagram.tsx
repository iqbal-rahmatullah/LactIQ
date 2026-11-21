import { Controls, ReactFlow, ReactFlowProvider, type Edge, type Node } from '@xyflow/react'
import { cn } from '@/lib/cn'
import { useProduction } from '@/stores/production'
import { PLANT_EDGES, PLANT_NODES } from './layout'
import { LineNode, MachineNode, StageNode, StorageNode } from './nodes'
import { PipeEdge } from './PipeEdge'
import { PipeRoutes } from './routing'

const NODE_TYPES = { machine: MachineNode, storage: StorageNode, stage: StageNode, line: LineNode }
const EDGE_TYPES = { pipe: PipeEdge }

const LEGEND = [
  ['var(--color-pipe-milk)', 'Susu'],
  ['var(--color-pipe-cream)', 'Cream'],
  ['var(--color-pipe-premix)', 'Premix'],
  ['var(--color-pipe-mix)', 'Campuran'],
  ['var(--color-pipe-idle)', 'Diam'],
  ['var(--color-danger)', 'Berhenti'],
] as const

export function PlantDiagram({ className, showLegend = true }: { className?: string; showLegend?: boolean }) {
  const select = useProduction((s) => s.select)
  return (
    <div className={cn('flex flex-col gap-3', className)}>
      <div className="h-[460px] overflow-hidden rounded-2xl bg-white ring-1 ring-line sm:h-[560px] xl:h-[620px]">
        <ReactFlowProvider>
          <PipeRoutes edges={PLANT_EDGES as Edge[]}>
            <ReactFlow
              nodes={PLANT_NODES as Node[]}
              edges={PLANT_EDGES as Edge[]}
              nodeTypes={NODE_TYPES}
              edgeTypes={EDGE_TYPES}
              fitView
              fitViewOptions={{ padding: 0.04 }}
              minZoom={0.3}
              maxZoom={2.2}
              nodesDraggable={false}
              nodesConnectable={false}
              elementsSelectable
              zoomOnScroll={false}
              zoomOnPinch
              panOnDrag
              preventScrolling={false}
              onNodeClick={(_, n) => n.type === 'machine' && select(n.id)}
              onEdgeClick={(_, e) => select(e.id)}
              onPaneClick={() => select(null)}
              aria-label="Diagram pabrik: mesin dan pipa"
            >
              <Controls showInteractive={false} position="bottom-right" />
            </ReactFlow>
          </PipeRoutes>
        </ReactFlowProvider>
      </div>
      {showLegend && (
        <ul className="flex flex-wrap items-center gap-x-4 gap-y-1.5 text-xs font-semibold text-muted">
          {LEGEND.map(([c, t]) => (
            <li key={t} className="flex items-center gap-1.5">
              <span className="h-1.5 w-4 rounded-full" style={{ background: c }} />
              {t}
            </li>
          ))}
          <li className="text-muted/80">Klik mesin, tangki, atau pipa untuk detail. Geser untuk melihat bagian lain.</li>
        </ul>
      )}
    </div>
  )
}
