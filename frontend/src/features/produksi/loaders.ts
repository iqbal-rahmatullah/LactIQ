import { api, errorText, type AssetBody, type RawTanks, type Schedule, type Trip } from '@/lib/api'
import { jamWib } from '@/lib/format'
import { weekOf } from '@/lib/weeks'
import { penerimaanLoader } from '@/features/penerimaan/loaders'
import { useClock } from '@/stores/clock'
import { useProduction } from '@/stores/production'

/** Backend hanya tahu aset hilir yang diblokir pipa; id pipanya disimpan di catatan downtime. */
export const pipeNote = (id: string) => `Pipa ${id}`
const PIPE_NOTE = /^Pipa (\S+>\S+)$/

/** Downtime yang belum ditutup → status berhenti di peta, Mesin & pipa, dan tombol "Tandai jalan lagi".
 * Gagal dimuat = status yang ada dibiarkan. ponytail: hanya minggu jam demo; downtime minggu lalu yang
 * belum ditutup tidak terbaca. */
export async function loadDowntimes() {
  const week = weekOf(useClock.getState().iso)
  const res = await api.GET('/api/schedule/weeks/{week}/downtime', { params: { path: { week } } }).catch(() => null)
  if (!Array.isArray(res?.data)) return
  useProduction.getState().syncDowntimes(
    res.data
      .filter((x) => !x.selesai)
      .map((x) => {
        const pipe = PIPE_NOTE.exec(x.catatan)?.[1]
        return {
          id: pipe ?? x.aset,
          isPipe: Boolean(pipe),
          d: { start: jamWib(x.mulai), estimate: jamWib(x.perkiraan_selesai), reason: x.alasan, apiId: x.id },
        }
      }),
  )
}

export interface ProduksiData {
  /** Jadwal berlaku minggu jam demo; null kalau belum ada yang disetujui. */
  schedule: Schedule | null
  trips: Trip[]
  error?: string
}

export async function produksiLoader(): Promise<ProduksiData> {
  const minggu = weekOf(useClock.getState().iso)
  const [res, today] = await Promise.all([
    api.GET('/api/schedule/bundle', { params: { query: { minggu } } }).catch(() => null),
    penerimaanLoader(),
    loadDowntimes(),
  ])
  const error = !res ? errorText(null) : res.data ? today.error : errorText(res.error)
  return { schedule: res?.data?.berlaku ?? null, trips: today.trips, error }
}

export interface TangkiData extends ProduksiData {
  tanks: AssetBody[]
  /** Isi tangki susu mentah (masuk tercatat, keluar perkiraan); null kalau gagal dimuat. */
  raw: RawTanks | null
}

const TANK_TYPES = new Set(['Raw Milk Tank', 'SFP Storage Tank', 'Cream Tank', 'Premix Tank', 'Mixing Tank', 'Aseptic Tank'])

/** Jadwal berlaku (perkiraan stok) + master tangki (kapasitas, batas simpan, CIP) + isi tangki susu mentah. */
export async function tangkiLoader(): Promise<TangkiData> {
  const sekarang = useClock.getState().iso
  const [prod, cfg, raw] = await Promise.all([
    produksiLoader(),
    api.GET('/api/plant-config').catch(() => null),
    api.GET('/api/tanks/raw', { params: { query: { sekarang } } }).catch(() => null),
  ])
  const tanks = (cfg?.data?.assets ?? []).filter((a) => TANK_TYPES.has(a.asset_type))
  const error = prod.error ?? (cfg?.data ? undefined : errorText(cfg?.error ?? null)) ?? (raw?.data ? undefined : errorText(raw?.error ?? null))
  return { ...prod, tanks, raw: raw?.data ?? null, error }
}
