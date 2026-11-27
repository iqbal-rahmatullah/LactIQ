import { describe, expect, it } from 'vitest'
import { addDays, hariLabel, jam, jamWib, liter, pct, wibInput, wibIso } from './format'
import { tankFile } from './machines'

describe('format', () => {
  it('memformat angka Indonesia', () => {
    expect(liter(25000)).toBe('25.000 L')
    expect(pct(0.62)).toBe('62%')
    expect(jam(10.5)).toBe('10.30')
  })

  it('menampilkan jam API (UTC) sebagai jam WIB', () => {
    expect(jamWib('2026-11-11T03:30:00Z')).toBe('10.30')
    expect(jamWib('2026-11-10T17:05:00Z')).toBe('00.05')
    expect(hariLabel('2026-11-11')).toBe('Rab 11')
  })

  it('mengubah jam API ke isian datetime-local WIB dan kembali', () => {
    expect(wibInput('2026-11-11T03:30:00Z')).toBe('2026-11-11T10:30')
    expect(wibIso('2026-11-11T10:30')).toBe('2026-11-11T10:30:00+07:00')
    expect(addDays('2026-11-29', 3)).toBe('2026-12-02')
  })

  it('memilih gambar tangki sesuai level isi', () => {
    expect(tankFile('tangki', 0)).toBe('tangki-0.png')
    expect(tankFile('tangki', 0.3)).toBe('tangki-35.png')
    expect(tankFile('aseptic', 0.7)).toBe('aseptic-65.png')
    expect(tankFile('tangki', 0.9)).toBe('tangki-95.png')
  })
})
