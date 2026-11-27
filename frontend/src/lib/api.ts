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
