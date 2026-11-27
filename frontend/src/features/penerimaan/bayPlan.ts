import type { BayShift, BayShiftIn, Trip } from '@/lib/api'
import { wibIso } from '@/lib/format'

const isoDay = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Jakarta' })
/** Hari produksi (mulai 06.00 WIB) dari ETA surat jalan, sama dengan backend. */
export const productionDay = (iso: string) => isoDay.format(new Date(new Date(iso).getTime() - 6 * 3_600_000))

export const minutesBetween = (from: string, to: string) => Math.round((new Date(to).getTime() - new Date(from).getTime()) / 60_000)

/** Menit antre bay (lolos lab → masuk bay); null kalau truk tidak ke bay. */
export function bayWait(t: Trip): number | null {
  return t.lab_lolos.jam && t.masuk_bay.jam ? minutesBetween(t.lab_lolos.jam, t.masuk_bay.jam) : null
}

/** Menit jam berangkat dimundurkan dari jadwal awal; null kalau tidak digeser. */
export const shiftedBy = (t: Trip) => (t.berangkat_awal ? minutesBetween(t.berangkat_awal, t.planned_departure_time) : null)

/** Truk yang antre bay ≥ 1 menit (jumlah + total menit) dan truk yang sudah digeser. */
export function bayClash(trips: Trip[]) {
  const waits = trips.map(bayWait).filter((w): w is number => w !== null && w >= 1)
  return { truk: waits.length, menit: waits.reduce((a, w) => a + w, 0), digeser: trips.filter((t) => t.berangkat_awal).length }
}

/** Isi "terapkan": jam usulan LactIQ, atau jam ubahan PPIC (isian WIB), untuk truk yang dicentang. */
export const changesToApply = (rows: BayShift[], picked: Set<string>, edited: Record<string, string>): BayShiftIn[] =>
  rows
    .filter((r) => picked.has(r.delivery_id))
    .map((r) => ({ delivery_id: r.delivery_id, planned_departure_time: edited[r.delivery_id] ? wibIso(edited[r.delivery_id]) : r.berangkat_baru }))

/** 135 → "2 jam 15 mnt". */
export function durasi(min: number) {
  const h = Math.floor(min / 60)
  const m = min % 60
  return [h && `${h} jam`, m && `${m} mnt`].filter(Boolean).join(' ') || '0 mnt'
}
