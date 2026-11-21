import type { Edge, Node, XYPosition } from '@xyflow/react'
import { PLANT_NODES } from '@/features/plant/layout'
import { ASSET_FAMILIES, CONNECTIONS, GROUPS, HEADERS, LINE_DEDICATION, type FlowType } from '@/mocks/assets'
import { MACHINES } from '@/mocks/plant'
import { CATALOG, emptySpec, kindOfFlow, type AssetSpec, type EquipData, type EquipKind, type GroupData, type PipeData } from './catalog'

export type Snapshot = { nodes: Node[]; edges: Edge[]; specs: Record<string, AssetSpec> }
type Side = 'l' | 'r' | 't' | 'b'

const PAD = 12
const TITLE = 26
const NODE_PAD = 12 // padding kotak EquipNode di sekeliling gambar
const LABEL_H = 16

const GROUP_POS: Record<string, XYPosition> = { 'GRP-UB': { x: -6, y: 28 }, 'GRP-SFP': { x: 640, y: 34 }, 'GRP-CRT': { x: 1100, y: 200 } }
const HEADER_POS: Record<string, XYPosition> = {
  'RECEIVING-HDR': { x: 148, y: 150 },
  'THERM-OUT-HDR': { x: 498, y: 150 },
  'SFP-IN-HDR': { x: 598, y: 116 },
  'CREAM-IN-HDR': { x: 604, y: 286 },
  'SFP-OUT-HDR': { x: 823, y: 262 },
  'MIXED-OUT-HDR': { x: 1167, y: 140 },
  'CREAM-OUT-HDR': { x: 1250, y: 250 },
}
const MOVED: Record<string, XYPosition> = { 'DG-01': { x: 200, y: 70 }, 'DG-02': { x: 200, y: 200 } }

const nodeSize = (kind: EquipKind) => {
  const [w, h] = CATALOG[kind].size
  return { w: w + NODE_PAD, h: h + NODE_PAD + LABEL_H }
}

export function specFor(id: string, kind: EquipKind): AssetSpec {
  const spec = { ...emptySpec(HEADERS[id] ?? CATALOG[kind].type), compatible_product_family: [...(ASSET_FAMILIES[id] ?? [])] }
  if (kind === 'header') spec.max_parallel_transfers = null
  if (kind === 'filler') {
    const line = LINE_DEDICATION[id]
    spec.allowed_sku_ids = [...(line?.skus ?? [])]
    spec.pack_size_codes = [...(line?.packs ?? [])]
    spec.source_aseptic_tank_id = line?.at
  }
  return spec
}

/** Susun anggota grup dalam grid dan sesuaikan ukuran kotak grup. */
export function layoutGroup(nodes: Node[], groupId: string): Node[] {
  const group = nodes.find((n) => n.id === groupId)
  if (!group) return nodes
  const members = nodes.filter((n) => n.parentId === groupId)
  const sizes = members.map((m) => nodeSize((m.data as EquipData).kind))
  const cw = Math.max(40, ...sizes.map((s) => s.w + 6))
  const ch = Math.max(40, ...sizes.map((s) => s.h + 4))
  const cols = Math.max(1, Math.min((group.data as GroupData).cols, members.length))
  const rows = Math.max(1, Math.ceil(members.length / cols))
  const pos = new Map(members.map((m, i) => [m.id, { x: PAD + (i % cols) * cw + (cw - sizes[i].w) / 2, y: TITLE + Math.floor(i / cols) * ch }]))
  return nodes.map((n) => {
    if (n.id === groupId) return { ...n, width: Math.max(PAD * 2 + cols * cw, (group.data as GroupData).label.length * 7 + 64), height: TITLE + rows * ch }
    const p = pos.get(n.id)
    return p ? { ...n, position: p } : n
  })
}

/** Sisi sambung otomatis dari posisi relatif dua kotak. */
export function autoSides(a: { x: number; y: number; w: number; h: number }, b: { x: number; y: number; w: number; h: number }): [Side, Side] {
  const dx = b.x + b.w / 2 - (a.x + a.w / 2)
  const dy = b.y + b.h / 2 - (a.y + a.h / 2)
  if (Math.abs(dy) < 60) return dx > 0 ? ['r', 'l'] : ['l', 'r']
  return dy > 0 ? ['b', 't'] : ['t', 'b']
}

export function pipe(from: string, to: string, flow: FlowType, sides: [Side, Side]): Edge {
  const data: PipeData = { kind: kindOfFlow(flow), flow_type: flow, max_flow_lph: null }
  return { id: `${from}>${to}`, source: from, target: to, sourceHandle: sides[0], targetHandle: sides[1], type: 'epipe', data }
}

/** Kotak absolut (perkiraan sebelum React Flow mengukur) untuk memilih sisi sambung. */
export function boxOf(nodes: Node[], id: string) {
  const n = nodes.find((x) => x.id === id)
  if (!n) return { x: 0, y: 0, w: 0, h: 0 }
  const parent = n.parentId ? nodes.find((x) => x.id === n.parentId) : undefined
  const x = n.position.x + (parent?.position.x ?? 0)
  const y = n.position.y + (parent?.position.y ?? 0)
  if (n.type === 'egroup') return { x, y, w: n.width ?? 0, h: n.height ?? 0 }
  const s = nodeSize((n.data as EquipData).kind)
  return { x, y, w: s.w, h: s.h }
}

export function initial(): Snapshot {
  const memberOf = new Map(GROUPS.flatMap((g) => g.members.map((m) => [m, g.id] as const)))
  const machinePos = new Map(PLANT_NODES.filter((n) => n.type === 'machine').map((n) => [n.id, MOVED[n.id] ?? n.position]))

  const stages: Node[] = PLANT_NODES.filter((n) => n.type === 'stage').map((n) => ({ ...n, selectable: false, draggable: false, deletable: false }))
  const groups: Node[] = GROUPS.map((g) => ({ id: g.id, type: 'egroup', position: GROUP_POS[g.id], data: { label: g.name, cols: g.cols } satisfies GroupData }))
  const equip: Node[] = MACHINES.filter((m) => memberOf.has(m.id) || machinePos.has(m.id)).map((m) => {
    const data: EquipData = { kind: m.kind, label: m.id, level: m.level }
    const parentId = memberOf.get(m.id)
    return { id: m.id, type: 'equip', position: machinePos.get(m.id) ?? { x: 0, y: 0 }, data, ...(parentId ? { parentId, extent: 'parent' as const } : {}) }
  })
  const headers: Node[] = Object.keys(HEADERS).map((id) => ({
    id,
    type: 'equip',
    position: HEADER_POS[id],
    data: { kind: 'header', label: id } satisfies EquipData,
  }))

  let nodes = [...stages, ...groups, ...equip, ...headers]
  for (const g of GROUPS) nodes = layoutGroup(nodes, g.id)
  const edges = CONNECTIONS.map(([a, b, flow]) => pipe(a, b, flow, autoSides(boxOf(nodes, a), boxOf(nodes, b))))
  const specs: Record<string, AssetSpec> = Object.fromEntries([
    ...MACHINES.map((m) => [m.id, specFor(m.id, m.kind)] as const),
    ...Object.keys(HEADERS).map((id) => [id, specFor(id, 'header')] as const),
  ])
  return { nodes, edges, specs }
}
