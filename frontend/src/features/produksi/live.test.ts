import { describe, expect, it } from 'vitest'
import type { Schedule, Trip } from '@/lib/api'
import { liveState, UNTRACKED } from './live'

const h = (hour: number) => new Date(Date.UTC(2026, 10, 8, hour)).toISOString()
const schedule = {
  mulai: h(0),
  jalur: [{ path_id: 'P1', sterilizer: 'ST-01', aseptic_tank: 'AT-01', fillers: ['FL-01', 'FL-02'], gap_min: 105, hold_min: 480 }],
  kampanye: [
    {
      kode: 'P1-K01',
      path_id: 'P1',
      cairan: 'ESL-FC',
      mulai: h(1),
      selesai: h(5),
      cip_selesai: h(7),
      slots: [
        { filler: 'FL-01', jenis: 'siap', mulai: h(1), selesai: h(2), sku_id: null, packs: 0 },
        { filler: 'FL-01', jenis: 'isi', mulai: h(2), selesai: h(5), sku_id: 'ESL-FC-950-LOCAL', packs: 30000 },
      ],
    },
  ],
  nama_cairan: { 'ESL-FC': 'ESL Full Cream' },
  kurva: [
    { jam: h(0), siap_l: 1000, pakai_l: 0 },
    { jam: h(3), siap_l: 5000, pakai_l: 2000 },
  ],
} as unknown as Schedule
const ids = ['ST-01', 'AT-01', 'FL-01', 'FL-02', 'UB-01', 'UB-02', 'RMT-01']
const trips = [{ delivery_id: 'FUT-RDLV-00001', farm_id: 'FARM-01', status: 'bongkar', bay_id: 'UB-02', degassing_id: null }] as unknown as Trip[]

describe('status peta aliran dari jadwal berlaku', () => {
  it('kampanye berjalan: sterilizer & filler yang mengisi jalan, filler lain diam', () => {
    const live = liveState(schedule, trips, ids, h(3))
    expect(live.machines['ST-01']).toMatchObject({ status: 'jalan', orderId: 'P1-K01', label: 'P1-K01' })
    expect(live.machines['AT-01'].content).toBe('ESL Full Cream')
    expect(live.machines['FL-01']).toMatchObject({ status: 'jalan', label: 'FC 950 LOCAL' })
    expect(live.machines['FL-02'].status).toBe('diam')
    expect(live.running.map((r) => r.kode)).toEqual(['P1-K01'])
    expect(live.stockL).toBe(3000)
  })

  it('langkah awal = menunggu, sesudah kampanye = CIP', () => {
    expect(liveState(schedule, [], ids, h(1.5)).machines['FL-01'].status).toBe('menunggu')
    expect(liveState(schedule, [], ids, h(6)).machines['AT-01'].status).toBe('cip')
  })

  it('bay dari truk; mesin hulu tanpa catatan ditandai belum dipantau', () => {
    const live = liveState(null, trips, ids, h(3))
    expect(live.machines['UB-02'].status).toBe('jalan')
    expect(live.machines['UB-01']).toMatchObject({ status: 'diam', reading: 'Kosong' })
    expect(live.machines['RMT-01'].reading).toBe(UNTRACKED)
    expect(live.stockL).toBeNull()
  })
})
