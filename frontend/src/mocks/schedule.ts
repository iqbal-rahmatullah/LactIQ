import type { BoardOrder, Lane } from '@/features/rencana/reflow'
import type { GanttGroup, GanttRow } from '@/types/domain'

/** Jam dihitung sejak Sen 06.00 (= 0). */
const CIP = '#94A3B8'
type Ord = [id: string, label: string, color: string, a: number, b: number, sfp: string, fillers: string[]]
const CHAINS: [at: string, st: string, orders: Ord[]][] = [
  [
    'AT-01',
    'ST-01',
    [
      ['ORD-01', 'ESL FC', '#0E7490', 0, 14, 'SFP-01', ['FL-01', 'FL-02']],
      ['ORD-04', 'ESL Cokelat', '#6B4226', 15.5, 30, 'SFP-03', ['FL-01', 'FL-02']],
      ['ORD-10', 'ESL Stroberi', '#C2185B', 31.5, 44, 'SFP-07', ['FL-01']],
    ],
  ],
  [
    'AT-02',
    'ST-02',
    [
      ['ORD-11', 'ESL FC', '#155E75', 2, 20, 'SFP-02', ['FL-03', 'FL-04']],
      ['ORD-12', 'ESL Cokelat', '#7C4A21', 21.5, 34, 'SFP-08', ['FL-03', 'FL-04']],
    ],
  ],
  [
    'AT-03',
    'ST-03',
    [
      ['ORD-02', 'UHT FC', '#1464FA', 0, 18, 'SFP-09', ['FL-05', 'FL-06']],
      ['ORD-06', 'UHT Cokelat 1 L', '#8B5A2B', 18.5, 40, 'SFP-10', ['FL-05', 'FL-06']],
      ['ORD-09', 'UHT FC', '#3B82F6', 42, 58, 'SFP-09', ['FL-05', 'FL-06']],
    ],
  ],
  [
    'AT-04',
    'ST-04',
    [
      ['ORD-03', 'UHT Skim', '#0E9F8E', 2, 26, 'SFP-05', ['FL-07']],
      ['ORD-08', 'Cokelat 200 ml', '#A0522D', 28, 48, 'SFP-04', ['FL-08']],
    ],
  ],
  [
    'AT-05',
    'ST-05',
    [
      ['ORD-05', 'Cokelat 200 ml', '#92400E', 0, 20, 'SFP-12', ['FL-09', 'FL-10']],
      ['ORD-07', 'Stroberi 200 ml', '#E0558A', 21.5, 36, 'SFP-06', ['FL-09', 'FL-10']],
    ],
  ],
]
const TRUCKS: [bay: string, at: number, truck: string][] = [
  ['UB-01', 0, 'T-01'],
  ['UB-02', 2.5, 'T-02'],
  ['UB-03', 6, 'T-04'],
  ['UB-01', 8.5, 'T-03'],
  ['UB-01', 24, 'T-01'],
  ['UB-02', 27, 'T-05'],
  ['UB-03', 32.5, 'T-03'],
  ['UB-01', 48, 'T-01'],
  ['UB-02', 50.5, 'T-02'],
  ['UB-03', 54, 'T-04'],
]

function buildBlock(): GanttGroup[] {
  const rows = new Map<string, GanttRow>()
  const row = (id: string) => {
    if (!rows.has(id)) rows.set(id, { id, label: id, blocks: [] })
    return rows.get(id)!
  }
  const clamp = (v: number) => Math.max(0, v)
  for (const [at, st, orders] of CHAINS) {
    orders.forEach(([id, label, color, a, b, sfp, fillers], i) => {
      fillers.forEach((f) => row(f).blocks.push({ start: a, end: b, color, label: `${id} ${label}` }))
      row(at).blocks.push({ start: clamp(a - 1), end: b - 0.3, color, label: id })
      row(st).blocks.push({ start: clamp(a - 1.5), end: b - 1, color, label: id })
      row(sfp).blocks.push({ start: clamp(a - 3), end: b - 1.2, color, label: id })
      const next = orders[i + 1]
      if (next && next[3] - b >= 0.4) {
        const na = next[3]
        row(st).blocks.push({ start: b - 1, end: na - 1.5, color: CIP, label: 'CIP', variant: 'cip' })
        row(at).blocks.push({ start: b - 0.3, end: na - 1, color: CIP, label: 'CIP', variant: 'cip' })
        new Set([...fillers, ...next[6]]).forEach((f) => row(f).blocks.push({ start: b, end: na, color: CIP, label: 'CIP', variant: 'cip' }))
      }
    })
  }
  for (const [bay, at, truck] of TRUCKS) row(bay).blocks.push({ start: at, end: at + 1, color: '#475569', label: truck, variant: 'truck' })
  const pick = (ids: string[]) => ids.map((id) => ({ ...row(id), label: id === 'FL-07' || id === 'FL-08' ? `${id} · AT-04` : id }))
  return [
    { title: 'Penerimaan', img: 'bay.png', rows: pick(['UB-01', 'UB-02', 'UB-03']) },
    {
      title: 'Tangki simpan',
      img: 'tangki-65.png',
      rows: pick(['SFP-01', 'SFP-02', 'SFP-03', 'SFP-04', 'SFP-05', 'SFP-06', 'SFP-07', 'SFP-08', 'SFP-09', 'SFP-10', 'SFP-12']),
    },
    { title: 'Sterilizer', img: 'sterilizer.png', rows: pick(['ST-01', 'ST-02', 'ST-03', 'ST-04', 'ST-05']) },
    { title: 'Aseptic tank', img: 'aseptic-65.png', rows: pick(['AT-01', 'AT-02', 'AT-03', 'AT-04', 'AT-05']) },
    { title: 'Filler', img: 'filler.png', rows: pick(['FL-01', 'FL-02', 'FL-03', 'FL-04', 'FL-05', 'FL-06', 'FL-07', 'FL-08', 'FL-09', 'FL-10']) },
  ]
}

export const BLOCK_GANTT = buildBlock()
export const BLOCK_HOURS = { start: 0, end: 66, step: 6 }

export function blockAxisLabel(h: number) {
  const day = ['Sen', 'Sel', 'Rab', 'Kam'][Math.floor(h / 24)] ?? ''
  const clock = `${String((h + 6) % 24).padStart(2, '0')}.00`
  return h % 24 === 0 ? `${day} ${clock}` : clock
}

export interface BlockOrderRow {
  id: string
  sku: string
  qty: number
  fillers: string
  start: string
  end: string
  due: string
}

export const BLOCK_ORDERS: BlockOrderRow[] = [
  { id: 'ORD-01', sku: 'ESL Full Cream 1 L', qty: 24000, fillers: 'FL-01 + FL-02', start: 'Sen 06.00', end: 'Sen 20.00', due: 'Sel 06.00' },
  { id: 'ORD-04', sku: 'ESL Cokelat 1 L', qty: 20000, fillers: 'FL-01 + FL-02', start: 'Sen 21.30', end: 'Sel 12.00', due: 'Sel 18.00' },
  { id: 'ORD-10', sku: 'ESL Stroberi 1 L', qty: 16000, fillers: 'FL-01', start: 'Sel 13.30', end: 'Rab 02.00', due: 'Rab 12.00' },
  { id: 'ORD-11', sku: 'ESL Full Cream 1 L', qty: 24000, fillers: 'FL-03 + FL-04', start: 'Sen 08.00', end: 'Sel 02.00', due: 'Sel 12.00' },
  { id: 'ORD-12', sku: 'ESL Cokelat 1 L', qty: 18000, fillers: 'FL-03 + FL-04', start: 'Sel 03.30', end: 'Sel 16.00', due: 'Rab 06.00' },
  { id: 'ORD-02', sku: 'UHT Full Cream 1 L', qty: 30000, fillers: 'FL-05 + FL-06', start: 'Sen 06.00', end: 'Sel 00.00', due: 'Sel 06.00' },
  { id: 'ORD-06', sku: 'UHT Cokelat 1 L', qty: 25000, fillers: 'FL-05 + FL-06', start: 'Sel 00.30', end: 'Sel 22.00', due: 'Rab 06.00' },
  { id: 'ORD-09', sku: 'UHT Full Cream 1 L', qty: 20000, fillers: 'FL-05 + FL-06', start: 'Rab 00.00', end: 'Rab 16.00', due: 'Rab 20.00' },
  { id: 'ORD-03', sku: 'UHT Skim 1 L', qty: 24000, fillers: 'FL-07', start: 'Sen 08.00', end: 'Sel 08.00', due: 'Kam 06.00' },
  { id: 'ORD-08', sku: 'UHT Cokelat 200 ml', qty: 30000, fillers: 'FL-08', start: 'Sel 10.00', end: 'Rab 06.00', due: 'Rab 18.00' },
  { id: 'ORD-05', sku: 'UHT Cokelat 200 ml', qty: 40000, fillers: 'FL-09 + FL-10', start: 'Sen 06.00', end: 'Sel 02.00', due: 'Sel 12.00' },
  { id: 'ORD-07', sku: 'UHT Stroberi 200 ml', qty: 20000, fillers: 'FL-09 + FL-10', start: 'Sel 03.30', end: 'Sel 18.00', due: 'Sab 14.00' },
]

const DAYS = ['Sen', 'Sel', 'Rab', 'Kam', 'Jum', 'Sab', 'Min']

/** "Sel 13.30" → jam sejak Sen 06.00. */
export function blockHour(label: string) {
  const [day, clock] = label.split(' ')
  const [h, m] = clock.split('.').map(Number)
  return DAYS.indexOf(day) * 24 + h - 6 + m / 60
}

/** Jam sejak Sen 06.00 → "Sel 13.30". */
export function blockClock(hour: number) {
  const t = Math.round((hour + 6) * 60)
  return `${DAYS[Math.floor(t / 1440)] ?? ''} ${String(Math.floor(t / 60) % 24).padStart(2, '0')}.${String(t % 60).padStart(2, '0')}`
}

export const BOARD_LANES: Lane[] = [
  { id: 'FL-01+02', label: 'FL-01 + FL-02', at: 'AT-01', fits: ['ESL 1 L'] },
  { id: 'FL-03+04', label: 'FL-03 + FL-04', at: 'AT-02', fits: ['ESL 1 L', 'UHT 1 L'] },
  { id: 'FL-05+06', label: 'FL-05 + FL-06', at: 'AT-03', fits: ['UHT 1 L'] },
  { id: 'FL-07', label: 'FL-07', at: 'AT-04', fits: ['Skim'] },
  { id: 'FL-08', label: 'FL-08', at: 'AT-04', fits: ['200 ml'] },
  { id: 'FL-09+10', label: 'FL-09 + FL-10', at: 'AT-05', fits: ['200 ml'] },
]

const LANE_OF_AT: Record<string, string> = { 'AT-01': 'FL-01+02', 'AT-02': 'FL-03+04', 'AT-03': 'FL-05+06', 'AT-05': 'FL-09+10' }

export const BOARD_ORDERS: BoardOrder[] = CHAINS.flatMap(([at, , orders]) =>
  orders.map(([id, label, color, a, b, , fillers]) => {
    const row = BLOCK_ORDERS.find((o) => o.id === id)!
    return { id, label, color, sku: row.sku, qty: row.qty, lane: at === 'AT-04' ? fillers[0] : LANE_OF_AT[at], start: a, dur: b - a, due: blockHour(row.due) }
  }),
)

export const WEEK_SPLIT = [
  { sku: 'UHT Full Cream 1 L', total: 90000, b1: 50000, b2: 40000, color: '#1464FA' },
  { sku: 'UHT Cokelat 200 ml', total: 120000, b1: 70000, b2: 50000, color: '#8B5A2B' },
  { sku: 'ESL Full Cream 1 L', total: 48000, b1: 48000, b2: 0, color: '#0E7490' },
  { sku: 'UHT Skim 1 L', total: 24000, b1: 24000, b2: 0, color: '#0E9F8E' },
  { sku: 'UHT Stroberi 200 ml', total: 60000, b1: 20000, b2: 40000, color: '#E0558A' },
]
