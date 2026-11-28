import { api, errorText, type CampaignTrace, type NeracaDay, type Schedule, type TruckTrace } from '@/lib/api'
import { weekOf } from '@/lib/weeks'
import { useClock } from '@/stores/clock'

export interface NeracaData {
  days: NeracaDay[]
  error?: string
}

export async function neracaLoader(): Promise<NeracaData> {
  try {
    const { data, error } = await api.GET('/api/neraca')
    return data ? { days: data } : { days: [], error: errorText(error) }
  } catch {
    return { days: [], error: errorText(null) }
  }
}

export interface TelusurData {
  minggu: number
  schedule: Schedule | null
  campaign: CampaignTrace | null
  truck: TruckTrace | null
  error?: string
}

/** Jadwal berlaku minggu jam demo + telusur mundur (`?kampanye=`) atau maju (`?truk=`). */
export async function telusurLoader({ request }: { request: Request }): Promise<TelusurData> {
  const sekarang = useClock.getState().iso
  const minggu = weekOf(sekarang)
  const url = new URL(request.url)
  const empty = { minggu, schedule: null, campaign: null, truck: null }
  try {
    const res = await api.GET('/api/schedule/bundle', { params: { query: { minggu } } })
    const schedule = res.data?.berlaku ?? null
    if (!schedule) return { ...empty, error: res.data ? undefined : errorText(res.error) }
    const t = Date.parse(sekarang)
    const started = schedule.kampanye.filter((c) => Date.parse(c.mulai) <= t)
    const truk = url.searchParams.get('truk')
    if (truk) {
      const r = await api.GET('/api/schedule/trace/truck', { params: { query: { minggu, delivery_id: truk, sekarang } } })
      return { ...empty, schedule, truck: r.data ?? null, error: r.data ? undefined : errorText(r.error) }
    }
    const kode = url.searchParams.get('kampanye') ?? started.at(-1)?.kode
    if (!kode) return { ...empty, schedule }
    const r = await api.GET('/api/schedule/trace/campaign', { params: { query: { minggu, kode } } })
    return { ...empty, schedule, campaign: r.data ?? null, error: r.data ? undefined : errorText(r.error) }
  } catch {
    return { ...empty, error: errorText(null) }
  }
}
