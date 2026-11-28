import { render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { advanceBay, busyBaysAt, nextStage, stationOf, tabOf, truckSteps } from '@/features/penerimaan/truckSteps'
import type { Trip } from '@/lib/api'
import { Stepper } from './Stepper'

const at = (jam: string | null, asli = false) => ({ jam, asli })
const trip = (p: Partial<Trip> = {}): Trip => ({
  delivery_id: 'FUT-RDLV-00001',
  delivery_note_no: 'SJ-01-20261111-F00001',
  farm_id: 'FARM-01',
  origin: 'impor',
  planned_departure_time: '2026-11-10T21:33:00Z',
  berangkat_awal: null,
  planned_volume_l: 27405,
  eta_delivery_note: '2026-11-10T23:03:00Z',
  status: 'datang',
  berangkat: at('2026-10-31T22:03:00Z', true),
  tiba: at('2026-11-11T00:06:00Z', true),
  timbang_masuk: at('2026-11-11T00:10:00Z'),
  sampel_mulai: at('2026-11-11T00:13:00Z'),
  sampel_selesai: at('2026-11-11T00:24:00Z'),
  lab_lolos: at('2026-11-11T01:01:00Z'),
  masuk_bay: at('2026-11-11T01:01:00Z'),
  degassing_mulai: at('2026-11-11T01:09:00Z'),
  susu_siap: at('2026-11-11T01:43:00Z'),
  timbang_keluar: at('2026-11-11T01:55:00Z'),
  bay_id: 'UB-01',
  bay_pesanan: 'UB-01',
  degassing_id: 'DG-01',
  tank_id: null,
  tiba_rentang: null,
  susu_siap_rentang: null,
  lab_result: null,
  gross_weight_kg: null,
  tare_weight_kg: null,
  received_volume_l: null,
  lebih_awal_mnt: null,
  dimajukan: false,
  ...p,
})

describe('Stepper truk', () => {
  it('menampilkan 10 tombol setelah Terjadwal, sampai Timbang keluar', () => {
    render(<Stepper steps={truckSteps(trip())} />)
    const labels = [
      'Berangkat',
      'Tiba',
      'Timbang masuk',
      'Sampel mulai',
      'Sampel selesai',
      'Lab lolos',
      'Masuk bay',
      'Mulai degassing',
      'Selesai degassing',
      'Timbang keluar',
    ]
    expect(truckSteps(trip())).toHaveLength(11)
    for (const label of ['Terjadwal', ...labels]) {
      expect(screen.getByText(label)).toBeInTheDocument()
    }
  })

  it('membedakan jam asli dari jam perkiraan', () => {
    render(<Stepper steps={truckSteps(trip())} />)
    expect(screen.getByText('07.06')).toBeInTheDocument()
    expect(screen.getByText('≈ 08.43')).toBeInTheDocument()
  })

  it('menandai lab tidak lolos dan tidak ada langkah berikutnya', () => {
    const t = trip({ status: 'ditolak', lab_lolos: at('2026-11-11T01:01:00Z', true), lab_result: 'gagal' })
    render(<Stepper steps={truckSteps(t)} />)
    expect(screen.getByText('Tidak lolos')).toBeInTheDocument()
    expect(nextStage(t)).toBeNull()
  })

  it('langkah berikutnya = yang pertama belum tercatat', () => {
    expect(nextStage(trip())).toBe('timbang_masuk')
    expect(nextStage(trip({ status: 'terjadwal', berangkat: at('2026-11-10T21:33:00Z'), tiba: at('2026-11-11T00:06:00Z') }))).toBe('berangkat')
  })
})

describe('bay yang belum boleh dipakai', () => {
  const inBay = (p: Partial<Trip>) => trip({ masuk_bay: at('2026-11-11T01:01:00Z', true), ...p })
  it('masih ada truk di bay', () => {
    expect(busyBaysAt([inBay({})], '2026-11-11T09:00:00+07:00')).toEqual({ 'UB-01': 'dipakai FUT-RDLV-00001' })
  })
  it('kurang dari 10 menit setelah degassing selesai = bersih-bersih', () => {
    const t = inBay({ susu_siap: at('2026-11-11T01:43:00Z', true) }) // 08.43 WIB
    expect(busyBaysAt([t], '2026-11-11T08:50:00+07:00')).toEqual({ 'UB-01': 'bersih-bersih s.d. 08.53' })
    expect(busyBaysAt([t], '2026-11-11T08:53:00+07:00')).toEqual({})
  })
})

describe('rekomendasi majukan susu', () => {
  const early = trip({ lebih_awal_mnt: 18, bay_pesanan: 'UB-02' })
  it('muncul untuk truk lebih awal kalau bay pesanan kosong', () => {
    expect(advanceBay(early, {})).toBe('UB-02')
  })
  it('memakai bay kosong lain kalau bay pesanan masih terisi', () => {
    expect(advanceBay(early, { 'UB-02': 'dipakai X' })).toBe('UB-01')
  })
  it('tidak muncul kalau semua bay terisi, sudah dimajukan, atau tidak lebih awal', () => {
    const full = { 'UB-01': 'a', 'UB-02': 'b', 'UB-03': 'c', 'UB-04': 'd' }
    expect(advanceBay(early, full)).toBeNull()
    expect(advanceBay(trip({ lebih_awal_mnt: 18, dimajukan: true }), {})).toBeNull()
    expect(advanceBay(trip(), {})).toBeNull()
  })
})

describe('posisi truk di alur proses', () => {
  const none = at(null)
  it('mengikuti tombol terakhir yang ditekan', () => {
    expect(stationOf(trip())).toBe('timbang')
    expect(stationOf(trip({ timbang_masuk: at('x', true), sampel_mulai: at('x', true) }))).toBe('sampel')
    const lolos = { timbang_masuk: at('x', true), sampel_mulai: at('x', true), sampel_selesai: at('x', true), lab_lolos: at('x', true) }
    expect(stationOf(trip(lolos))).toBe('antre_bay')
    expect(stationOf(trip({ ...lolos, masuk_bay: at('x', true), degassing_mulai: at('x', true) }))).toBe('degassing')
    expect(stationOf(trip({ ...lolos, masuk_bay: at('x', true), degassing_mulai: at('x', true), susu_siap: at('x', true) }))).toBe('keluar')
  })
  it('truk lama tanpa catatan tombol mengikuti status rencana', () => {
    const old = trip({ status: 'selesai', berangkat: at('x'), tiba: at('x') })
    expect(stationOf(old)).toBe('selesai')
    expect(stationOf(trip({ status: 'terjadwal', berangkat: at('x'), tiba: at('x') }))).toBe('belum')
  })
  it('tab: terlambat, ditolak, dan tidak datang masuk Bermasalah', () => {
    expect(tabOf(trip({ status: 'telat', tiba: none }))).toBe('masalah')
    expect(tabOf(trip({ status: 'ditolak' }))).toBe('masalah')
    expect(tabOf(trip({ status: 'tidak_datang' }))).toBe('masalah')
    expect(tabOf(trip({ status: 'perjalanan', tiba: none }))).toBe('jalan')
    expect(tabOf(trip({ status: 'terjadwal', berangkat: none, tiba: none }))).toBe('jalan')
    expect(tabOf(trip())).toBe('pabrik')
  })
  it('tab Selesai setelah timbang keluar', () => {
    const all = Object.fromEntries(
      ['berangkat', 'tiba', 'timbang_masuk', 'sampel_mulai', 'sampel_selesai', 'lab_lolos', 'masuk_bay', 'degassing_mulai', 'susu_siap', 'timbang_keluar'].map(
        (k) => [k, at('x', true)],
      ),
    )
    expect(tabOf(trip({ ...all, status: 'selesai' }))).toBe('selesai')
    expect(tabOf(trip({ ...all, status: 'selesai', timbang_keluar: at('x') }))).toBe('pabrik')
  })
})
