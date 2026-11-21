import { memo } from 'react'
import { BaseEdge, getSmoothStepPath, type Edge, type EdgeProps } from '@xyflow/react'
import { pipeState, useProduction } from '@/stores/production'
import type { PipeKind } from '@/types/domain'
import type { PipeEdgeData } from './layout'
import { useRouteSet } from './route'
import { pathOf, useRoutedPath } from './routing'

const PIPE_COLOR: Record<PipeKind, string> = {
  susu: 'var(--color-pipe-milk)',
  cream: 'var(--color-pipe-cream)',
  premix: 'var(--color-pipe-premix)',
  campuran: 'var(--color-pipe-mix)',
}

export const PipeEdge = memo(function PipeEdge(props: EdgeProps<Edge<PipeEdgeData, 'pipe'>>) {
  const { id, sourceX, sourceY, targetX, targetY, sourcePosition, targetPosition, data } = props
  const pipeId = data?.pipeId ?? id
  const pipe = useProduction((s) => s.pipes[pipeId])
  const state = useProduction((s) => pipeState(s, pipeId))
  const selected = useProduction((s) => s.selectedId === pipeId)
  const route = useRouteSet()
  const inRoute = route === null || (route.has(pipe.from) && route.has(pipe.to))

  const routed = useRoutedPath(id, { sourceX, sourceY, targetX, targetY, sourcePosition, targetPosition })
  const { points, ...ends } = routed
  const [path, lx, ly] = points ? pathOf(points) : getSmoothStepPath({ ...ends, sourcePosition, targetPosition, borderRadius: 10, offset: 18 })
  const core = state === 'berhenti' ? 'var(--color-danger)' : state === 'diam' ? 'var(--color-pipe-idle)' : PIPE_COLOR[pipe.kind]
  const opacity = inRoute ? 1 : 0.15

  return (
    <g style={{ opacity, transition: 'opacity .3s' }}>
      <path d={path} fill="none" stroke={selected ? '#BFD3FF' : 'var(--color-casing)'} strokeWidth={selected ? 14 : 10} strokeLinecap="round" />
      <BaseEdge id={id} path={path} interactionWidth={22} style={{ stroke: core, strokeWidth: 4, strokeLinecap: 'round' }} />
      {state === 'jalan' && (
        <path
          d={path}
          fill="none"
          stroke="white"
          strokeOpacity={0.75}
          strokeWidth={2}
          strokeDasharray="4 8"
          className="animate-flow"
          style={{ pointerEvents: 'none' }}
        />
      )}
      {state === 'berhenti' && (
        <g transform={`translate(${lx} ${ly})`} style={{ pointerEvents: 'none' }}>
          <circle r={10} fill="white" stroke="var(--color-danger)" strokeWidth={2.5} />
          <path d="M-4 -4 L4 4 M4 -4 L-4 4" stroke="var(--color-danger)" strokeWidth={2.5} strokeLinecap="round" />
        </g>
      )}
    </g>
  )
})
