import { useRouteLoaderData } from 'react-router'
import { api, errorText, type Settings } from '@/lib/api'

export type { Settings }

/** Sama dengan nilai bawaan backend (`SettingsBody`). Dipakai tombol "Nilai bawaan" dan saat server tidak terjangkau. */
export const SETTINGS_DEFAULT: Settings = {
  tolerance_time_min: 120,
  threshold_tolerance_applied_pct: 75,
  late_tolerance_min: 30,
  truck_advance_max_min: 60,
  lab_duration_mode: 'riwayat',
  lab_duration_min: 30,
  eta_history_days: 30,
  holding_warn_pct: 80,
  min_level_pct: 10,
  changeover_variant_min: 45,
  changeover_size_min: 60,
  changeover_paper_min: 15,
  downtime_estimate_mode: 'riwayat',
  downtime_default_min: 60,
  block_horizon_days: 3,
  freeze_window_h: 2,
  utilisation_target_pct: 85,
  solver_max_seconds: 30,
  minimal_change: true,
}

export interface RootData {
  settings: Settings
  error?: string
}

/** Aturan & batas dimuat sekali oleh route induk; halaman membacanya lewat `useSettings`. */
export async function rootLoader(): Promise<RootData> {
  try {
    const { data, error } = await api.GET('/api/settings')
    return data ? { settings: data } : { settings: SETTINGS_DEFAULT, error: errorText(error) }
  } catch {
    return { settings: SETTINGS_DEFAULT, error: errorText(null) }
  }
}

export function useSettings<T>(select: (s: Settings) => T): T {
  const root = useRouteLoaderData('root') as RootData | undefined
  return select(root?.settings ?? SETTINGS_DEFAULT)
}
