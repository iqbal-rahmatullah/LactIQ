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
export type RawTanks = components['schemas']['RawTanksOut']
export type RawTank = components['schemas']['RawTankOut']

/** Pesan error dari backend ({detail}) atau pesan umum kalau server tidak terjangkau. */
export const errorText = (e: unknown) =>
  e && typeof e === 'object' && 'detail' in e && typeof e.detail === 'string' ? e.detail : 'Server LactIQ tidak bisa dihubungi'
export type Settings = components['schemas']['SettingsBody']
export type PlantConfig = components['schemas']['PlantConfig']
export type AssetBody = components['schemas']['AssetBody']
export type ConnectionBody = components['schemas']['ConnectionBody']
// Jadwal produksi = engine CP-SAT LactIQ (`/api/schedule`, backend/app/solver).
export type Schedule = components['schemas']['JadwalVersiOut']
export type ScheduleBundle = components['schemas']['JadwalBundle']
export type Campaign = components['schemas']['KampanyeVersiOut']
export type Violation = components['schemas']['PelanggaranOut']
export type ScheduleMetrics = components['schemas']['MetrikOut']
export type ScheduleProposal = components['schemas']['ProposalOut']
export type ScheduleChange = components['schemas']['ChangeOut']
export type DowntimeReasons = components['schemas']['DowntimeReasonsOut']
export type MilkImpact = components['schemas']['MilkImpactOut']
export type NeracaDay = components['schemas']['NeracaOut']
export type NeracaPlan = components['schemas']['NeracaPlanOut']
export type NeracaPlanDay = components['schemas']['NeracaPlanDay']
export type CampaignTrace = components['schemas']['JejakKampanyeOut']
export type TruckTrace = components['schemas']['JejakTrukOut']
export type BayPlan = components['schemas']['BayPlanOut']
export type BayShift = components['schemas']['BayShiftOut']
export type BayShiftIn = components['schemas']['BayShiftIn']
