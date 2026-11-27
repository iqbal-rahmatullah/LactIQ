import type { Step } from '@/components/ui/Stepper'
import type { Trip, TruckEventKind } from '@/lib/api'
import { jamWib } from '@/lib/format'
import { addMinutesWib } from '@/stores/clock'
import { NOW_TIME } from '@/mocks/plant'
import type { Truck } from '@/types/domain'

export type StageKey =
  | 'berangkat'
  | 'tiba'
  | 'timbang_masuk'
  | 'sampel_mulai'
  | 'sampel_selesai'
  | 'lab_lolos'
  | 'masuk_bay'
  | 'degassing_mulai'
  | 'susu_siap'
  | 'timbang_keluar'

/** Urutan 10 tombol hari H (backend menolak tombol di luar urutan). */
export const STAGES: [StageKey, string][] = [
  ['berangkat', 'Berangkat'],
  ['tiba', 'Tiba'],
  ['timbang_masuk', 'Timbang masuk'],
  ['sampel_mulai', 'Sampel mulai'],
  ['sampel_selesai', 'Sampel selesai'],
  ['lab_lolos', 'Lab lolos'],
  ['masuk_bay', 'Masuk bay'],
  ['degassing_mulai', 'Mulai degassing'],
  ['susu_siap', 'Selesai degassing'],
  ['timbang_keluar', 'Timbang keluar'],
]

export const BAYS = ['UB-01', 'UB-02', 'UB-03', 'UB-04']

/** Bay yang belum boleh dipakai: masih ada truk, atau < 10 mnt sejak degassing selesai. */
export function busyBaysAt(trips: Trip[], now: string): Record<string, string> {
  const busy: Record<string, string> = {}
  for (const t of trips) {
    if (!t.bay_id || !t.masuk_bay.asli) continue
    if (!t.susu_siap.asli) busy[t.bay_id] = `dipakai ${t.delivery_id}`
    else if (t.susu_siap.jam && addMinutesWib(t.susu_siap.jam, 10) > now) busy[t.bay_id] = `bersih-bersih s.d. ${jamWib(addMinutesWib(t.susu_siap.jam, 10))}`
  }
  return busy
}

/** Nama event backend untuk tombol (Selesai degassing = susu siap). */
export const EVENT_OF: Record<StageKey, Exclude<TruckEventKind, 'lab_gagal' | 'tidak_datang'>> = {
  berangkat: 'berangkat',
  tiba: 'tiba',
  timbang_masuk: 'timbang_masuk',
  sampel_mulai: 'sampel_mulai',
  sampel_selesai: 'sampel_selesai',
  lab_lolos: 'lab_lolos',
  masuk_bay: 'masuk_bay',
  degassing_mulai: 'degassing_mulai',
  susu_siap: 'degassing_selesai',
  timbang_keluar: 'timbang_keluar',
}

/** Jalur tetap di master: UB-01/02 → DG-01 → tangki susu mentah; UB-03/04 → DG-02 → langsung thermizer. */
export const routeOf = (bay: string | null) =>
  !bay ? null : bay === 'UB-01' || bay === 'UB-02' ? { dg: 'DG-01', tujuan: 'tangki susu mentah' } : { dg: 'DG-02', tujuan: 'langsung thermizer' }

/** Langkah berikutnya yang belum tercatat; null kalau selesai, ditolak lab, atau tidak datang. */
export function nextStage(t: Trip): StageKey | null {
  if (t.status === 'ditolak' || t.status === 'tidak_datang') return null
  return STAGES.find(([k]) => !t[k].asli)?.[0] ?? null
}

export function truckSteps(t: Trip): Step[] {
  const next = nextStage(t)
  const steps: Step[] = [{ label: 'Terjadwal', time: jamWib(t.planned_departure_time), state: 'done' }]
  for (const [k, label] of STAGES) {
    const s = t[k]
    const fail = (k === 'lab_lolos' && t.status === 'ditolak') || (k === 'tiba' && t.status === 'tidak_datang')
    const state: Step['state'] = fail ? 'fail' : s.asli ? 'done' : k === next ? (t.status === 'telat' ? 'warn' : 'active') : 'todo'
    const time = fail ? (k === 'tiba' ? 'Tidak datang' : 'Tidak lolos') : s.jam ? jamWib(s.jam) : undefined
    steps.push({ label, time, state, estimate: !s.asli && !fail })
  }
  return steps
}

const toMin = (hhmm: string) => {
  const [h, m] = hhmm.split('.').map(Number)
  return h * 60 + m
}

/** Menit lewat ETA untuk truk dummy (Beranda) yang belum datang (0 kalau masih dalam rentang). */
export function overdueMin(t: Truck, now = NOW_TIME) {
  if (!['perjalanan', 'terjadwal', 'telat'].includes(t.status)) return 0
  const past = toMin(now) - toMin(t.eta)
  return past > t.etaSpreadMin ? past : 0
}

/** Bay untuk rekomendasi "Majukan susu": truk tiba lebih awal, belum masuk bay, dan ada bay kosong sekarang. */
export function advanceBay(t: Trip, busy: Record<string, string>): string | null {
  if (!t.lebih_awal_mnt || t.dimajukan || t.masuk_bay.asli || t.status === 'ditolak') return null
  if (t.bay_pesanan && !busy[t.bay_pesanan]) return t.bay_pesanan
  return BAYS.find((b) => !busy[b]) ?? null
}

export type Station = 'belum' | 'jalan' | 'timbang' | 'sampel' | 'lab' | 'antre_bay' | 'bay' | 'degassing' | 'keluar' | 'selesai' | 'ditolak' | 'tidak_datang'

/** Posisi truk saat menunggu tombol berikutnya. */
const WAITING_AT: Record<StageKey, Station> = {
  berangkat: 'belum',
  tiba: 'jalan',
  timbang_masuk: 'timbang',
  sampel_mulai: 'sampel',
  sampel_selesai: 'sampel',
  lab_lolos: 'lab',
  masuk_bay: 'antre_bay',
  degassing_mulai: 'bay',
  susu_siap: 'degassing',
  timbang_keluar: 'keluar',
}
const PLANNED_AT: Partial<Record<Trip['status'], Station>> = { perjalanan: 'jalan', datang: 'timbang', lab: 'lab', bongkar: 'degassing', selesai: 'selesai' }

/** Truk lama tanpa catatan tombol: backend menganggapnya berjalan sesuai rencana (tanpa tombol lagi). */
export const byPlan = (t: Trip) => !t.berangkat.asli && PLANNED_AT[t.status] !== undefined

export function stationOf(t: Trip): Station {
  if (t.status === 'ditolak' || t.status === 'tidak_datang') return t.status
  if (byPlan(t)) return PLANNED_AT[t.status] as Station
  const next = nextStage(t)
  return next ? WAITING_AT[next] : 'selesai'
}

export type TripTab = 'jalan' | 'pabrik' | 'selesai' | 'masalah'

export function tabOf(t: Trip): TripTab {
  if (t.status === 'telat' || t.status === 'ditolak' || t.status === 'tidak_datang') return 'masalah'
  const s = stationOf(t)
  return s === 'belum' || s === 'jalan' ? 'jalan' : s === 'selesai' ? 'selesai' : 'pabrik'
}
