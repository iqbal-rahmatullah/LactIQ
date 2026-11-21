import type { PlantEvent } from '@/types/domain'

export const EVENTS: PlantEvent[] = [
  { id: 'e1', time: 'Rab 10.05', text: 'FL-09 berhenti · macet, perkiraan jalan 11.00', kind: 'downtime', tone: 'danger' },
  { id: 'e2', time: 'Sen 10.00', text: 'FL-05 berhenti 2 j 05 m · lem drop', kind: 'downtime', tone: 'danger' },
  { id: 'e3', time: 'Sen 14.10', text: 'Pipa ke ST-03 bocor 1 jam', kind: 'downtime', tone: 'danger' },
  { id: 'e4', time: 'Sen 13.50', text: 'T-03 telat 60 menit, jadwal disesuaikan', kind: 'truk', tone: 'warn' },
  { id: 'e5', time: 'Sel 13.30', text: 'Suhu ST-05 turun, dicek: tidak ada kerak', kind: 'kerak', tone: 'ok' },
  { id: 'e6', time: 'Sab 10.25', text: 'T-03 tidak lolos lab, ORD-07 dipecah', kind: 'lab', tone: 'danger' },
]

export const WEEK_PROGRESS = [
  { sku: 'UHT Full Cream 1 L', done: 56000, target: 90000 },
  { sku: 'UHT Cokelat 200 ml', done: 60000, target: 120000 },
  { sku: 'ESL Full Cream 1 L', done: 40000, target: 48000 },
  { sku: 'UHT Skim 1 L', done: 14000, target: 24000 },
  { sku: 'UHT Stroberi 200 ml', done: 8000, target: 60000, note: '12.000 dibawa ke Blok 2' },
]

export const BALANCE: {
  day: string
  inL: number
  productL: number
  stockL: number
  flavorL: number
  lossL: number
  stages: { stage: string; img: string; inL: number; outL: number; normalL: number; note: string; flag?: boolean; action?: string; split: [string, number][] }[]
} = {
  day: 'Sel, 10 Nov 2026',
  inL: 200800,
  productL: 133000,
  stockL: 70990,
  flavorL: 3800,
  lossL: 610,
  stages: [
    {
      stage: 'Penerimaan → tangki mentah',
      img: 'bay.png',
      inL: 85000,
      outL: 84910,
      normalL: 85,
      note: 'Sisa di selang bongkar',
      split: [
        ['UB-01', 30],
        ['UB-02', 25],
        ['UB-03', 35],
      ],
    },
    {
      stage: 'Thermizer & separator',
      img: 'thermizer.png',
      inL: 84910,
      outL: 84790,
      normalL: 110,
      note: 'Normal',
      split: [
        ['TH-01', 40],
        ['TH-02', 35],
        ['SEP-01', 25],
        ['SEP-02', 20],
      ],
    },
    {
      stage: 'Tangki simpan → premix',
      img: 'tangki-65.png',
      inL: 84790,
      outL: 84700,
      normalL: 95,
      note: 'Normal',
      split: [
        ['SFP-02', 30],
        ['SFP-03', 35],
        ['PREMIX', 25],
      ],
    },
    {
      stage: 'Mixing (MIX-01)',
      img: 'tangki-95.png',
      inL: 31200,
      outL: 30910,
      normalL: 80,
      note: 'Meteran MIX-01 mencurigakan',
      flag: true,
      action: 'Kalibrasi meteran MIX-01 dan bandingkan dengan level tangki sebelum shift berikutnya.',
      split: [
        ['MIX-01', 250],
        ['MIX-02', 40],
      ],
    },
    {
      stage: 'Sterilizer → aseptic',
      img: 'sterilizer.png',
      inL: 84500,
      outL: 84410,
      normalL: 100,
      note: 'Kuras sebelum CIP',
      split: [
        ['ST-03', 30],
        ['ST-05', 35],
        ['AT-05', 25],
      ],
    },
    {
      stage: 'Filling',
      img: 'filler.png',
      inL: 84410,
      outL: 84390,
      normalL: 25,
      note: 'Normal',
      split: [
        ['FL-05', 8],
        ['FL-09', 7],
        ['FL-10', 5],
      ],
    },
  ],
}

export const LOSS_TREND: { day: string; pct: number; lossL: number }[] = [
  { day: 'Rab 4', pct: 0.28, lossL: 540 },
  { day: 'Kam 5', pct: 0.31, lossL: 600 },
  { day: 'Jum 6', pct: 0.26, lossL: 500 },
  { day: 'Sab 7', pct: 0.42, lossL: 810 },
  { day: 'Min 8', pct: 0.22, lossL: 300 },
  { day: 'Sen 9', pct: 0.29, lossL: 570 },
  { day: 'Sel 10', pct: 0.3, lossL: 610 },
]

export const TRACE = {
  orderId: 'ORD-07',
  sku: 'UHT Stroberi 200 ml',
  qtyPack: 90000,
  liquidL: 18000,
  produced: '7 Nov 19.10–22.55 · FL-09 dan FL-10',
  sources: [
    { key: 'f3', label: 'Farm 3 · T-03', liters: 9200, color: '#1BAF7A', path: ['T-03', 'UB-03', 'SFP-03', 'PREMIX'] },
    { key: 'f2', label: 'Farm 2 · T-02', liters: 5200, color: '#EB6834', path: ['T-02', 'UB-02', 'SFP-02', 'PREMIX'] },
    { key: 'f1', label: 'Farm 1 · T-01', liters: 1800, color: '#2A78D6', path: ['T-01', 'UB-01', 'SFP-02', 'PREMIX'] },
    { key: 'perisa', label: 'Perisa', liters: 1800, color: '#EDA100', path: ['Gudang bahan', 'PREMIX'], nonMilk: true },
  ],
  after: ['PREMIX', 'MIX-02', 'ST-05', 'AT-05', 'FL-09/10', 'ORD-07'],
}

/** Edge: [dari, ke, sumber]; sumber 'mix' = sesudah susu tercampur di premix. */
export const TRACE_FLOW = {
  nodes: [
    { id: 'T-03', img: 'truk.png', sub: 'Farm 3 · tiba 14.30', x: 0, y: 0 },
    { id: 'T-02', img: 'truk.png', sub: 'Farm 2 · tiba 08.30', x: 0, y: 1 },
    { id: 'T-01', img: 'truk.png', sub: 'Farm 1 · tiba 06.00', x: 0, y: 2 },
    { id: 'UB-03', img: 'bay.png', sub: 'Bongkar 14.40', x: 1, y: 0 },
    { id: 'UB-02', img: 'bay.png', sub: 'Bongkar 08.45', x: 1, y: 1 },
    { id: 'UB-01', img: 'bay.png', sub: 'Bongkar 06.15', x: 1, y: 2 },
    { id: 'DG-02', img: 'degasser.png', sub: 'Buang udara', x: 2, y: 0 },
    { id: 'DG-01', img: 'degasser.png', sub: 'Buang udara', x: 2, y: 1.5 },
    { id: 'RMT-03', img: 'tangki-65.png', sub: 'Tangki mentah', x: 3, y: 0 },
    { id: 'RMT-01', img: 'tangki-65.png', sub: 'Tangki mentah', x: 3, y: 1.5 },
    { id: 'TH-02', img: 'thermizer.png', sub: 'Panas awal', x: 4, y: 0 },
    { id: 'TH-01', img: 'thermizer.png', sub: 'Panas awal', x: 4, y: 1.5 },
    { id: 'SEP-02', img: 'separator.png', sub: 'Pisah krim', x: 5, y: 0 },
    { id: 'SEP-01', img: 'separator.png', sub: 'Pisah krim', x: 5, y: 1.5 },
    { id: 'SFP-03', img: 'tangki-65.png', sub: 'Simpan · 9.200 L', x: 6, y: 0 },
    { id: 'SFP-02', img: 'tangki-65.png', sub: 'Simpan · 7.000 L', x: 6, y: 1.5 },
    { id: 'Gudang bahan', img: '', sub: 'Perisa stroberi', x: 6, y: 3 },
    { id: 'PREMIX', img: 'tangki-95.png', sub: 'Premix 18.000 L', x: 7, y: 1.5 },
    { id: 'MIX-02', img: 'tangki-65.png', sub: 'Campur 19.00', x: 8, y: 1.5 },
    { id: 'ST-05', img: 'sterilizer.png', sub: 'Sterilisasi 138 °C', x: 9, y: 1.5 },
    { id: 'AT-05', img: 'aseptic-65.png', sub: 'Aseptic tank', x: 10, y: 1.5 },
    { id: 'FL-09', img: 'filler.png', sub: '45.000 pack', x: 11, y: 1 },
    { id: 'FL-10', img: 'filler.png', sub: '45.000 pack', x: 11, y: 2 },
    { id: 'ORD-07', img: 'karton.png', sub: '90.000 pack', x: 12, y: 1.5 },
  ],
  edges: [
    ...['T-03>UB-03', 'UB-03>DG-02', 'DG-02>RMT-03', 'RMT-03>TH-02', 'TH-02>SEP-02', 'SEP-02>SFP-03', 'SFP-03>PREMIX'].map((e) => [...e.split('>'), 'f3']),
    ...['T-02>UB-02', 'UB-02>DG-01', 'DG-01>RMT-01', 'RMT-01>TH-01', 'TH-01>SEP-01', 'SEP-01>SFP-02', 'SFP-02>PREMIX'].map((e) => [...e.split('>'), 'f2']),
    ...['T-01>UB-01', 'UB-01>DG-01', 'DG-01>RMT-01', 'RMT-01>TH-01', 'TH-01>SEP-01', 'SEP-01>SFP-02', 'SFP-02>PREMIX'].map((e) => [...e.split('>'), 'f1']),
    ['Gudang bahan', 'PREMIX', 'perisa'],
    ...['PREMIX>MIX-02', 'MIX-02>ST-05', 'ST-05>AT-05', 'AT-05>FL-09', 'AT-05>FL-10', 'FL-09>ORD-07', 'FL-10>ORD-07'].map((e) => [...e.split('>'), 'mix']),
  ] as [from: string, to: string, src: string][],
}

export const TRACE_ORDERS = [
  { id: 'ORD-07', sku: 'UHT Stroberi 200 ml', time: '7 Nov 19.10–22.55', packs: 90000 },
  { id: 'ORD-06', sku: 'UHT Full Cream 1 L', time: '7 Nov 12.30–18.00', packs: 30000 },
  { id: 'ORD-05', sku: 'UHT Cokelat 200 ml', time: '7 Nov 06.00–12.00', packs: 120000 },
  { id: 'ORD-04', sku: 'ESL Full Cream 1 L', time: '7 Nov 08.00–14.10', packs: 24000 },
  { id: 'ORD-03', sku: 'UHT Skim 1 L', time: '7 Nov 04.00–11.30', packs: 24000 },
]

export const ST05_TEMP: [hour: number, celsius: number][] = [
  [8, 138.0],
  [8.5, 138.05],
  [9, 138.0],
  [9.5, 137.95],
  [10, 138.0],
  [10.5, 137.95],
  [11, 138.0],
  [11.5, 137.9],
  [12, 137.8],
  [12.5, 137.5],
  [13, 137.2],
  [13.5, 136.9],
]

/** Telusur maju (dummy): ke order dan tangki mana susu tiap truk pergi, dengan porsinya. */
export const TRACE_FORWARD: Record<
  string,
  { truck: string; farm: string; arrived: string; liters: number; orders: { id: string; pct: number }[]; tanks: { id: string; liters: number }[] }
> = {
  f3: { truck: 'T-03', farm: 'Farm 3', arrived: '7 Nov 14.30', liters: 10000, orders: [{ id: 'ORD-07', pct: 51 }], tanks: [{ id: 'SFP-03', liters: 800 }] },
  f2: {
    truck: 'T-02',
    farm: 'Farm 2',
    arrived: '7 Nov 08.30',
    liters: 25000,
    orders: [
      { id: 'ORD-06', pct: 35 },
      { id: 'ORD-07', pct: 29 },
    ],
    tanks: [],
  },
  f1: {
    truck: 'T-01',
    farm: 'Farm 1',
    arrived: '7 Nov 06.00',
    liters: 30000,
    orders: [
      { id: 'ORD-04', pct: 60 },
      { id: 'ORD-03', pct: 25 },
      { id: 'ORD-07', pct: 10 },
    ],
    tanks: [{ id: 'SFP-02', liters: 300 }],
  },
}
