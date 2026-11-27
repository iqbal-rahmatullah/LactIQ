import { api, errorText, type Tanker } from '@/lib/api'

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
