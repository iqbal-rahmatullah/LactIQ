import { create } from 'zustand'
import { addEdge, type Connection, type Edge, type EdgeChangeset, type Node, type NodeChangeset, type XYPosition } from '@xyflow/react'
import { CATALOG, type AssetSpec, type EquipData, type EquipKind, type GroupData, type PipeData } from '@/features/data-pabrik/editor/catalog'
import { boxOf, fromConfig, initial, layoutGroup, specFor, type Snapshot } from '@/features/data-pabrik/editor/initial'
import type { PlantConfig } from '@/lib/api'

interface PlantConfigState extends Snapshot {
  /** Isi terakhir dari server (dasar simpan dan "Kembalikan"). */
  base: PlantConfig | null
  past: Snapshot[]
  future: Snapshot[]
  onNodesChange: (changes: NodeChangeset<Node>) => void
  onEdgesChange: (changes: EdgeChangeset<Edge>) => void
  /** Simpan keadaan sekarang ke riwayat undo (panggil sebelum perubahan). */
  snapshot: () => void
  connect: (c: Connection) => void
  addEquipment: (kind: EquipKind, position: XYPosition) => string
  updateNode: (id: string, patch: Record<string, unknown>) => void
  updateEdge: (id: string, patch: Partial<PipeData>) => void
  updateSpec: (id: string, patch: Partial<AssetSpec>) => void
  select: (id: string) => void
  deleteSelected: () => number
  /** Gabungkan mesin terpilih (minimal 2, belum bergrup) jadi satu grup. */
  createGroup: (name: string) => string | null
  addToGroup: (groupId: string, memberId: string) => void
  addNewToGroup: (groupId: string) => string | null
  removeFromGroup: (memberId: string) => void
  /** Bubarkan grup; pipa ke grup dipecah jadi pipa ke tiap anggota. */
  ungroup: (groupId: string) => void
  undo: () => void
  redo: () => void
  /** Muat isi server. Tanpa `force`, ubahan yang belum disimpan (ada riwayat undo) dipertahankan. */
  load: (config: PlantConfig, force?: boolean) => void
  /** Buang ubahan, kembali ke isi server terakhir. */
  reset: () => void
  /** Kembalikan id mesin yang belum tersambung pipa apa pun, sekaligus menandainya. */
  checkRoutes: () => string[]
}

function nextId(nodes: Node[], prefix: string) {
  const max = nodes.reduce((a, n) => (n.id.startsWith(`${prefix}-`) ? Math.max(a, Number(n.id.split('-').pop()) || 0) : a), 0)
  return `${prefix}-${String(max + 1).padStart(2, '0')}`
}

const deselect = (nodes: Node[]) => nodes.map((n) => (n.selected ? { ...n, selected: false } : n))
const kindOf = (n: Node) => (n.data as EquipData).kind
const LIMIT = 50

export const usePlantConfig = create<PlantConfigState>()((set, get) => {
  const change = (fn: (s: PlantConfigState) => Partial<Snapshot>) => {
    get().snapshot()
    set((s) => fn(s))
  }
  return {
    ...initial(),
    base: null,
    past: [],
    future: [],
    onNodesChange: (changes) => set((s) => ({ nodes: changes.applyTo(s.nodes) })),
    onEdgesChange: (changes) => set((s) => ({ edges: changes.applyTo(s.edges) })),
    snapshot: () => set((s) => ({ past: [...s.past.slice(-LIMIT), { nodes: s.nodes, edges: s.edges, specs: s.specs }], future: [] })),
    connect: (c) => {
      if (!c.source || !c.target || c.source === c.target) return
      const data: PipeData = { kind: 'susu', flow_type: 'main_milk', max_flow_lph: null }
      const edge: Edge = { ...c, id: `${c.source}>${c.target}#${Date.now()}`, type: 'epipe', data, selected: true }
      change((s) => ({
        edges: addEdge(
          edge,
          s.edges.map((e): Edge => ({ ...e, selected: false })),
        ),
      }))
    },
    addEquipment: (kind, position) => {
      const id = nextId(get().nodes, CATALOG[kind].prefix)
      const [w, h] = CATALOG[kind].size
      const data: EquipData = { kind, label: id, level: 0 }
      change((s) => ({
        nodes: [...deselect(s.nodes), { id, type: 'equip', position: { x: position.x - w / 2, y: position.y - h / 2 }, data, selected: true }],
        edges: s.edges.map((e) => ({ ...e, selected: false })),
        specs: { ...s.specs, [id]: specFor(id, kind) },
      }))
      return id
    },
    updateNode: (id, patch) => set((s) => ({ nodes: s.nodes.map((n) => (n.id === id ? { ...n, data: { ...n.data, ...patch } } : n)) })),
    updateEdge: (id, patch) => set((s) => ({ edges: s.edges.map((e) => (e.id === id ? { ...e, data: { ...e.data, ...patch } } : e)) })),
    updateSpec: (id, patch) => set((s) => ({ specs: { ...s.specs, [id]: { ...s.specs[id], ...patch } } })),
    select: (id) => set((s) => ({ nodes: s.nodes.map((n) => ({ ...n, selected: n.id === id })), edges: s.edges.map((e) => ({ ...e, selected: false })) })),
    deleteSelected: () => {
      const { nodes, edges } = get()
      const picked = nodes.filter((n) => n.selected && n.deletable !== false).map((n) => n.id)
      const gone = new Set([...picked, ...nodes.filter((n) => n.parentId && picked.includes(n.parentId)).map((n) => n.id)])
      const goneEdges = edges.filter((e) => e.selected || gone.has(e.source) || gone.has(e.target))
      if (!gone.size && !goneEdges.length) return 0
      change(() => ({ nodes: nodes.filter((n) => !gone.has(n.id)), edges: edges.filter((e) => !goneEdges.includes(e)) }))
      return gone.size + goneEdges.length
    },
    createGroup: (name) => {
      const { nodes } = get()
      const picked = nodes.filter((n) => n.selected && n.type === 'equip' && !n.parentId && kindOf(n) !== 'header')
      if (picked.length < 2) return null
      const id = nextId(nodes, 'GRP')
      const boxes = picked.map((n) => boxOf(nodes, n.id))
      const position = { x: Math.min(...boxes.map((b) => b.x)) - 12, y: Math.min(...boxes.map((b) => b.y)) - 30 }
      const group: Node = { id, type: 'egroup', position, data: { label: name, cols: Math.min(8, picked.length) } satisfies GroupData, selected: true }
      const ids = new Set(picked.map((n) => n.id))
      const stages = nodes.filter((n) => n.type === 'stage').length
      let next = deselect(nodes).map((n) => (ids.has(n.id) ? { ...n, parentId: id, extent: 'parent' as const } : n))
      next = [...next.slice(0, stages), group, ...next.slice(stages)]
      change(() => ({ nodes: layoutGroup(next, id) }))
      return id
    },
    addToGroup: (groupId, memberId) =>
      change((s) => ({
        nodes: layoutGroup(
          s.nodes.map((n) => (n.id === memberId ? { ...n, parentId: groupId, extent: 'parent' as const, selected: false } : n)),
          groupId,
        ),
      })),
    addNewToGroup: (groupId) => {
      const { nodes } = get()
      const first = nodes.find((n) => n.parentId === groupId)
      if (!first) return null
      const kind = kindOf(first)
      const id = nextId(nodes, CATALOG[kind].prefix)
      const data: EquipData = { kind, label: id, level: 0 }
      change((s) => ({
        nodes: layoutGroup([...s.nodes, { id, type: 'equip', position: { x: 0, y: 0 }, data, parentId: groupId, extent: 'parent' }], groupId),
        specs: { ...s.specs, [id]: { ...specFor(id, kind), compatible_product_family: [...(s.specs[first.id]?.compatible_product_family ?? [])] } },
      }))
      return id
    },
    removeFromGroup: (memberId) =>
      change((s) => {
        const member = s.nodes.find((n) => n.id === memberId)
        const group = s.nodes.find((n) => n.id === member?.parentId)
        if (!member || !group) return {}
        const position = { x: group.position.x + (group.width ?? 0) + 30, y: group.position.y + member.position.y }
        const nodes = s.nodes.map((n) => (n.id === memberId ? { ...n, parentId: undefined, extent: undefined, position } : n))
        return { nodes: layoutGroup(nodes, group.id) }
      }),
    ungroup: (groupId) =>
      change((s) => {
        const group = s.nodes.find((n) => n.id === groupId)
        if (!group) return {}
        const members = s.nodes.filter((n) => n.parentId === groupId)
        const nodes = s.nodes
          .filter((n) => n.id !== groupId)
          .map((n) =>
            n.parentId === groupId
              ? { ...n, parentId: undefined, extent: undefined, position: { x: group.position.x + n.position.x, y: group.position.y + n.position.y } }
              : n,
          )
        const edges = s.edges.flatMap((e) => {
          if (e.source !== groupId && e.target !== groupId) return [e]
          return members.map((m) => ({
            ...e,
            id: `${e.id}~${m.id}`,
            source: e.source === groupId ? m.id : e.source,
            target: e.target === groupId ? m.id : e.target,
          }))
        })
        return { nodes, edges }
      }),
    undo: () =>
      set((s) => {
        const prev = s.past[s.past.length - 1]
        if (!prev) return s
        return { ...prev, past: s.past.slice(0, -1), future: [{ nodes: s.nodes, edges: s.edges, specs: s.specs }, ...s.future] }
      }),
    redo: () =>
      set((s) => {
        const next = s.future[0]
        if (!next) return s
        return { ...next, future: s.future.slice(1), past: [...s.past, { nodes: s.nodes, edges: s.edges, specs: s.specs }] }
      }),
    load: (config, force) => {
      if (!force && get().base && get().past.length) return
      set({ ...fromConfig(config), base: config, past: [], future: [] })
    },
    reset: () => {
      const base = get().base
      set({ ...(base ? fromConfig(base) : initial()), past: [], future: [] })
    },
    checkRoutes: () => {
      const { nodes, edges } = get()
      const linked = new Set(edges.flatMap((e) => [e.source, e.target]))
      // anggota grup ikut tersambung lewat pipa grupnya
      const isLinked = (n: Node) => linked.has(n.id) || (!!n.parentId && linked.has(n.parentId))
      const orphans = nodes.filter((n) => (n.type === 'equip' || n.type === 'egroup') && !isLinked(n)).map((n) => n.id)
      set({ nodes: nodes.map((n) => (n.type === 'equip' ? { ...n, data: { ...n.data, warn: orphans.includes(n.id) } } : n)) })
      return orphans
    },
  }
})
