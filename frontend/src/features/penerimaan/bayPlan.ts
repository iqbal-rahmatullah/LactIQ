import type { BayShift, BayShiftIn, Trip } from '@/lib/api'
import { wibIso } from '@/lib/format'

const isoDay = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Jakarta' })
/** Hari produksi (mulai 06.00 WIB) dari ETA surat jalan, sama dengan backend. */
export const productionDay = (iso: string) => isoDay.format(new Date(new Date(iso).getTime() - 6 * 3_600_000))

const minuteOf = (iso: string) => Math.floor(new Date(iso).getTime() / 60_000)
/** Selisih menit jam yang tampil (detik diabaikan, sama seperti jamWib). */
export const minutesBetween = (from: string, to: string) => minuteOf(to) - minuteOf(from)

/** Menit antre bay (lolos lab → masuk bay), belum dibulatkan seperti di backend; null kalau truk tidak ke bay. */
export function bayWait(t: Trip): number | null {
  return t.lab_lolos.jam && t.masuk_bay.jam ? (new Date(t.masuk_bay.jam).getTime() - new Date(t.lab_lolos.jam).getTime()) / 60_000 : null
}

/** Menit jam berangkat digeser dari jadwal awal (negatif = maju); null kalau tidak digeser. */
export const shiftedBy = (t: Trip) => (t.berangkat_awal ? minutesBetween(t.berangkat_awal, t.planned_departure_time) : null)

/** "maju 20 mnt" / "mundur 33 mnt". */
export const shiftLabel = (min: number) => `${min < 0 ? 'maju' : 'mundur'} ${durasi(Math.abs(min))}`

/** Truk yang antre bay ≥ 1 menit (jumlah + total menit) dan truk yang sudah digeser (maju / mundur). */
export function bayClash(trips: Trip[]) {
  const waits = trips.map(bayWait).filter((w): w is number => w !== null && w >= 1)
  const moved = trips.map(shiftedBy).filter((m): m is number => m !== null)
  return {
    truk: waits.length,
    menit: Math.round(waits.reduce((a, w) => a + w, 0)),
    maju: moved.filter((m) => m < 0).length,
    mundur: moved.filter((m) => m > 0).length,
  }
}

/** "1 truk berangkat lebih awal dan 2 truk lebih lambat dari jadwal awal …"; null kalau tidak ada yang digeser. */
export function movedText(maju: number, mundur: number) {
  const parts = [
    maju && `${maju} truk berangkat lebih awal`,
    mundur && `${maju ? '' : `${mundur} truk berangkat `}${maju ? `${mundur} truk ` : ''}lebih lambat`,
  ].filter(Boolean)
  return parts.length ? `${parts.join(' dan ')} dari jadwal awal supaya bay tidak bentrok.` : null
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
