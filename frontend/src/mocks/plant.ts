import type { Machine, Pipe } from '@/types/domain'

export const NOW_TIME = '10.30'
export const NOW_LABEL = `Rab, 11 Nov 2026 · ${NOW_TIME}`
export const NOW_HOUR = 10.5
/** Jam demo yang sama dalam format API (WIB berzona) dan hari produksinya. */
export const NOW_ISO = '2026-11-11T10:30:00+07:00'
export const DEMO_DAY = '2026-11-11'

const m = (id: string, kind: Machine['kind'], name: string, extra: Partial<Machine> = {}): Machine => ({
  id,
  kind,
  name,
  status: 'jalan',
  ...extra,
})

const sfp: [number, string, number, Machine['status']][] = [
  [0.9, 'Full Cream', 27000, 'jalan'],
  [0.6, 'Susu T-02', 18000, 'diam'],
  [0.3, 'Cokelat', 9000, 'jalan'],
  [0, '—', 0, 'cip'],
  [0.7, 'Full Cream', 21000, 'diam'],
  [0.85, 'Stroberi', 25500, 'jalan'],
  [0.4, 'Skim', 12000, 'jalan'],
  [0.8, 'Susu T-04', 24000, 'diam'],
  [0.6, 'Full Cream', 18000, 'jalan'],
  [0, '—', 0, 'cip'],
  [0, '—', 0, 'diam'],
  [0.5, 'Susu T-04', 15000, 'diam'],
  [0, '—', 0, 'diam'],
  [0.2, 'Cokelat', 6000, 'menunggu'],
  [0, '—', 0, 'diam'],
]

export const MACHINES: Machine[] = [
  m('UB-01', 'bay', 'Unloading bay 1', { status: 'diam', reading: 'Siap' }),
  m('UB-02', 'bay', 'Unloading bay 2', { status: 'menunggu', reading: 'T-02 menunggu lab' }),
  m('UB-03', 'bay', 'Unloading bay 3', { status: 'diam', reading: 'Siap' }),
  m('UB-04', 'bay', 'Unloading bay 4', { status: 'diam', reading: 'Cadangan' }),
  m('DG-01', 'degasser', 'Degasser 1', { status: 'diam' }),
  m('DG-02', 'degasser', 'Degasser 2', { status: 'diam' }),
  m('RMT-01', 'rmt', 'Tangki susu mentah 1', { level: 0.65, content: 'Susu T-01', volumeL: 19500 }),
  m('RMT-02', 'rmt', 'Tangki susu mentah 2', { status: 'diam', level: 0.35, content: 'Susu T-01', volumeL: 10500 }),
  m('RMT-03', 'rmt', 'Tangki susu mentah 3', { status: 'cip', level: 0 }),
  m('TH-01', 'thermizer', 'Thermizer 1', { reading: '72 °C · 15 detik' }),
  m('TH-02', 'thermizer', 'Thermizer 2', { status: 'diam' }),
  m('SEP-01', 'separator', 'Separator 1', { reading: 'Standardisasi lemak 3,4%' }),
  m('SEP-02', 'separator', 'Separator 2', { status: 'diam' }),
  ...sfp.map(([level, content, volumeL, status], i) =>
    m(`SFP-${String(i + 1).padStart(2, '0')}`, 'sfp', `Tangki simpan ${i + 1}`, { level, content, volumeL, status }),
  ),
  m('PREMIX', 'premix', 'Tangki premix', { level: 0.65, content: 'Premix Cokelat', volumeL: 6000 }),
  m('MIX-01', 'mix', 'Tangki mixing 1', { level: 0.65, content: 'ESL Cokelat', orderId: 'ORD-10' }),
  m('MIX-02', 'mix', 'Tangki mixing 2', { level: 0.35, content: 'UHT Stroberi', orderId: 'ORD-07' }),
  m('CRT-01', 'cream', 'Tangki cream 1', { level: 0.65, content: 'Cream', volumeL: 3200 }),
  m('CRT-02', 'cream', 'Tangki cream 2', { status: 'diam', level: 0.35, content: 'Cream', volumeL: 1700 }),
  m('ST-01', 'sterilizer', 'Sterilizer 1', { orderId: 'ORD-04', reading: '138,0 °C' }),
  m('ST-02', 'sterilizer', 'Sterilizer 2', { orderId: 'ORD-10', reading: '137,9 °C' }),
  m('ST-03', 'sterilizer', 'Sterilizer 3', { orderId: 'ORD-06', reading: '138,1 °C' }),
  m('ST-04', 'sterilizer', 'Sterilizer 4', { orderId: 'ORD-03', reading: '138,0 °C' }),
  m('ST-05', 'sterilizer', 'Sterilizer 5', { orderId: 'ORD-07', reading: '136,9 °C' }),
  m('AT-01', 'aseptic', 'Aseptic tank 1', { level: 0.65, volumeL: 6500, orderId: 'ORD-04' }),
  m('AT-02', 'aseptic', 'Aseptic tank 2', { level: 0.35, volumeL: 3500, orderId: 'ORD-10' }),
  m('AT-03', 'aseptic', 'Aseptic tank 3', { level: 0.65, volumeL: 6000, orderId: 'ORD-06' }),
  m('AT-04', 'aseptic', 'Aseptic tank 4', { level: 0.35, volumeL: 3000, orderId: 'ORD-03' }),
  m('AT-05', 'aseptic', 'Aseptic tank 5', { level: 0.65, volumeL: 5800, orderId: 'ORD-07' }),
  m('FL-01', 'filler', 'Filling line 1', { orderId: 'ORD-04', reading: '15.200 pack' }),
  m('FL-02', 'filler', 'Filling line 2', { orderId: 'ORD-04', reading: '14.600 pack' }),
  m('FL-03', 'filler', 'Filling line 3', { orderId: 'ORD-10', reading: '9.400 pack' }),
  m('FL-04', 'filler', 'Filling line 4', { orderId: 'ORD-10', reading: '9.800 pack' }),
  m('FL-05', 'filler', 'Filling line 5', { orderId: 'ORD-06', reading: '18.400 pack' }),
  m('FL-06', 'filler', 'Filling line 6', { orderId: 'ORD-06', reading: '17.900 pack' }),
  m('FL-07', 'filler', 'Filling line 7', { orderId: 'ORD-03', reading: '21.100 pack' }),
  m('FL-08', 'filler', 'Filling line 8', { status: 'menunggu', reading: 'Menunggu AT-04 · 13.00' }),
  m('FL-09', 'filler', 'Filling line 9', { status: 'berhenti', orderId: 'ORD-07', reading: 'Berhenti sejak 10.05' }),
  m('FL-10', 'filler', 'Filling line 10', { orderId: 'ORD-07', reading: '11.000 pack' }),
]

const p = (from: string, to: string, kind: Pipe['kind'], flowing: boolean): Pipe => ({
  id: `${from}>${to}`,
  from,
  to,
  kind,
  flowing,
  name: `Pipa ${from} → ${to}`,
})

/** "SFP" adalah node gabungan 15 tangki simpan di diagram. Penerimaan sesuai `asset_connections`:
 * UB-01/02 → DG-01 → RMT-01/02/03; UB-03/04 → DG-02 → langsung TH-01/02 (bay → DG dari riwayat). */
export const PIPES: Pipe[] = [
  p('UB-01', 'DG-01', 'susu', false),
  p('UB-02', 'DG-01', 'susu', false),
  p('UB-03', 'DG-02', 'susu', false),
  p('UB-04', 'DG-02', 'susu', false),
  p('DG-01', 'RMT-01', 'susu', false),
  p('DG-01', 'RMT-02', 'susu', false),
  p('DG-01', 'RMT-03', 'susu', false),
  p('DG-02', 'TH-01', 'susu', false),
  p('DG-02', 'TH-02', 'susu', false),
  p('RMT-01', 'TH-01', 'susu', true),
  p('RMT-01', 'TH-02', 'susu', false),
  p('RMT-02', 'TH-01', 'susu', false),
  p('RMT-02', 'TH-02', 'susu', false),
  p('RMT-03', 'TH-01', 'susu', false),
  p('RMT-03', 'TH-02', 'susu', false),
  p('TH-01', 'SEP-01', 'susu', true),
  p('TH-02', 'SEP-02', 'susu', false),
  p('SEP-01', 'SFP', 'susu', true),
  p('SEP-02', 'SFP', 'susu', false),
  p('SEP-01', 'CRT-01', 'cream', true),
  p('SEP-02', 'CRT-02', 'cream', false),
  p('SFP', 'PREMIX', 'premix', true),
  p('PREMIX', 'MIX-01', 'premix', true),
  p('PREMIX', 'MIX-02', 'premix', true),
  p('CRT-01', 'MIX-01', 'cream', true),
  p('SFP', 'ST-01', 'susu', true),
  p('MIX-01', 'ST-02', 'campuran', true),
  p('SFP', 'ST-03', 'susu', true),
  p('SFP', 'ST-04', 'susu', true),
  p('MIX-02', 'ST-05', 'campuran', true),
  ...[1, 2, 3, 4, 5].map((i) => p(`ST-0${i}`, `AT-0${i}`, 'susu', true)),
  p('AT-01', 'FL-01', 'susu', true),
  p('AT-01', 'FL-02', 'susu', true),
  p('AT-02', 'FL-03', 'campuran', true),
  p('AT-02', 'FL-04', 'campuran', true),
  p('AT-03', 'FL-05', 'susu', true),
  p('AT-03', 'FL-06', 'susu', true),
  p('AT-04', 'FL-07', 'susu', true),
  p('AT-04', 'FL-08', 'susu', false),
  p('AT-05', 'FL-09', 'campuran', false),
  p('AT-05', 'FL-10', 'campuran', true),
]
