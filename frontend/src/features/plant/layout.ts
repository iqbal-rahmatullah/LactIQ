import type { Edge, Node } from '@xyflow/react'
import { PIPES } from '@/mocks/plant'
import type { MachineKind } from '@/types/domain'

export const IMG_SIZE: Record<MachineKind, [w: number, h: number]> = {
  bay: [104, 40],
  degasser: [34, 58],
  rmt: [32, 48],
  thermizer: [76, 50],
  separator: [50, 52],
  sfp: [26, 39],
  premix: [36, 54],
  mix: [32, 48],
  cream: [30, 45],
  sterilizer: [104, 72],
  aseptic: [36, 55],
  filler: [92, 58],
}

export type StageData = { title: string; color: string; tint: string }
export type MachineData = { id: string }
export type LineData = { at: string; fillers: string[] }

const stage = (id: string, x: number, y: number, w: number, h: number, data: StageData): Node<StageData, 'stage'> => ({
  id,
  type: 'stage',
  position: { x, y },
  data,
  width: w,
  height: h,
  selectable: false,
  draggable: false,
  zIndex: -1,
})
const mach = (id: string, x: number, y: number): Node<MachineData, 'machine'> => ({ id, type: 'machine', position: { x, y }, data: { id } })

const COLS = [125, 390, 655, 920, 1185]

export const PLANT_NODES: Node[] = [
  stage('stage-1', -12, 0, 272, 320, { title: '1 · Penerimaan', color: '#15803D', tint: '#EEF7EF' }),
  stage('stage-2', 272, 0, 230, 320, { title: '2 · Proses panas', color: '#1464FA', tint: '#EEF4FF' }),
  stage('stage-3', 514, 0, 820, 320, { title: '3 · Penyimpanan & pencampuran', color: '#0E7490', tint: '#E9F7FA' }),
  stage('stage-4', -12, 340, 1346, 500, { title: '4 · Sterilisasi → aseptic → pengisian', color: '#BE185D', tint: '#FDF2F8' }),
  mach('UB-01', 0, 44),
  mach('UB-02', 0, 112),
  mach('UB-03', 0, 180),
  mach('UB-04', 0, 248),
  mach('DG-01', 176, 70),
  mach('DG-02', 176, 200),
  mach('RMT-01', 290, 64),
  mach('RMT-02', 346, 64),
  mach('RMT-03', 402, 64),
  mach('TH-01', 286, 190),
  mach('TH-02', 400, 190),
  mach('SEP-01', 530, 50),
  mach('SEP-02', 530, 196),
  { id: 'SFP', type: 'storage', position: { x: 612, y: 44 }, data: {} },
  mach('PREMIX-01', 1064, 46),
  mach('MIX-01', 1132, 50),
  mach('MIX-02', 1196, 50),
  mach('CRT-01', 1080, 196),
  mach('CRT-02', 1150, 196),
  ...COLS.flatMap((cx, i) => {
    const n = i + 1
    const f1 = `FL-${String(2 * i + 1).padStart(2, '0')}`
    const f2 = `FL-${String(2 * i + 2).padStart(2, '0')}`
    return [
      mach(`ST-0${n}`, cx - 52, 392),
      mach(`AT-0${n}`, cx - 18, 538),
      mach(f1, cx - 118, 640),
      mach(f2, cx + 26, 640),
      { id: `line-${n}`, type: 'line', position: { x: cx - 120, y: 770 }, data: { at: `AT-0${n}`, fillers: [f1, f2] }, selectable: false } as Node<
        LineData,
        'line'
      >,
    ]
  }),
]

export function handles(from: string, to: string): { sourceHandle: string; targetHandle: string } {
  const horizontal =
    from.startsWith('UB') || from.startsWith('DG') || from.startsWith('TH') || from === 'PREMIX-01' || to === 'SFP' || (from === 'SFP' && to === 'PREMIX-01')
  // DG-01 mengisi 3 tangki mentah dari atas, supaya pipa tidak melintas di belakang tangki.
  if (to.startsWith('RMT')) return { sourceHandle: 'r', targetHandle: 't' }
  if (horizontal) return { sourceHandle: 'r', targetHandle: 'l' }
  if (to.startsWith('CRT')) return { sourceHandle: 'b', targetHandle: 'tb' }
  if (from.startsWith('CRT')) return { sourceHandle: 'st', targetHandle: 'tb' }
  return { sourceHandle: 'b', targetHandle: 't' }
}

export type PipeEdgeData = { pipeId: string }

export const PLANT_EDGES: Edge<PipeEdgeData, 'pipe'>[] = PIPES.map((p) => ({
  id: p.id,
  source: p.from,
  target: p.to,
  type: 'pipe',
  data: { pipeId: p.id },
  ...handles(p.from, p.to),
}))
