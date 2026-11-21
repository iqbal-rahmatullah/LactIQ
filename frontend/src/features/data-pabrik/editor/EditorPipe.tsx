import { memo } from 'react'
import { BaseEdge, getSmoothStepPath, type Edge, type EdgeProps } from '@xyflow/react'
import { pathOf, useRoutedPath } from '@/features/plant/routing'
import { useProduction } from '@/stores/production'
import type { PipeData, PipeKind } from './catalog'

const COLOR: Record<PipeKind, string> = {
  susu: 'var(--color-pipe-milk)',
  cream: 'var(--color-pipe-cream)',
  premix: 'var(--color-pipe-premix)',
  campuran: 'var(--color-pipe-mix)',
}

export const EditorPipe = memo(function EditorPipe(props: EdgeProps<Edge<PipeData, 'epipe'>>) {
  const { id, sourceX, sourceY, targetX, targetY, sourcePosition, targetPosition, data, selected } = props
  const routed = useRoutedPath(id, { sourceX, sourceY, targetX, targetY, sourcePosition, targetPosition })
  const { points, ...ends } = routed
  const [path, lx, ly] = points ? pathOf(points) : getSmoothStepPath({ ...ends, sourcePosition, targetPosition, borderRadius: 10, offset: 18 })
  const broken = useProduction((s) => !!s.pipeDown[id])
  const core = broken ? 'var(--color-danger)' : COLOR[data?.kind ?? 'susu']
  return (
    <g>
      <path d={path} fill="none" stroke={selected ? '#BFD3FF' : 'var(--color-casing)'} strokeWidth={selected ? 14 : 10} strokeLinecap="round" />
      <BaseEdge id={id} path={path} interactionWidth={22} style={{ stroke: core, strokeWidth: 4, strokeLinecap: 'round' }} />
      {broken && (
        <g transform={`translate(${lx} ${ly})`} style={{ pointerEvents: 'none' }}>
          <circle r={10} fill="white" stroke="var(--color-danger)" strokeWidth={2.5} />
          <path d="M-4 -4 L4 4 M4 -4 L-4 4" stroke="var(--color-danger)" strokeWidth={2.5} strokeLinecap="round" />
        </g>
      )}
    </g>
  )
})
