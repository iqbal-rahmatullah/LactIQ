import type { LoaderFunctionArgs } from 'react-router'
import { api, errorText, type ExtraTruck, type MilkCheck, type Reduction, type ScheduleBundle, type Target } from '@/lib/api'
import { WEEKS, weekOf } from '@/lib/weeks'
import { useClock } from '@/stores/clock'

export interface PlanData {
  minggu: number
  targets: Target[]
  cek: MilkCheck | null
  error?: string
}

/** `?minggu=` (1–4 = minggu 1/8/15/22 Nov); tanpa itu = minggu jam demo. */
const pickWeek = (request: Request) => {
  const q = Number(new URL(request.url).searchParams.get('minggu'))
  return q || Math.min(WEEKS.length, Math.max(1, weekOf(useClock.getState().iso)))
}

/** Target SKU + cek susu untuk minggu itu. Belum diunggah → kosong. */
export async function planLoader({ request }: LoaderFunctionArgs): Promise<PlanData> {
  const minggu = Number(new URL(request.url).searchParams.get('minggu')) || 1
  const sekarang = useClock.getState().iso
  try {
    const t = await api.GET('/api/weekly-targets/{week}', { params: { path: { week: minggu } } })
    if (t.response.status === 404) return { minggu, targets: [], cek: null }
    if (!t.data) return { minggu, targets: [], cek: null, error: errorText(t.error) }
    const c = await api.GET('/api/weekly-targets/{week}/milk-check', { params: { path: { week: minggu }, query: { sekarang } } })
    return { minggu, targets: t.data, cek: c.data ?? null, error: c.data ? undefined : errorText(c.error) }
  } catch {
    return { minggu, targets: [], cek: null, error: errorText(null) }
  }
}

export interface KecukupanData {
  minggu: number
  cek: MilkCheck | null
  reduction: Reduction[]
  usulan: ExtraTruck[]
  /** Target minggu depan sudah diunggah (syarat Mundurkan). */
  nextReady: boolean
  error?: string
}

/** Neraca susu minggu itu; kalau kurang, sekaligus pratinjau potong rata + usulan truk. */
export async function kecukupanLoader({ request }: LoaderFunctionArgs): Promise<KecukupanData> {
  const minggu = pickWeek(request)
  const sekarang = useClock.getState().iso
  const empty = { minggu, cek: null, reduction: [], usulan: [], nextReady: false }
  const params = { params: { path: { week: minggu }, query: { sekarang } } }
  try {
    const c = await api.GET('/api/weekly-targets/{week}/milk-check', params)
    if (c.response.status === 404) return empty
    if (!c.data) return { ...empty, error: errorText(c.error) }
    if (c.data.cukup) return { ...empty, cek: c.data }
    const [r, u, n] = await Promise.all([
      api.GET('/api/weekly-targets/{week}/reduction', params),
      api.GET('/api/weekly-targets/{week}/truck-proposal', params),
      api.GET('/api/weekly-targets/{week}', { params: { path: { week: minggu + 1 } } }),
    ])
    return { minggu, cek: c.data, reduction: r.data ?? [], usulan: u.data ?? [], nextReady: Boolean(n.data?.length) }
  } catch {
    return { ...empty, error: errorText(null) }
  }
}

export interface JadwalData {
  minggu: number
  bundle: ScheduleBundle | null
  /** Target minggu itu sudah diunggah (syarat menyusun jadwal). */
  targetsReady: boolean
  error?: string
}

/** Jadwal berlaku + usulan terbaru minggu itu (`?minggu=`, bawaan = minggu jam demo). */
export async function jadwalLoader({ request }: LoaderFunctionArgs): Promise<JadwalData> {
  const minggu = pickWeek(request)
  try {
    const [b, t] = await Promise.all([
      api.GET('/api/schedule/bundle', { params: { query: { minggu } } }),
      api.GET('/api/weekly-targets/{week}', { params: { path: { week: minggu } } }),
    ])
    return { minggu, bundle: b.data ?? null, targetsReady: Boolean(t.data?.length), error: b.data ? undefined : errorText(b.error) }
  } catch {
    return { minggu, bundle: null, targetsReady: false, error: errorText(null) }
  }
}
