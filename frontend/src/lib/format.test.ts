import { describe, expect, it } from 'vitest'
import { jam, liter, pct } from './format'
import { tankFile } from './machines'

describe('format', () => {
  it('memformat angka Indonesia', () => {
    expect(liter(25000)).toBe('25.000 L')
    expect(pct(0.62)).toBe('62%')
    expect(jam(10.5)).toBe('10.30')
  })

  it('memilih gambar tangki sesuai level isi', () => {
    expect(tankFile('tangki', 0)).toBe('tangki-0.png')
    expect(tankFile('tangki', 0.3)).toBe('tangki-35.png')
    expect(tankFile('aseptic', 0.7)).toBe('aseptic-65.png')
    expect(tankFile('tangki', 0.9)).toBe('tangki-95.png')
  })
})
