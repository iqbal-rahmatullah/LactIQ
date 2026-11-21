export interface PlanRow {
  row: number
  sku: string
  pack: string
  target: number | null
  priority: 1 | 2 | 3
  due: string
}

export const PLAN_OK: PlanRow[] = [
  { row: 2, sku: 'UHT Full Cream', pack: '1 L', target: 90000, priority: 1, due: 'Sab 14 Nov' },
  { row: 3, sku: 'UHT Cokelat', pack: '200 ml', target: 120000, priority: 1, due: 'Jum 13 Nov' },
  { row: 4, sku: 'UHT Stroberi', pack: '200 ml', target: 60000, priority: 2, due: 'Sab 14 Nov' },
  { row: 5, sku: 'UHT Skim', pack: '1 L', target: 24000, priority: 2, due: 'Kam 12 Nov' },
  { row: 6, sku: 'ESL Full Cream', pack: '1 L', target: 48000, priority: 1, due: 'Rab 11 Nov' },
  { row: 7, sku: 'ESL Cokelat', pack: '1 L', target: 38000, priority: 2, due: 'Kam 12 Nov' },
  { row: 8, sku: 'ESL Stroberi', pack: '1 L', target: 16000, priority: 3, due: 'Jum 13 Nov' },
  { row: 9, sku: 'UHT Cokelat', pack: '1 L', target: 25000, priority: 2, due: 'Kam 12 Nov' },
]

/** File dengan tiga baris bermasalah (target kosong, SKU salah ketik, tanggal di luar minggu). */
export const PLAN_ERR: PlanRow[] = [
  { row: 5, sku: 'UHT Full Cream', pack: '1 L', target: 90000, priority: 1, due: 'Sab 14 Nov' },
  { row: 7, sku: 'UHT Cokelat', pack: '200 ml', target: null, priority: 1, due: 'Jum 13 Nov' },
  { row: 9, sku: 'UHT Stroberi', pack: '200 ml', target: 60000, priority: 2, due: 'Sab 14 Nov' },
  {
    row: 12,
    sku: 'UHT Coklat Kurma',
    pack: '200 ml',
    target: 20000,
    priority: 2,
    due: 'Sab 14 Nov',
  },
  { row: 15, sku: 'UHT Skim', pack: '1 L', target: 24000, priority: 2, due: 'Sen 16 Nov' },
]
