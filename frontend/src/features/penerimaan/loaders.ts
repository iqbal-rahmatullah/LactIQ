import type { LoaderFunctionArgs } from 'react-router'
import { api, errorText, type Trip } from '@/lib/api'
import { addDays } from '@/lib/format'
import { DEMO_DAY } from '@/mocks/plant'
import { addMinutesWib, useClock } from '@/stores/clock'

export interface TripsData {
  trips: Trip[]
  error?: string
}
export interface WeekData extends TripsData {
  mulai: string
}

/** Minggu produksi mulai hari Minggu (sama dengan plan mingguan). */
const sunday = (day: string) => addDays(day, -new Date(`${day}T00:00:00Z`).getUTCDay())

async function load(query: { mulai: string; sampai: string; sekarang?: string }): Promise<TripsData> {
  try {
    const { data, error } = await api.GET('/api/truck-trips', { params: { query } })
    // openapi-fetch membaca tuple rentang [awal, akhir] sebagai string[]; isinya tetap 2 jam.
    return data ? { trips: data as Trip[] } : { trips: [], error: errorText(error) }
  } catch {
    return { trips: [], error: errorText(null) }
  }
}

/** Hari produksi 06.00–06.00 dari jam demo. */
export const demoDay = (iso: string) => addMinutesWib(iso, -360).slice(0, 10)

/** Truk hari demo, dengan jam demo sebagai "sekarang" (tahap yang belum terjadi tidak boleh sebelum jam ini). */
export function penerimaanLoader() {
  const sekarang = useClock.getState().iso
  const day = demoDay(sekarang)
  return load({ mulai: day, sampai: day, sekarang })
}

/** Satu minggu jadwal (mode rencana: tanpa "sekarang"). `?mulai=` memilih minggu. */
export async function jadwalTrukLoader({ request }: LoaderFunctionArgs): Promise<WeekData> {
  const mulai = sunday(new URL(request.url).searchParams.get('mulai') ?? DEMO_DAY)
  return { mulai, ...(await load({ mulai, sampai: addDays(mulai, 6) })) }
}
