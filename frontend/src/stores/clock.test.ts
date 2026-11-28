import { describe, expect, it, vi } from 'vitest'
import { addMinutesWib, useClock } from './clock'

describe('jam demo', () => {
  it('mulai dari jam demo dan bisa dimajukan', () => {
    useClock.setState({ iso: '2026-11-11T10:30:00+07:00' })
    useClock.getState().advance(15)
    expect(useClock.getState().iso).toBe('2026-11-11T10:45:00+07:00')
  })

  it('tetap sama sesudah halaman dimuat ulang di tab yang sama (tombol hari H tidak mundur jam)', async () => {
    useClock.setState({ iso: '2026-11-11T10:30:00+07:00' })
    useClock.getState().advance(30)
    vi.resetModules()
    const fresh = await import('./clock')
    expect(fresh.useClock.getState().iso).toBe('2026-11-11T11:00:00+07:00')
  })

  it('melewati tengah malam ke hari berikutnya (WIB)', () => {
    expect(addMinutesWib('2026-11-11T23:50:00+07:00', 15)).toBe('2026-11-12T00:05:00+07:00')
  })
})
