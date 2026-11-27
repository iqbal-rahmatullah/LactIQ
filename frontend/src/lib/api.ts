import createClient from 'openapi-fetch'
import type { components, paths } from '@/types/api'

/** Klien API di origin yang sama (proxy Vite saat dev, Caddy saat prod). Tipe: `npm run api:types`. */
export const api = createClient<paths>({ baseUrl: '' })

export type Trip = components['schemas']['TripOut']
export type TruckEventKind = components['schemas']['TruckEventIn']['jenis']
export type RowError = components['schemas']['RowError']
export type Target = components['schemas']['TargetOut']
export type MilkCheck = components['schemas']['MilkCheck']
export type Reduction = components['schemas']['Reduction']
export type ExtraTruck = components['schemas']['ExtraTruck']
export type Tanker = components['schemas']['TankerOut']

/** Pesan error dari backend ({detail}) atau pesan umum kalau server tidak terjangkau. */
export const errorText = (e: unknown) =>
  e && typeof e === 'object' && 'detail' in e && typeof e.detail === 'string' ? e.detail : 'Server LactIQ tidak bisa dihubungi'
export type Settings = components['schemas']['SettingsBody']
export type PlantConfig = components['schemas']['PlantConfig']
export type AssetBody = components['schemas']['AssetBody']
export type ConnectionBody = components['schemas']['ConnectionBody']
export type Schedule = components['schemas']['ScheduleVersionOut']
export type ScheduleBundle = components['schemas']['ScheduleBundle']
export type Campaign = components['schemas']['VersionCampaignOut']
export type CampaignDraft = components['schemas']['CampaignIn']
export type Violation = components['schemas']['ViolationOut']
export type ScheduleMetrics = components['schemas']['Metrics']
export type NeracaDay = components['schemas']['NeracaOut']
export type CampaignTrace = components['schemas']['CampaignTrace']
export type TruckTrace = components['schemas']['TruckTrace']
export type BayPlan = components['schemas']['BayPlanOut']
export type BayShift = components['schemas']['BayShiftOut']
export type BayShiftIn = components['schemas']['BayShiftIn']
