import { create } from 'zustand'
import { persist } from 'zustand/middleware'

/** Kunci snake_case = nama field config di backend. Durasi CIP/ganti produk masih contoh (dataset: "X"). */
export const SETTINGS_DEFAULT = {
  tolerance_time_min: 120,
  threshold_tolerance_applied_pct: 75,
  late_tolerance_min: 30,
  lab_duration_mode: 'riwayat' as 'riwayat' | 'tetap',
  lab_duration_min: 30,
  eta_history_days: 30,
  holding_limit_h: 24,
  holding_warn_pct: 80,
  min_level_pct: 10,
  cip_flavour_min: 60,
  cip_ch_st_min: 60,
  cip_end_production_min: 90,
  cip_empty_min: 45,
  cip_dedup: true,
  changeover_variant_min: 30,
  changeover_size_min: 20,
  changeover_paper_min: 10,
  downtime_estimate_mode: 'riwayat' as 'riwayat' | 'tetap',
  downtime_default_min: 60,
  sensor_setpoint_c: 138,
  sensor_lower_limit_c: 137,
  sensor_below_min: 15,
  sensor_field_confirm: true,
  block_horizon_days: 3,
  freeze_window_h: 2,
  utilisation_target_pct: 85,
  solver_max_seconds: 10,
  minimal_change: true,
}

export type Settings = typeof SETTINGS_DEFAULT

interface SettingsState extends Settings {
  save: (s: Settings) => void
}

export const useSettings = create<SettingsState>()(persist((set) => ({ ...SETTINGS_DEFAULT, save: (s) => set(s) }), { name: 'lactiq-settings', version: 1 }))
