import { describe, expect, it } from 'vitest'
import type { BayShift, Trip } from '@/lib/api'
import { bayClash, bayWait, changesToApply, durasi, movedText, shiftedBy, shiftLabel } from './bayPlan'

const at = (jam: string | null, asli = false) => ({ jam, asli })
const trip = (p: Partial<Trip> = {}): Trip =>
  ({
    delivery_id: 'FUT-RDLV-00001',
    planned_departure_time: '2026-11-10T21:33:00Z',
    berangkat_awal: null,
    lab_lolos: at('2026-11-11T01:01:00Z'),
    masuk_bay: at('2026-11-11T01:26:00Z'),
    ...p,
  }) as Trip

const shift = (id: string, baru: string): BayShift => ({ delivery_id: id, berangkat_lama: '2026-10-31T21:34:00Z', berangkat_baru: baru }) as BayShift

describe('antre bay di jadwal truk', () => {
  it('menghitung menit antre bay dari lolos lab sampai masuk bay', () => {
    expect(bayWait(trip())).toBe(25)
    expect(bayWait(trip({ masuk_bay: at(null) }))).toBeNull() // lab gagal / tidak datang
  })

  it('menghitung menit jam berangkat dimundurkan dari jadwal awal', () => {
    expect(shiftedBy(trip())).toBeNull()
    expect(shiftedBy(trip({ berangkat_awal: '2026-11-10T20:48:00Z' }))).toBe(45)
  })

  it('menit geser sama dengan selisih jam yang tampil (detik file mitra diabaikan)', () => {
    // jadwal awal 04.06.52 (tampil 04.06), PPIC mengetik 04.20 → mundur 14 mnt, bukan 13
    expect(shiftedBy(trip({ berangkat_awal: '2026-11-10T21:06:52.235Z', planned_departure_time: '2026-11-10T21:20:00Z' }))).toBe(14)
  })

  it('antre di bawah 1 menit tidak dihitung, sama dengan backend (jam asli bisa berdetik)', () => {
    const trips = [
      trip({ lab_lolos: at('2026-11-11T01:01:20Z', true), masuk_bay: at('2026-11-11T01:02:00Z') }), // 40 detik
      trip({ lab_lolos: at('2026-11-11T01:00:30Z', true), masuk_bay: at('2026-11-11T01:02:00Z') }), // 1,5 mnt
    ]
    expect(bayClash(trips)).toEqual({ truk: 1, menit: 2, maju: 0, mundur: 0 })
  })

  it('meringkas truk yang antre ≥ 1 menit dan yang sudah digeser', () => {
    const trips = [
      trip(),
      trip({ masuk_bay: at('2026-11-11T01:01:00Z') }),
      trip({ masuk_bay: at(null) }),
      trip({ berangkat_awal: '2026-11-10T20:48:00Z', masuk_bay: at('2026-11-11T01:01:00Z') }),
    ]
    expect(bayClash(trips)).toEqual({ truk: 1, menit: 25, maju: 0, mundur: 1 })
  })

  it('menulis geser dua arah dalam bahasa sederhana', () => {
    expect(shiftLabel(-20)).toBe('maju 20 mnt')
    expect(shiftLabel(75)).toBe('mundur 1 jam 15 mnt')
    expect(movedText(0, 0)).toBeNull()
    expect(movedText(0, 2)).toBe('2 truk berangkat lebih lambat dari jadwal awal supaya bay tidak bentrok.')
    expect(movedText(3, 0)).toBe('3 truk berangkat lebih awal dari jadwal awal supaya bay tidak bentrok.')
    expect(movedText(1, 2)).toBe('1 truk berangkat lebih awal dan 2 truk lebih lambat dari jadwal awal supaya bay tidak bentrok.')
  })

  it('mengirim jam usulan, atau jam ubahan PPIC (WIB), hanya untuk truk yang dicentang', () => {
    const rows = [shift('A', '2026-11-01T00:20:00Z'), shift('B', '2026-11-01T00:40:00Z'), shift('C', '2026-11-01T01:00:00Z')]
    expect(changesToApply(rows, new Set(['A', 'C']), { C: '2026-11-01T08:15' })).toEqual([
      { delivery_id: 'A', planned_departure_time: '2026-11-01T00:20:00Z' },
      { delivery_id: 'C', planned_departure_time: '2026-11-01T08:15:00+07:00' },
    ])
  })

  it('menulis lama geser dengan jam dan menit', () => {
    expect(durasi(45)).toBe('45 mnt')
    expect(durasi(60)).toBe('1 jam')
    expect(durasi(135)).toBe('2 jam 15 mnt')
  })
})
