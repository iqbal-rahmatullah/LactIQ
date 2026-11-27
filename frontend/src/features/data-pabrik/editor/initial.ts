import type { Edge, Node, XYPosition } from '@xyflow/react'
import { PLANT_NODES } from '@/features/plant/layout'
import type { AssetBody, ConnectionBody, PlantConfig } from '@/lib/api'
import { ASSET_FAMILIES, CONNECTIONS, GROUPS, HEADERS, LINE_DEDICATION, type Family, type FlowType } from '@/mocks/assets'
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

const BOUNDARY = new Set(['Farm Supply Boundary', 'Road Tanker Delivery Boundary', 'Finished Goods Batch Boundary'])
const KIND_OF_TYPE: Record<string, EquipKind> = Object.fromEntries(Object.entries(CATALOG).map(([kind, info]) => [info.type, kind as EquipKind]))

interface LayoutNode {
  id: string
  type: 'equip' | 'egroup'
  x: number
  y: number
  label: string
  kind?: EquipKind
  parentId?: string
  cols?: number
}
interface LayoutEdge {
  id: string
  source: string
  target: string
  sourceHandle?: string | null
  targetHandle?: string | null
  flow_type: FlowType
}
/** Tata letak kanvas yang disimpan server apa adanya (posisi, grup, sisi sambung). */
interface Layout {
  v: 1
  nodes: LayoutNode[]
  edges: LayoutEdge[]
}

const isLayout = (x: unknown): x is Layout => !!x && typeof x === 'object' && (x as Layout).v === 1 && Array.isArray((x as Layout).nodes)

/** Pipa ke grup = ke semua anggotanya. */
const membersOf = (nodes: Node[], id: string) => {
  const kids = nodes.filter((n) => n.parentId === id).map((n) => n.id)
  return kids.length ? kids : [id]
}

function specOf(a: AssetBody, kind: EquipKind): AssetSpec {
  const spec: AssetSpec = {
    asset_name: a.asset_name,
    compatible_product_family: a.compatible_product_family as Family[],
    capacity_l: a.capacity_l ?? null,
    input_flow_lph: a.input_flow_lph ?? null,
    output_flow_lph: a.output_flow_lph ?? null,
    process_speed_lph: a.process_speed_lph ?? null,
    holding_time_limit_hours: a.holding_time_limit_hours ?? null,
    cip_duration_minutes: a.cip_duration_minutes ?? null,
    speed_packph: a.speed_packph ?? null,
  }
  if (kind === 'header') spec.max_parallel_transfers = a.max_parallel_transfers ?? null
  if (kind === 'filler') {
    spec.allowed_sku_ids = a.allowed_sku_ids ?? []
    spec.pack_size_codes = a.pack_size_codes ?? []
    spec.source_aseptic_tank_id = a.source_aseptic_tank_id ?? undefined
  }
  return spec
}

function fromLayout(l: Layout, stages: Node[]): Pick<Snapshot, 'nodes' | 'edges'> {
  const level = new Map(MACHINES.map((m) => [m.id, m.level]))
  let nodes: Node[] = [
    ...stages,
    ...l.nodes.map((n): Node =>
      n.type === 'egroup'
        ? { id: n.id, type: 'egroup', position: { x: n.x, y: n.y }, data: { label: n.label, cols: n.cols ?? 4 } satisfies GroupData }
        : {
            id: n.id,
            type: 'equip',
            position: { x: n.x, y: n.y },
            data: { kind: n.kind ?? 'header', label: n.label, level: level.get(n.id) ?? 0 } satisfies EquipData,
            ...(n.parentId ? { parentId: n.parentId, extent: 'parent' as const } : {}),
          },
    ),
  ]
  for (const g of l.nodes.filter((n) => n.type === 'egroup')) nodes = layoutGroup(nodes, g.id)
  const edges = l.edges.map((e): Edge => ({
    id: e.id,
    source: e.source,
    target: e.target,
    sourceHandle: e.sourceHandle,
    targetHandle: e.targetHandle,
    type: 'epipe',
    data: { kind: kindOfFlow(e.flow_type), flow_type: e.flow_type, max_flow_lph: null } satisfies PipeData,
  }))
  return { nodes, edges }
}

/** Isi editor dari server: parameter dari master, posisi dari tata letak tersimpan (atau bawaan). */
export function fromConfig(config: PlantConfig): Snapshot {
  const def = initial()
  const saved = isLayout(config.layout)
    ? fromLayout(
        config.layout,
        def.nodes.filter((n) => n.type === 'stage'),
      )
    : def
  const assets = config.assets.filter((a) => !BOUNDARY.has(a.asset_type) && KIND_OF_TYPE[a.asset_type])
  const ids = new Set(assets.map((a) => a.asset_id))
  let nodes = saved.nodes.filter((n) => n.type !== 'equip' || ids.has(n.id))
  nodes = nodes.filter((n) => n.type !== 'egroup' || nodes.some((m) => m.parentId === n.id))
  const placed = new Set(nodes.map((n) => n.id))
  assets
    .filter((a) => !placed.has(a.asset_id))
    .forEach((a, i) =>
      nodes.push({
        id: a.asset_id,
        type: 'equip',
        position: { x: 1420, y: 40 + i * 96 },
        data: { kind: KIND_OF_TYPE[a.asset_type], label: a.asset_id, level: 0 } satisfies EquipData,
      }),
    )
  const present = new Set(nodes.map((n) => n.id))
  const byPair = new Map(config.connections.map((c) => [`${c.source_asset_id}>${c.destination_asset_id}`, c]))
  const covered = new Set<string>()
  const edges = saved.edges
    .filter((e) => present.has(e.source) && present.has(e.target))
    .flatMap((e): Edge[] => {
      const hits = membersOf(nodes, e.source)
        .flatMap((s) => membersOf(nodes, e.target).map((t) => byPair.get(`${s}>${t}`)))
        .filter((c): c is ConnectionBody => !!c)
      if (!hits.length) return []
      hits.forEach((c) => covered.add(`${c.source_asset_id}>${c.destination_asset_id}`))
      const flow = hits[0].flow_type as FlowType
      const max = Math.max(...hits.map((c) => c.max_flow_lph ?? 0))
      return [{ ...e, data: { kind: kindOfFlow(flow), flow_type: flow, max_flow_lph: max || null } satisfies PipeData }]
    })
  for (const c of config.connections) {
    const key = `${c.source_asset_id}>${c.destination_asset_id}`
    if (covered.has(key) || !present.has(c.source_asset_id) || !present.has(c.destination_asset_id)) continue
    const flow = c.flow_type as FlowType
    const edge = pipe(c.source_asset_id, c.destination_asset_id, flow, autoSides(boxOf(nodes, c.source_asset_id), boxOf(nodes, c.destination_asset_id)))
    edges.push({ ...edge, data: { kind: kindOfFlow(flow), flow_type: flow, max_flow_lph: c.max_flow_lph ?? null } satisfies PipeData })
  }
  const specs = Object.fromEntries(assets.map((a) => [a.asset_id, specOf(a, KIND_OF_TYPE[a.asset_type])]))
  return { nodes, edges, specs }
}

/** Isi editor → body `PUT /api/plant-config`. Kode yang diganti di editor menjadi ID aset baru. */
export function toConfig(s: Snapshot, base: PlantConfig): PlantConfig {
  const code = new Map(s.nodes.map((n) => [n.id, n.type === 'equip' ? (n.data as EquipData).label.trim() || n.id : n.id]))
  const typeOf = new Map(base.assets.map((a) => [a.asset_id, a.asset_type]))
  const boundary = base.assets.filter((a) => BOUNDARY.has(a.asset_type))
  const assets = s.nodes
    .filter((n) => n.type === 'equip')
    .map((n): AssetBody => {
      const kind = (n.data as EquipData).kind
      const sp = s.specs[n.id] ?? specFor(n.id, kind)
      return {
        asset_id: code.get(n.id) ?? n.id,
        asset_type: typeOf.get(n.id) ?? CATALOG[kind].type,
        asset_name: sp.asset_name,
        compatible_product_family: sp.compatible_product_family,
        capacity_l: sp.capacity_l,
        input_flow_lph: sp.input_flow_lph,
        output_flow_lph: sp.output_flow_lph,
        process_speed_lph: sp.process_speed_lph,
        holding_time_limit_hours: sp.holding_time_limit_hours,
        cip_duration_minutes: sp.cip_duration_minutes,
        speed_packph: sp.speed_packph,
        source_aseptic_tank_id: sp.source_aseptic_tank_id ? (code.get(sp.source_aseptic_tank_id) ?? sp.source_aseptic_tank_id) : null,
        allowed_sku_ids: sp.allowed_sku_ids ?? null,
        pack_size_codes: sp.pack_size_codes ?? null,
        max_parallel_transfers: sp.max_parallel_transfers ?? null,
      }
    })
  const idOf = new Map(base.connections.map((c) => [`${c.source_asset_id}>${c.destination_asset_id}`, c.connection_id]))
  const seen = new Set<string>()
  const pipes: ConnectionBody[] = []
  for (const e of s.edges) {
    const d = e.data as PipeData
    for (const a of membersOf(s.nodes, e.source))
      for (const b of membersOf(s.nodes, e.target)) {
        const [src, dst] = [code.get(a) ?? a, code.get(b) ?? b]
        const key = `${src}>${dst}`
        if (seen.has(key)) continue
        seen.add(key)
        pipes.push({
          connection_id: idOf.get(key) ?? null,
          source_asset_id: src,
          destination_asset_id: dst,
          max_flow_lph: d.max_flow_lph,
          flow_type: d.flow_type,
        })
      }
  }
  const outer = new Set(boundary.map((a) => a.asset_id))
  const alive = new Set([...outer, ...assets.map((a) => a.asset_id)])
  const kept = base.connections.filter(
    (c) => (outer.has(c.source_asset_id) || outer.has(c.destination_asset_id)) && alive.has(c.source_asset_id) && alive.has(c.destination_asset_id),
  )
  const layout: Layout = {
    v: 1,
    nodes: s.nodes
      .filter((n) => n.type === 'equip' || n.type === 'egroup')
      .map((n): LayoutNode => {
        const at = { id: code.get(n.id) ?? n.id, x: n.position.x, y: n.position.y }
        if (n.type === 'egroup') return { ...at, type: 'egroup', label: (n.data as GroupData).label, cols: (n.data as GroupData).cols }
        return { ...at, type: 'equip', label: code.get(n.id) ?? n.id, kind: (n.data as EquipData).kind, parentId: n.parentId }
      }),
    edges: s.edges.map((e) => ({
      id: e.id,
      source: code.get(e.source) ?? e.source,
      target: code.get(e.target) ?? e.target,
      sourceHandle: e.sourceHandle,
      targetHandle: e.targetHandle,
      flow_type: (e.data as PipeData).flow_type,
    })),
  }
  return { assets: [...boundary, ...assets], connections: [...kept, ...pipes], layout: layout as unknown as PlantConfig['layout'] }
}
