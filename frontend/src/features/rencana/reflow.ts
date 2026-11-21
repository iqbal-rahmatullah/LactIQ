import type { Settings } from '@/stores/settings'

/**
 * Pratinjau cepat di browser setelah order diseret; angka final dari CP-SAT backend.
 * ponytail: CIP dan changeover tidak dijumlah, AT bersama hanya ditandai bentrok.
 */

export type Family = 'ESL 1 L' | 'UHT 1 L' | 'Skim' | '200 ml'

export interface Lane {
  id: string
  label: string
  at: string
  fits: Family[]
}

export interface BoardOrder {
  id: string
  sku: string
  label: string
  qty: number
  color: string
  lane: string
  /** Jam sejak Sen 06.00 (posisi yang diinginkan; bisa terdorong order sebelumnya). */
  start: number
  dur: number
  /** Diseret pengguna: tetap di jam itu walau ada waktu kosong sebelumnya. */
  pinned?: boolean
  due: number
}

export interface Placed extends BoardOrder {
  end: number
  /** Jam terlambat dari batas (0 = tepat waktu). */
  late: number
  gap?: { label: string; min: number; start: number; end: number }
  /** Filler kosong sebelum order ini (hanya terjadi kalau order dikunci di jam tertentu). */
  idle?: { start: number; end: number }
}

export interface Plan {
  orders: Placed[]
  clashes: [string, string][]
  changeovers: number
  onTime: number
}

export type GapRules = Pick<Settings, 'cip_flavour_min' | 'cip_ch_st_min' | 'changeover_variant_min' | 'changeover_size_min'>

export const family = (sku: string): Family =>
  sku.includes('Skim') ? 'Skim' : sku.includes('200 ml') ? '200 ml' : sku.startsWith('ESL') ? 'ESL 1 L' : 'UHT 1 L'
const flavour = (sku: string) => (sku.includes('Cokelat') ? 'Cokelat' : sku.includes('Stroberi') ? 'Stroberi' : sku.includes('Skim') ? 'Skim' : 'Full Cream')
const size = (sku: string) => (sku.includes('200 ml') ? '200 ml' : '1 L')

export function gapBetween(a: string, b: string, r: GapRules): { label: string; min: number } | null {
  const fa = flavour(a)
  const fb = flavour(b)
  if (fa !== fb) {
    if (fb === 'Full Cream' && (fa === 'Cokelat' || fa === 'Stroberi')) return { label: 'CIP', min: r.cip_flavour_min }
    if ((fa === 'Cokelat' && fb === 'Stroberi') || (fa === 'Stroberi' && fb === 'Cokelat')) return { label: 'CIP', min: r.cip_ch_st_min }
    return { label: 'Ganti rasa', min: r.changeover_variant_min }
  }
  if (size(a) !== size(b)) return { label: 'Ganti ukuran', min: r.changeover_size_min }
  return null
}

export function reflow(orders: BoardOrder[], lanes: Lane[], r: GapRules): Plan {
  const placed: Placed[] = []
  for (const lane of lanes) {
    const seq = orders.filter((o) => o.lane === lane.id).sort((a, b) => a.start - b.start || a.id.localeCompare(b.id))
    let prev: Placed | undefined
    for (const o of seq) {
      const g = prev ? gapBetween(prev.sku, o.sku, r) : null
      const ready = prev ? prev.end + (g?.min ?? 0) / 60 : 0
      // order dirapatkan ke jam siap; order pertama di lini dan order yang diseret tetap di jam pilihannya
      const start = !prev || o.pinned ? Math.max(o.start, ready) : ready
      const end = start + o.dur
      const p: Placed = {
        ...o,
        start,
        end,
        late: Math.max(0, end - o.due),
        gap: prev && g ? { ...g, start: prev.end, end: prev.end + g.min / 60 } : undefined,
        idle: prev && start - ready > 0.05 ? { start: ready, end: start } : undefined,
      }
      placed.push(p)
      prev = p
    }
  }
  const atOf = Object.fromEntries(lanes.map((l) => [l.id, l.at]))
  const clashes: [string, string][] = []
  for (const a of placed)
    for (const b of placed)
      if (a.id < b.id && a.lane !== b.lane && atOf[a.lane] === atOf[b.lane] && a.sku !== b.sku && a.start < b.end && b.start < a.end) clashes.push([a.id, b.id])
  return { orders: placed, clashes, changeovers: placed.filter((o) => o.gap).length, onTime: placed.filter((o) => !o.late).length }
}

export interface Change {
  before: Placed
  after: Placed
  manual: boolean
  cause: string
}

/** Order yang berubah lini/jam antara dua versi jadwal, beserta sebabnya. */
export function diffPlans(before: Plan, after: Plan, manualIds: Set<string>): Change[] {
  const old = new Map(before.orders.map((o) => [o.id, o]))
  const changed = (a: Placed, b: Placed) => a.lane !== b.lane || Math.abs(a.start - b.start) > 0.01 || Math.abs(a.end - b.end) > 0.01
  return after.orders
    .filter((a) => old.has(a.id) && changed(old.get(a.id)!, a))
    .sort((a, b) => a.start - b.start)
    .map((a) => {
      const manual = manualIds.has(a.id)
      const prev = after.orders.filter((o) => o.lane === a.lane && o.id !== a.id && o.end <= a.start + 0.01).sort((p, q) => q.end - p.end)[0]
      const after_ = prev ? ` setelah ${prev.id}${a.gap ? ` + ${a.gap.label.toLowerCase()} ${a.gap.min} menit` : ''}` : ''
      return { before: old.get(a.id)!, after: a, manual, cause: manual ? 'Dipindah manual' : `Ikut bergeser${after_}` }
    })
}
