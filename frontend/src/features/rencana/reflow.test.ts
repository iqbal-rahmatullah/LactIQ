import { describe, expect, it } from 'vitest'
import { BOARD_LANES, BOARD_ORDERS } from '@/mocks/schedule'
import { SETTINGS_DEFAULT } from '@/stores/settings'
import { diffPlans, reflow } from './reflow'

const move = (id: string, patch: { lane?: string; start?: number }) => BOARD_ORDERS.map((o) => (o.id === id ? { ...o, ...patch, pinned: true } : o))

describe('reflow', () => {
  it('jadwal awal: 12 order tepat waktu, tanpa bentrok', () => {
    const p = reflow(BOARD_ORDERS, BOARD_LANES, SETTINGS_DEFAULT)
    expect(p.orders).toHaveLength(12)
    expect(p.onTime).toBe(12)
    expect(p.clashes).toEqual([])
  })

  it('order yang disisipkan mendorong order berikutnya + CIP', () => {
    // ORD-09 (Full Cream) dipindah ke depan ORD-06 (Cokelat) di FL-05+06
    const p = reflow(move('ORD-09', { start: 18 }), BOARD_LANES, SETTINGS_DEFAULT)
    const o9 = p.orders.find((o) => o.id === 'ORD-09')!
    const o6 = p.orders.find((o) => o.id === 'ORD-06')!
    expect(o9.start).toBe(18)
    expect(o6.start).toBe(o9.end + SETTINGS_DEFAULT.changeover_variant_min / 60)
    expect(o6.gap?.label).toBe('Ganti rasa')
  })

  it('FL-07 dan FL-08 berbagi AT-04: jalan bersamaan dengan produk beda = bentrok', () => {
    const p = reflow(move('ORD-08', { start: 10 }), BOARD_LANES, SETTINGS_DEFAULT)
    expect(p.clashes).toEqual([['ORD-03', 'ORD-08']])
  })

  it('terlambat dihitung dari batas order', () => {
    const p = reflow(move('ORD-05', { start: 20 }), BOARD_LANES, SETTINGS_DEFAULT)
    expect(p.orders.find((o) => o.id === 'ORD-05')!.late).toBe(10)
  })

  it('order dirapatkan setelah CIP/ganti produk, kecuali yang dikunci', () => {
    const p = reflow(BOARD_ORDERS, BOARD_LANES, SETTINGS_DEFAULT)
    const o1 = p.orders.find((o) => o.id === 'ORD-01')!
    const o4 = p.orders.find((o) => o.id === 'ORD-04')!
    expect(o4.start).toBe(o1.end + SETTINGS_DEFAULT.changeover_variant_min / 60)
    expect(p.orders.some((o) => o.idle)).toBe(false)
    const pinned = reflow(move('ORD-04', { start: 18 }), BOARD_LANES, SETTINGS_DEFAULT)
    expect(pinned.orders.find((o) => o.id === 'ORD-04')!.idle).toBeDefined()
  })

  it('detail perubahan: yang diseret ditandai manual, sisanya ikut bergeser', () => {
    const before = reflow(BOARD_ORDERS, BOARD_LANES, SETTINGS_DEFAULT)
    const after = reflow(move('ORD-09', { start: 18 }), BOARD_LANES, SETTINGS_DEFAULT)
    const changes = diffPlans(before, after, new Set(['ORD-09']))
    expect(changes.find((c) => c.after.id === 'ORD-09')?.manual).toBe(true)
    expect(changes.find((c) => c.after.id === 'ORD-06')?.cause).toContain('setelah ORD-09')
  })
})
