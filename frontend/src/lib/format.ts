const nf = new Intl.NumberFormat('id-ID')

export const num = (n: number) => nf.format(Math.round(n))

export const liter = (n: number) => `${num(n)} L`

export const pack = (n: number) => `${num(n)} pack`

export const pct = (p: number) => `${Math.round(p * 100)}%`

/** 10.5 → "10.30" (jam desimal ke format jam pabrik) */
export function jam(h: number) {
  const hh = Math.floor(h) % 24
  const mm = Math.round((h - Math.floor(h)) * 60)
  return `${String(hh).padStart(2, '0')}.${String(mm).padStart(2, '0')}`
}
