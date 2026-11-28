import { api, errorText, type MilkCheck, type Schedule, type Target, type Trip } from '@/lib/api'
import { weekOf } from '@/lib/weeks'
import { penerimaanLoader } from '@/features/penerimaan/loaders'
import { useClock } from '@/stores/clock'

export interface BerandaData {
  minggu: number
  schedule: Schedule | null
  targets: Target[]
  cek: MilkCheck | null
  nextReady: boolean
  trips: Trip[]
  error?: string
}

/** Kondisi hari ini & minggu ini dari API yang sudah ada: jadwal, plan, cek susu, truk hari ini. */
export async function berandaLoader(): Promise<BerandaData> {
  const sekarang = useClock.getState().iso
  const minggu = weekOf(sekarang)
  const week = { params: { path: { week: minggu } } }
  try {
    const [s, t, c, n, today] = await Promise.all([
      api.GET('/api/schedule/bundle', { params: { query: { minggu } } }),
      api.GET('/api/weekly-targets/{week}', week),
      api.GET('/api/weekly-targets/{week}/milk-check', { params: { path: { week: minggu }, query: { sekarang } } }),
      api.GET('/api/weekly-targets/{week}', { params: { path: { week: minggu + 1 } } }),
      penerimaanLoader(),
    ])
    return {
      minggu,
      schedule: s.data?.berlaku ?? null,
      targets: t.data ?? [],
      cek: c.data ?? null,
      nextReady: Boolean(n.data?.length),
      trips: today.trips,
      error: s.data ? today.error : errorText(s.error),
    }
  } catch {
    return { minggu, schedule: null, targets: [], cek: null, nextReady: false, trips: [], error: errorText(null) }
  }
}
