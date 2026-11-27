import { addDays } from './format'

/** Minggu produksi November: minggu 1 mulai Minggu 1 Nov 06.00 WIB. */
export const WEEKS = ['1', '2', '3', '4']
const WEEK1 = '2026-11-01'
const DAY_MS = 86_400_000

export const weekStart = (minggu: number) => addDays(WEEK1, 7 * (minggu - 1))

export function weekRange(minggu: number) {
  const a = weekStart(minggu)
  return `${Number(a.slice(8))}–${Number(addDays(a, 6).slice(8))} Nov`
}

/** Minggu produksi untuk jam `iso`: hari produksi mulai 06.00 WIB (= UTC + 1 jam). */
export function weekOf(iso: string) {
  const day = new Date(new Date(iso).getTime() + 3_600_000).toISOString().slice(0, 10)
  return Math.floor((Date.parse(day) - Date.parse(WEEK1)) / (7 * DAY_MS)) + 1
}
