import { createContext, createElement, useContext, useMemo, type ReactNode } from 'react'
import { useNodesStore, useReactFlowStoreApi, type Edge } from '@xyflow/react'

/**
 * Rapikan jalur pipa: pipa di sisi yang sama dijajarkan, ruas tengah dicarikan jalur kosong,
 * pipa yang menembus mesin dibuat memutar.
 * ponytail: heuristik serakah, bukan pathfinding penuh; ganti ke router orthogonal (mis. ELK) kalau tata letak makin padat.
 */

export type Side = 'l' | 'r' | 't' | 'b'
export interface Rect {
  x: number
  y: number
  w: number
  h: number
}
export interface PipeIn {
  id: string
  source: string
  target: string
  sourceSide: Side
  targetSide: Side
}
export interface Route {
  /** Geser titik sambung di sepanjang sisi mesin (px). */
  ds: number
  dt: number
  centerX?: number
  centerY?: number
  points?: Pt[]
}
export interface Pt {
  x: number
  y: number
}

const SPACING = 10 // jarak antar pipa sejajar
const CLEAR = 7 // jarak minimum dua ruas sejajar
const MARGIN = 12 // jarak ruas tengah dari mesin asal/tujuan

/** Id handle di proyek ini → sisi. Peta aliran memakai 'st' (sumber atas) dan 'tb' (tujuan bawah). */
export const sideOf = (h?: string | null): Side => (h === 'l' ? 'l' : h === 'r' ? 'r' : h === 't' || h === 'st' ? 't' : 'b')

const point = (r: Rect, s: Side) =>
  s === 'l'
    ? { x: r.x, y: r.y + r.h / 2 }
    : s === 'r'
      ? { x: r.x + r.w, y: r.y + r.h / 2 }
      : s === 't'
        ? { x: r.x + r.w / 2, y: r.y }
        : { x: r.x + r.w / 2, y: r.y + r.h }
const vertical = (s: Side) => s === 't' || s === 'b'

export function computeRoutes(rects: Map<string, Rect>, pipes: PipeIn[], obstacles: string[] = [...rects.keys()]): Map<string, Route> {
  const routes = new Map<string, Route>(pipes.map((p) => [p.id, { ds: 0, dt: 0 }]))
  const valid = pipes.filter((p) => rects.has(p.source) && rects.has(p.target))

  // 1. jajarkan pipa di sisi yang sama, urut menurut posisi ujung lainnya supaya tidak bersilangan
  const ports = new Map<string, { id: string; end: 's' | 't'; other: number; len: number }[]>()
  for (const p of valid) {
    for (const end of ['s', 't'] as const) {
      const node = end === 's' ? p.source : p.target
      const side = end === 's' ? p.sourceSide : p.targetSide
      const otherRect = rects.get(end === 's' ? p.target : p.source)!
      const o = point(otherRect, end === 's' ? p.targetSide : p.sourceSide)
      const r = rects.get(node)!
      const key = `${node}:${side}`
      ports.set(key, [...(ports.get(key) ?? []), { id: p.id, end, other: vertical(side) ? o.x : o.y, len: vertical(side) ? r.w : r.h }])
    }
  }
  for (const list of ports.values()) {
    if (list.length < 2) continue
    list.sort((a, b) => a.other - b.other)
    const gap = Math.min(SPACING, (list[0].len * 0.8) / (list.length - 1))
    list.forEach((item, i) => {
      const r = routes.get(item.id)!
      const off = (i - (list.length - 1) / 2) * gap
      if (item.end === 's') r.ds = off
      else r.dt = off
    })
  }

  // 2. cari jalur tengah yang kosong
  const hSegs: { y: number; a: number; b: number }[] = []
  const vSegs: { x: number; a: number; b: number }[] = []
  const blocked = (horizontal: boolean, at: number, a: number, b: number, skip: string[]) => {
    const segs = horizontal ? hSegs.map((s) => [s.y, s.a, s.b]) : vSegs.map((s) => [s.x, s.a, s.b])
    if (segs.some(([c, s0, s1]) => Math.abs(c - at) < CLEAR && s0 < b + 4 && a - 4 < s1)) return true
    return obstacles.some((id) => !skip.includes(id) && crosses(rects.get(id), horizontal, at, a, b))
  }

  const items = valid.map((p) => {
    const r = routes.get(p.id)!
    const s = point(rects.get(p.source)!, p.sourceSide)
    const t = point(rects.get(p.target)!, p.targetSide)
    if (vertical(p.sourceSide)) s.x += r.ds
    else s.y += r.ds
    if (vertical(p.targetSide)) t.x += r.dt
    else t.y += r.dt
    return { p, r, s, t }
  })
  // pipa pendek dulu (dapat jalur tengah alami), pipa panjang mencari jalur kosong
  items.sort((a, b) => Math.abs(a.t.x - a.s.x) + Math.abs(a.t.y - a.s.y) - (Math.abs(b.t.x - b.s.x) + Math.abs(b.t.y - b.s.y)))

  for (const { p, r, s, t } of items) {
    const skip = [p.source, p.target]
    const down = p.sourceSide === 'b' && p.targetSide === 't' && t.y - s.y > MARGIN * 2
    const up = p.sourceSide === 't' && p.targetSide === 'b' && s.y - t.y > MARGIN * 2
    const right = p.sourceSide === 'r' && p.targetSide === 'l' && t.x - s.x > MARGIN * 2
    const left = p.sourceSide === 'l' && p.targetSide === 'r' && s.x - t.x > MARGIN * 2
    if (down || up) {
      const lo = Math.min(s.y, t.y) + MARGIN
      const hi = Math.max(s.y, t.y) - MARGIN
      const [a, b] = [Math.min(s.x, t.x), Math.max(s.x, t.x)]
      const y = pick((lo + hi) / 2, lo, hi, (c) => !blocked(true, c, a, b, skip))
      const legHits = (x: number, y0: number, y1: number) =>
        obstacles.some((id) => !skip.includes(id) && crosses(rects.get(id), false, x, Math.min(y0, y1), Math.max(y0, y1)))
      if (legHits(s.x, s.y, y) || legHits(t.x, y, t.y)) {
        const dir = down ? 1 : -1
        const y1 = s.y + dir * MARGIN
        const y2 = t.y - dir * MARGIN
        const [v0, v1] = [Math.min(y1, y2), Math.max(y1, y2)]
        const lane = laneAround(
          a,
          b,
          (x) =>
            !blocked(false, x, v0, v1, skip) &&
            !blocked(true, y1, Math.min(s.x, x), Math.max(s.x, x), skip) &&
            !blocked(true, y2, Math.min(t.x, x), Math.max(t.x, x), skip),
        )
        if (lane !== null) {
          r.points = [s, { x: s.x, y: y1 }, { x: lane, y: y1 }, { x: lane, y: y2 }, { x: t.x, y: y2 }, t]
          vSegs.push({ x: lane, a: v0, b: v1 })
          hSegs.push({ y: y1, a: Math.min(s.x, lane), b: Math.max(s.x, lane) }, { y: y2, a: Math.min(t.x, lane), b: Math.max(t.x, lane) })
          continue
        }
      }
      r.centerY = y
      hSegs.push({ y, a, b })
      vSegs.push({ x: s.x, a: Math.min(s.y, y), b: Math.max(s.y, y) }, { x: t.x, a: Math.min(t.y, y), b: Math.max(t.y, y) })
    } else if (right || left) {
      const lo = Math.min(s.x, t.x) + MARGIN
      const hi = Math.max(s.x, t.x) - MARGIN
      const [a, b] = [Math.min(s.y, t.y), Math.max(s.y, t.y)]
      const x = pick((lo + hi) / 2, lo, hi, (c) => !blocked(false, c, a, b, skip))
      const legS = [Math.min(s.x, x), Math.max(s.x, x)] as const
      const legT = [Math.min(t.x, x), Math.max(t.x, x)] as const
      const hitsNode = (y: number, [x0, x1]: readonly [number, number]) => obstacles.some((id) => !skip.includes(id) && crosses(rects.get(id), true, y, x0, x1))
      if (hitsNode(s.y, legS) || hitsNode(t.y, legT)) {
        const dir = right ? 1 : -1
        const x1 = s.x + dir * MARGIN
        const x2 = t.x - dir * MARGIN
        const [h0, h1] = [Math.min(x1, x2), Math.max(x1, x2)]
        const lane = laneAround(
          Math.min(s.y, t.y),
          Math.max(s.y, t.y),
          (y) =>
            !blocked(true, y, h0, h1, skip) &&
            !blocked(false, x1, Math.min(s.y, y), Math.max(s.y, y), skip) &&
            !blocked(false, x2, Math.min(t.y, y), Math.max(t.y, y), skip),
        )
        if (lane !== null) {
          r.points = [s, { x: x1, y: s.y }, { x: x1, y: lane }, { x: x2, y: lane }, { x: x2, y: t.y }, t]
          hSegs.push({ y: lane, a: h0, b: h1 })
          vSegs.push({ x: x1, a: Math.min(s.y, lane), b: Math.max(s.y, lane) }, { x: x2, a: Math.min(t.y, lane), b: Math.max(t.y, lane) })
          continue
        }
      }
      r.centerX = x
      vSegs.push({ x, a, b })
      hSegs.push({ y: s.y, a: legS[0], b: legS[1] }, { y: t.y, a: legT[0], b: legT[1] })
    }
  }
  return routes
}

function crosses(r: Rect | undefined, horizontal: boolean, at: number, a: number, b: number) {
  if (!r) return false
  return horizontal ? at > r.y - 3 && at < r.y + r.h + 3 && a < r.x + r.w && b > r.x : at > r.x - 3 && at < r.x + r.w + 3 && a < r.y + r.h && b > r.y
}

function laneAround(top: number, bottom: number, free: (y: number) => boolean) {
  for (let k = 1; k <= 25; k++) {
    if (free(top - 18 - k * 8)) return top - 18 - k * 8
    if (free(bottom + 18 + k * 8)) return bottom + 18 + k * 8
  }
  return null
}

export function roundedPath(pts: Pt[], radius = 10) {
  let d = `M${pts[0].x} ${pts[0].y}`
  for (let i = 1; i < pts.length - 1; i++) {
    const [p, c, n] = [pts[i - 1], pts[i], pts[i + 1]]
    const din = Math.hypot(c.x - p.x, c.y - p.y)
    const dout = Math.hypot(n.x - c.x, n.y - c.y)
    const r = Math.min(radius, din / 2, dout / 2)
    if (!din || !dout) continue
    const a = { x: c.x - ((c.x - p.x) / din) * r, y: c.y - ((c.y - p.y) / din) * r }
    const b = { x: c.x + ((n.x - c.x) / dout) * r, y: c.y + ((n.y - c.y) / dout) * r }
    d += ` L${a.x} ${a.y} Q${c.x} ${c.y} ${b.x} ${b.y}`
  }
  const last = pts[pts.length - 1]
  return `${d} L${last.x} ${last.y}`
}

function pick(mid: number, lo: number, hi: number, free: (c: number) => boolean) {
  for (let k = 0; k <= 60; k++) {
    const c = mid + (k % 2 ? 1 : -1) * Math.ceil(k / 2) * 8
    if (c >= lo && c <= hi && free(c)) return c
  }
  return mid
}

const RouteCtx = createContext<Map<string, Route>>(new Map())
const NOT_OBSTACLE = new Set(['stage', 'line'])

/** Bungkus <ReactFlow> (di dalam ReactFlowProvider); edge membaca jalurnya lewat useRoutedPath(). */
export function PipeRoutes({ edges, children }: { edges: Edge[]; children: ReactNode }) {
  const api = useReactFlowStoreApi()
  // tanda tangan posisi & ukuran node: hitung ulang hanya saat ada yang bergeser/berubah ukuran
  const sig = useNodesStore((s) => {
    let out = ''
    s.nodeLookup.forEach((n) => {
      out += `${n.id}:${Math.round(n.internals.positionAbsolute.x)},${Math.round(n.internals.positionAbsolute.y)},${n.measured.width ?? 0},${n.measured.height ?? 0};`
    })
    return out
  })
  const routes = useMemo(() => {
    void sig
    const rects = new Map<string, Rect>()
    const obstacles: string[] = []
    api.nodesStore.getState().nodeLookup.forEach((n) => {
      const w = n.measured.width ?? n.width ?? 0
      const h = n.measured.height ?? n.height ?? 0
      if (!w || !h) return
      rects.set(n.id, { x: n.internals.positionAbsolute.x, y: n.internals.positionAbsolute.y, w, h })
      if (!NOT_OBSTACLE.has(n.type ?? '') && !n.parentId) obstacles.push(n.id)
    })
    const pipes = edges.map((e) => ({ id: e.id, source: e.source, target: e.target, sourceSide: sideOf(e.sourceHandle), targetSide: sideOf(e.targetHandle) }))
    return computeRoutes(rects, pipes, obstacles)
  }, [sig, edges, api])
  return createElement(RouteCtx.Provider, { value: routes }, children)
}

const NO_ROUTE: Route = { ds: 0, dt: 0 }

export function useRoutedPath(
  id: string,
  p: { sourceX: number; sourceY: number; targetX: number; targetY: number; sourcePosition: string; targetPosition: string },
) {
  const r = useContext(RouteCtx).get(id) ?? NO_ROUTE
  const sv = p.sourcePosition === 'top' || p.sourcePosition === 'bottom'
  const tv = p.targetPosition === 'top' || p.targetPosition === 'bottom'
  const sourceX = p.sourceX + (sv ? r.ds : 0)
  const sourceY = p.sourceY + (sv ? 0 : r.ds)
  const targetX = p.targetX + (tv ? r.dt : 0)
  const targetY = p.targetY + (tv ? 0 : r.dt)
  let points: Pt[] | undefined
  if (r.points) {
    // samakan ujung dengan posisi handle sebenarnya; ruas pertama/terakhir tetap mendatar
    points = r.points.map((q) => ({ ...q }))
    const n = points.length
    points[0] = { x: sourceX, y: sourceY }
    points[n - 1] = { x: targetX, y: targetY }
    if (sv) points[1].x = sourceX
    else points[1].y = sourceY
    if (tv) points[n - 2].x = targetX
    else points[n - 2].y = targetY
  }
  return { sourceX, sourceY, targetX, targetY, centerX: r.centerX, centerY: r.centerY, points }
}

export function pathOf(points: Pt[]): [path: string, lx: number, ly: number] {
  const mid = Math.floor((points.length - 1) / 2)
  return [roundedPath(points), (points[mid].x + points[mid + 1].x) / 2, (points[mid].y + points[mid + 1].y) / 2]
}
