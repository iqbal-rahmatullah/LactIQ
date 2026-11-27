import { describe, expect, it } from 'vitest'
import { addMinutesWib, useClock } from './clock'

describe('jam demo', () => {
  it('mulai dari jam demo dan bisa dimajukan', () => {
    useClock.setState({ iso: '2026-11-11T10:30:00+07:00' })
    useClock.getState().advance(15)
    expect(useClock.getState().iso).toBe('2026-11-11T10:45:00+07:00')
  })

  it('melewati tengah malam ke hari berikutnya (WIB)', () => {
    expect(addMinutesWib('2026-11-11T23:50:00+07:00', 15)).toBe('2026-11-12T00:05:00+07:00')
  })
})
