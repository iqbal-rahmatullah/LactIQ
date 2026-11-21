import { describe, expect, it } from 'vitest'
import { computeRoutes, type Rect } from './routing'

const rects = new Map<string, Rect>([
  ['SFP', { x: 0, y: 0, w: 100, h: 40 }],
  ['ST-01', { x: -200, y: 200, w: 60, h: 40 }],
  ['ST-02', { x: 200, y: 200, w: 60, h: 40 }],
  ['MIX', { x: 300, y: 0, w: 40, h: 40 }],
])

describe('computeRoutes', () => {
  it('pipa dari sisi yang sama dijajarkan, urut kiri ke kanan', () => {
    const r = computeRoutes(rects, [
      { id: 'a', source: 'SFP', target: 'ST-02', sourceSide: 'b', targetSide: 't' },
      { id: 'b', source: 'SFP', target: 'ST-01', sourceSide: 'b', targetSide: 't' },
    ])
    expect(r.get('b')!.ds).toBeLessThan(r.get('a')!.ds)
  })

  it('ruas mendatar yang bertumpuk dipisah ke jalur berbeda', () => {
    const r = computeRoutes(rects, [
      { id: 'a', source: 'SFP', target: 'ST-02', sourceSide: 'b', targetSide: 't' },
      { id: 'b', source: 'MIX', target: 'ST-01', sourceSide: 'b', targetSide: 't' },
    ])
    expect(Math.abs(r.get('a')!.centerY! - r.get('b')!.centerY!)).toBeGreaterThanOrEqual(7)
  })
})
