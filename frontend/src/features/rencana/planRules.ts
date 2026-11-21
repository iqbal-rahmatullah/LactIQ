import { LINE_DEDICATION, PACK_SIZES, SKUS } from '@/mocks/assets'
import type { PlanRow } from '@/mocks/plan'

export const WEEK_DAYS = ['Sen 9 Nov', 'Sel 10 Nov', 'Rab 11 Nov', 'Kam 12 Nov', 'Jum 13 Nov', 'Sab 14 Nov', 'Min 15 Nov']

const skuId = (name: string) => SKUS.find((s) => s.name === name)?.id
const packCode = (label: string) => PACK_SIZES.find((p) => p.label === label)?.code

/** Filler yang boleh mengisi SKU + kemasan ini (dari line_dedication). */
export function fillersFor(sku: string, pack: string): string[] {
  const id = skuId(sku)
  const code = packCode(pack)
  return Object.entries(LINE_DEDICATION)
    .filter(([, d]) => id && code && d.skus.includes(id) && d.packs.includes(code))
    .map(([fl]) => fl)
}

/** Kemasan yang bisa diisi untuk SKU ini (minimal satu filler sanggup). */
export function packsFor(sku: string): string[] {
  return PACK_SIZES.map((p) => p.label).filter((label) => fillersFor(sku, label).length > 0)
}

/** Tebakan SKU katalog untuk nama yang salah ketik, mis. "UHT Coklat Kurma" → "UHT Cokelat". */
export function suggestSku(name: string): string | undefined {
  const [line, ...rest] = name.toLowerCase().split(' ')
  const tail = rest.join(' ')
  return SKUS.find((s) => {
    const [l, ...r] = s.name.toLowerCase().split(' ')
    return l === line && tail.startsWith(r.join(' ').slice(0, 3))
  })?.name
}

/** Satu pesan masalah per baris (yang paling perlu diperbaiki dulu), atau null kalau baris benar. */
export function problemOf(r: PlanRow): string | null {
  if (!skuId(r.sku)) {
    const s = suggestSku(r.sku)
    return `SKU tidak ada di katalog${s ? `. Mungkin maksudnya ${s}?` : ''}`
  }
  if (r.target === null || r.target <= 0) return 'Target kosong'
  if (!WEEK_DAYS.includes(r.due)) return 'Tanggal di luar minggu 9–15 Nov'
  if (!fillersFor(r.sku, r.pack).length) return `Tidak ada filler yang bisa mengisi ${r.sku} ${r.pack}`
  return null
}
