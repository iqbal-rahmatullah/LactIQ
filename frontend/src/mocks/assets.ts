/** Mengikuti struktur dataset mitra. Angka "X" di dataset = null (belum diisi). */

export const FAMILIES = ['Raw Milk', 'UHT', 'ESL', 'UHT Skim'] as const
export type Family = (typeof FAMILIES)[number]

export const FAMILY_LABEL: Record<Family, string> = { 'Raw Milk': 'Susu mentah', UHT: 'UHT', ESL: 'ESL', 'UHT Skim': 'UHT Skim' }

export interface Sku {
  id: string
  name: string
  family: 'UHT' | 'ESL' | 'UHT Skim'
  flavour: string
  color: string
}

export const SKUS: Sku[] = [
  { id: 'ESL-FC', name: 'ESL Full Cream', family: 'ESL', flavour: 'Full Cream', color: '#2A78D6' },
  { id: 'ESL-CH', name: 'ESL Cokelat', family: 'ESL', flavour: 'Cokelat', color: '#8B5A2B' },
  { id: 'ESL-ST', name: 'ESL Stroberi', family: 'ESL', flavour: 'Stroberi', color: '#E0558A' },
  { id: 'UHT-FC', name: 'UHT Full Cream', family: 'UHT', flavour: 'Full Cream', color: '#2A78D6' },
  { id: 'UHT-CH', name: 'UHT Cokelat', family: 'UHT', flavour: 'Cokelat', color: '#8B5A2B' },
  { id: 'UHT-ST', name: 'UHT Stroberi', family: 'UHT', flavour: 'Stroberi', color: '#E0558A' },
  { id: 'UHT-WC', name: 'UHT WC', family: 'UHT', flavour: 'WC', color: '#6250D6' },
  { id: 'UHT-SK', name: 'UHT Skim', family: 'UHT Skim', flavour: 'Skim', color: '#1BAF7A' },
]

export const PACK_SIZES = [
  { code: 'LARGE_A', ml: 1000, label: '1 L' },
  { code: 'LARGE_B', ml: 950, label: '950 ml' },
  { code: 'ESL_320', ml: 320, label: '320 ml' },
  { code: 'SMALL_A', ml: 250, label: '250 ml' },
  { code: 'SMALL_B', ml: 200, label: '200 ml' },
] as const

export const FLOW_TYPES = {
  main_milk: 'Susu utama',
  cream: 'Cream',
  premix: 'Premix',
  mixed_product: 'Produk campuran',
  to_sterilization: 'Ke sterilisasi',
  sterilized_product: 'Produk steril',
  aseptic_supply: 'Pasokan aseptic',
  finished_goods: 'Produk jadi',
} as const
export type FlowType = keyof typeof FLOW_TYPES

export const ASSET_FAMILIES: Record<string, Family[]> = {
  ...Object.fromEntries(['RMT-01', 'RMT-02', 'RMT-03'].map((id) => [id, ['Raw Milk']])),
  ...Object.fromEntries(Array.from({ length: 12 }, (_, i) => [`SFP-${String(i + 1).padStart(2, '0')}`, ['UHT', 'ESL', 'UHT Skim']])),
  'SFP-13': ['UHT', 'ESL'],
  'SFP-14': ['UHT', 'ESL'],
  'SFP-15': ['UHT', 'ESL'],
  'ST-01': ['ESL'],
  'ST-02': ['ESL'],
  'ST-03': ['UHT', 'UHT Skim'],
  'ST-04': ['UHT', 'UHT Skim'],
  'ST-05': ['UHT'],
  'AT-01': ['ESL'],
  'AT-02': ['ESL'],
  'AT-03': ['UHT', 'UHT Skim'],
  'AT-04': ['UHT', 'UHT Skim'],
  'AT-05': ['UHT'],
  ...Object.fromEntries(['FL-01', 'FL-02', 'FL-03', 'FL-04'].map((id) => [id, ['ESL']])),
  ...Object.fromEntries(['FL-05', 'FL-06', 'FL-08', 'FL-09', 'FL-10'].map((id) => [id, ['UHT']])),
  'FL-07': ['UHT', 'UHT Skim'],
}

const ESL = ['ESL-FC', 'ESL-CH', 'ESL-ST']
const UHT = ['UHT-FC', 'UHT-CH', 'UHT-ST']

export const LINE_DEDICATION: Record<string, { skus: string[]; packs: string[]; at: string }> = {
  'FL-01': { skus: ESL, packs: ['LARGE_B', 'LARGE_A', 'ESL_320'], at: 'AT-01' },
  'FL-02': { skus: ESL, packs: ['LARGE_B', 'LARGE_A'], at: 'AT-01' },
  'FL-03': { skus: ESL, packs: ['LARGE_B', 'LARGE_A'], at: 'AT-02' },
  'FL-04': { skus: ESL, packs: ['LARGE_B', 'LARGE_A'], at: 'AT-02' },
  'FL-05': { skus: UHT, packs: ['LARGE_B', 'LARGE_A'], at: 'AT-03' },
  'FL-06': { skus: UHT, packs: ['LARGE_B', 'LARGE_A'], at: 'AT-03' },
  'FL-07': { skus: ['UHT-WC', 'UHT-SK'], packs: ['LARGE_A'], at: 'AT-04' },
  'FL-08': { skus: UHT, packs: ['SMALL_A', 'SMALL_B'], at: 'AT-04' },
  'FL-09': { skus: UHT, packs: ['SMALL_A', 'SMALL_B'], at: 'AT-05' },
  'FL-10': { skus: UHT, packs: ['SMALL_A', 'SMALL_B'], at: 'AT-05' },
}

export const HEADERS: Record<string, string> = {
  'RECEIVING-HDR': 'Header penerimaan',
  'THERM-OUT-HDR': 'Header keluaran thermizer',
  'SFP-IN-HDR': 'Header masuk tangki simpan',
  'SFP-OUT-HDR': 'Header keluar tangki simpan',
  'CREAM-IN-HDR': 'Header masuk cream',
  'CREAM-OUT-HDR': 'Header keluar cream',
  'MIXED-OUT-HDR': 'Header keluaran mixing',
}

const SFP_ALL = Array.from({ length: 15 }, (_, i) => `SFP-${String(i + 1).padStart(2, '0')}`)

export const GROUPS = [
  { id: 'GRP-UB', name: 'Unloading bay', members: ['UB-01', 'UB-02', 'UB-03', 'UB-04'], cols: 1 },
  { id: 'GRP-SFP', name: 'Tangki simpan', members: SFP_ALL, cols: 8 },
  { id: 'GRP-CRT', name: 'Tangki cream', members: ['CRT-01', 'CRT-02'], cols: 2 },
]

/** Pipa ke/dari grup = ke/dari semua anggotanya (dataset menuliskannya per anggota). */
export const CONNECTIONS: readonly (readonly [from: string, to: string, flow: FlowType])[] = [
  ['GRP-UB', 'RECEIVING-HDR', 'main_milk'],
  ['RECEIVING-HDR', 'DG-01', 'main_milk'],
  ['RECEIVING-HDR', 'DG-02', 'main_milk'],
  ['DG-01', 'RMT-01', 'main_milk'],
  ['DG-01', 'RMT-02', 'main_milk'],
  ['DG-01', 'RMT-03', 'main_milk'],
  ...(['RMT-01', 'RMT-02', 'RMT-03', 'DG-02'] as const).flatMap((s) => [[s, 'TH-01', 'main_milk'] as const, [s, 'TH-02', 'main_milk'] as const]),
  ['TH-01', 'THERM-OUT-HDR', 'main_milk'],
  ['TH-02', 'THERM-OUT-HDR', 'main_milk'],
  ['THERM-OUT-HDR', 'SEP-01', 'main_milk'],
  ['THERM-OUT-HDR', 'SEP-02', 'main_milk'],
  ['THERM-OUT-HDR', 'SFP-IN-HDR', 'main_milk'],
  ['SEP-01', 'SFP-IN-HDR', 'main_milk'],
  ['SEP-02', 'SFP-IN-HDR', 'main_milk'],
  ['SEP-01', 'CREAM-IN-HDR', 'cream'],
  ['SEP-02', 'CREAM-IN-HDR', 'cream'],
  ['CREAM-IN-HDR', 'SFP-IN-HDR', 'cream'],
  ['CREAM-IN-HDR', 'GRP-CRT', 'cream'],
  ['SFP-IN-HDR', 'GRP-SFP', 'main_milk'],
  ['GRP-SFP', 'SFP-OUT-HDR', 'main_milk'],
  ['MIXED-OUT-HDR', 'GRP-SFP', 'mixed_product'],
  ['GRP-CRT', 'CREAM-OUT-HDR', 'cream'],
  ['CREAM-OUT-HDR', 'MIX-01', 'cream'],
  ['CREAM-OUT-HDR', 'MIX-02', 'cream'],
  ['SFP-OUT-HDR', 'PREMIX-01', 'main_milk'],
  ['PREMIX-01', 'MIX-01', 'premix'],
  ['PREMIX-01', 'MIX-02', 'premix'],
  ['MIX-01', 'MIXED-OUT-HDR', 'mixed_product'],
  ['MIX-02', 'MIXED-OUT-HDR', 'mixed_product'],
  ...[1, 2, 3, 4, 5].map((i) => ['SFP-OUT-HDR', `ST-0${i}`, 'to_sterilization'] as const),
  ...[1, 2, 3, 4, 5].map((i) => [`ST-0${i}`, `AT-0${i}`, 'sterilized_product'] as const),
  ...[1, 2, 3, 4, 5].flatMap((i) => [
    [`AT-0${i}`, `FL-${String(2 * i - 1).padStart(2, '0')}`, 'aseptic_supply'] as const,
    [`AT-0${i}`, `FL-${String(2 * i).padStart(2, '0')}`, 'aseptic_supply'] as const,
  ]),
]
