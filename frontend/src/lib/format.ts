const nf = new Intl.NumberFormat('id-ID')

export const num = (n: number) => nf.format(Math.round(n))

export const liter = (n: number) => `${num(n)} L`

export const pack = (n: number) => `${num(n)} pack`

export const pct = (p: number) => `${Math.round(p * 100)}%`

/** Satu desimal untuk angka yang dekat 100% (98,5% jangan jadi 99%). */
export const pct1 = (p: number) => `${(Math.floor(p * 1000) / 10).toFixed(1).replace('.', ',')}%`

/** 10.5 → "10.30" (jam desimal ke format jam pabrik) */
export function jam(h: number) {
  const hh = Math.floor(h) % 24
  const mm = Math.round((h - Math.floor(h)) * 60)
  return `${String(hh).padStart(2, '0')}.${String(mm).padStart(2, '0')}`
}

const wibTime = new Intl.DateTimeFormat('id-ID', { timeZone: 'Asia/Jakarta', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' })
const wibDay = new Intl.DateTimeFormat('id-ID', { timeZone: 'Asia/Jakarta', weekday: 'short', day: 'numeric' })

/** Jam dari API (UTC, ISO) → jam WIB "10.30". */
export const jamWib = (iso: string) => wibTime.format(new Date(iso))

/** Tanggal "2026-11-11" → "Rab 11". */
export const hariLabel = (day: string) => wibDay.format(new Date(`${day}T12:00:00+07:00`)).replace(',', '')

const wibStamp = new Intl.DateTimeFormat('sv-SE', {
  timeZone: 'Asia/Jakarta',
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
  hour: '2-digit',
  minute: '2-digit',
  hourCycle: 'h23',
})

/** Jam API (UTC) → isian `<input type="datetime-local">` dalam WIB, mis. "2026-11-11T10:30". */
export const wibInput = (iso: string) => wibStamp.format(new Date(iso)).replace(' ', 'T')

/** Isian datetime-local WIB → jam API berzona. */
export const wibIso = (local: string) => `${local}:00+07:00`

/** Geser tanggal "YYYY-MM-DD" sebanyak `n` hari. */
export function addDays(day: string, n: number) {
  const d = new Date(`${day}T00:00:00Z`)
  d.setUTCDate(d.getUTCDate() + n)
  return d.toISOString().slice(0, 10)
}
