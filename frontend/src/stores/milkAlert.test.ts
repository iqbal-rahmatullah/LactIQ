import { beforeEach, describe, expect, it } from 'vitest'
import type { MilkCheck } from '@/lib/api'
import { weekOf } from '@/lib/weeks'
import { alertVisible, useMilkAlert } from './milkAlert'
import { useToast } from './toast'

const cek = (selisih: number, minggu = 1): MilkCheck => ({
  minggu,
  week_start_sunday: '2026-11-01',
  sisa_minggu_lalu_l: 204_900,
  sisa_perkiraan: false,
  diterima_l: 0,
  diterima_truk: 0,
  akan_datang_l: 0,
  akan_datang_truk: 0,
  kebutuhan_plan_l: 0,
  kebutuhan_mundur_l: 0,
  mundur_dari: null,
  kebutuhan_susu_l: 0,
  tersedia_l: 0,
  selisih_l: selisih,
  cukup: selisih >= 0,
  status: selisih >= 0 ? 'cukup' : 'tidak_cukup',
  rencana_awal_selisih_l: 0,
  penyebab: [],
  saran_truk: 0,
  kurang_pack: 0,
})
const visible = () => alertVisible(useMilkAlert.getState())

describe('alert susu kurang', () => {
  beforeEach(() => {
    useMilkAlert.setState({ cek: null, hiddenAt: null })
    useToast.setState({ toasts: [] })
  })

  it('tidak cukup → banner muncul; cukup → tidak ada banner', () => {
    useMilkAlert.getState().apply(cek(-16_411))
    expect(visible()).toBe(true)
    useMilkAlert.getState().apply(cek(5_000, 2))
    expect(visible()).toBe(false)
  })

  it('ditutup tetap tersembunyi sampai kekurangan bertambah', () => {
    useMilkAlert.getState().apply(cek(-16_411))
    useMilkAlert.getState().dismiss()
    useMilkAlert.getState().apply(cek(-16_411))
    expect(visible()).toBe(false)
    useMilkAlert.getState().apply(cek(-43_900))
    expect(visible()).toBe(true)
  })

  it('kembali cukup → banner hilang + notifikasi hijau sekali, tidak ganda', () => {
    useMilkAlert.getState().apply(cek(-16_411))
    useMilkAlert.getState().apply(cek(-16_411))
    expect(useToast.getState().toasts).toHaveLength(0)
    useMilkAlert.getState().apply(cek(120))
    useMilkAlert.getState().apply(cek(120))
    expect(visible()).toBe(false)
    expect(useToast.getState().toasts).toHaveLength(1)
    expect(useToast.getState().toasts[0].tone).toBe('ok')
  })

  it('minggu produksi berganti tiap Minggu 06.00 WIB', () => {
    expect(weekOf('2026-11-08T05:59:00+07:00')).toBe(1)
    expect(weekOf('2026-11-08T06:00:00+07:00')).toBe(2)
    expect(weekOf('2026-11-11T10:30:00+07:00')).toBe(2)
  })
})
