import { api, errorText, type PlantConfig, type Tanker } from '@/lib/api'
import { loadDowntimes } from '@/features/produksi/loaders'
import { usePlantConfig } from '@/stores/plantConfig'

export interface TankerData {
  tankers: Tanker[]
  error?: string
}

export async function trukLoader(): Promise<TankerData> {
  try {
    const { data, error } = await api.GET('/api/tankers')
    return data ? { tankers: data } : { tankers: [], error: errorText(error) }
  } catch {
    return { tankers: [], error: errorText(null) }
  }
}

export interface PlantData {
  config: PlantConfig | null
  error?: string
}

async function plantConfig(): Promise<PlantData> {
  try {
    const { data, error } = await api.GET('/api/plant-config')
    return data ? { config: data } : { config: null, error: errorText(error) }
  } catch {
    return { config: null, error: errorText(null) }
  }
}

/** Master per mesin (batas simpan, lama CIP) untuk ringkasan di Aturan & batas. */
export const aturanLoader = plantConfig

/** Isi editor dari server. Ubahan yang belum disimpan tidak ditimpa saat kembali ke halaman ini. */
export async function mesinPipaLoader(): Promise<PlantData> {
  const [res] = await Promise.all([plantConfig(), loadDowntimes()])
  if (res.config) usePlantConfig.getState().load(res.config)
  return res
}
