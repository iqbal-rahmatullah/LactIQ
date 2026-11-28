import { api, errorText, type AssetBody, type Schedule, type Trip } from '@/lib/api'
import { weekOf } from '@/lib/weeks'
import { penerimaanLoader } from '@/features/penerimaan/loaders'
import { useClock } from '@/stores/clock'

export interface ProduksiData {
  /** Jadwal berlaku minggu jam demo; null kalau belum ada yang disetujui. */
  schedule: Schedule | null
  trips: Trip[]
  error?: string
}

export async function produksiLoader(): Promise<ProduksiData> {
  const minggu = weekOf(useClock.getState().iso)
  const [res, today] = await Promise.all([api.GET('/api/schedule/bundle', { params: { query: { minggu } } }).catch(() => null), penerimaanLoader()])
  const error = !res ? errorText(null) : res.data ? today.error : errorText(res.error)
  return { schedule: res?.data?.berlaku ?? null, trips: today.trips, error }
}

export interface TangkiData extends ProduksiData {
  tanks: AssetBody[]
}

const TANK_TYPES = new Set(['Raw Milk Tank', 'SFP Storage Tank', 'Cream Tank', 'Premix Tank', 'Mixing Tank', 'Aseptic Tank'])

/** Jadwal berlaku (perkiraan stok) + master tangki (kapasitas, batas simpan, CIP). */
export async function tangkiLoader(): Promise<TangkiData> {
  const [prod, cfg] = await Promise.all([produksiLoader(), api.GET('/api/plant-config').catch(() => null)])
  const tanks = (cfg?.data?.assets ?? []).filter((a) => TANK_TYPES.has(a.asset_type))
  return { ...prod, tanks, error: prod.error ?? (cfg?.data ? undefined : errorText(cfg?.error ?? null)) }
}
