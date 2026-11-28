import { api, errorText, type CampaignTrace, type NeracaDay, type NeracaPlan, type Schedule, type TruckTrace } from '@/lib/api'
import { weekOf } from '@/lib/weeks'
import { useClock } from '@/stores/clock'

export type NeracaData =
  | { tampilan: 'realisasi'; days: NeracaDay[]; error?: string }
  | { tampilan: 'rencana'; minggu: number; plan: NeracaPlan | null; usulan: number | null; error?: string }
export type RencanaData = Extract<NeracaData, { tampilan: 'rencana' }>

export async function neracaLoader({ request }: { request: Request }): Promise<NeracaData> {
  if (new URL(request.url).searchParams.get('tampilan') === 'rencana') {
    const minggu = weekOf(useClock.getState().iso)
    try {
      const { data, error, response } = await api.GET('/api/neraca/rencana', { params: { query: { minggu } } })
      if (data) return { tampilan: 'rencana', minggu, plan: data, usulan: null }
      if (response.status !== 404) return { tampilan: 'rencana', minggu, plan: null, usulan: null, error: errorText(error) }
      // 404 = belum ada jadwal berlaku (bukan error): cek usulan yang menunggu persetujuan di Jadwal blok
      const bundle = await api.GET('/api/schedule/bundle', { params: { query: { minggu } } })
      return { tampilan: 'rencana', minggu, plan: null, usulan: bundle.data?.usulan?.id ?? null }
    } catch {
      return { tampilan: 'rencana', minggu, plan: null, usulan: null, error: errorText(null) }
    }
  }
  try {
    const { data, error } = await api.GET('/api/neraca')
    return data ? { tampilan: 'realisasi', days: data } : { tampilan: 'realisasi', days: [], error: errorText(error) }
  } catch {
    return { tampilan: 'realisasi', days: [], error: errorText(null) }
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
