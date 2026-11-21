import { tankFile } from '@/lib/machines'
import type { Family, FlowType } from '@/mocks/assets'
import type { MachineKind } from '@/types/domain'

export type EquipKind = MachineKind | 'header'

/** Kolom asset_configuration (+ line_dedication untuk filling line). null = belum diisi ("X" di dataset). */
export interface AssetSpec {
  asset_name: string
  compatible_product_family: Family[]
  capacity_l: number | null
  input_flow_lph: number | null
  output_flow_lph: number | null
  process_speed_lph: number | null
  holding_time_limit_hours: number | null
  cip_duration_minutes: number | null
  speed_packph: number | null
  max_parallel_transfers?: number | null
  allowed_sku_ids?: string[]
  pack_size_codes?: string[]
  source_aseptic_tank_id?: string
}

export type NumKey =
  | 'capacity_l'
  | 'input_flow_lph'
  | 'output_flow_lph'
  | 'process_speed_lph'
  | 'holding_time_limit_hours'
  | 'cip_duration_minutes'
  | 'speed_packph'
  | 'max_parallel_transfers'

export const NUM_FIELDS: Record<NumKey, { label: string; unit: string; help: string }> = {
  capacity_l: { label: 'Kapasitas', unit: 'L', help: 'Volume yang bisa ditampung sekaligus' },
  input_flow_lph: { label: 'Aliran masuk maks.', unit: 'L/jam', help: 'Batas kecepatan susu masuk' },
  output_flow_lph: { label: 'Aliran keluar maks.', unit: 'L/jam', help: 'Batas kecepatan susu keluar' },
  process_speed_lph: { label: 'Kecepatan proses', unit: 'L/jam', help: 'Kecepatan nominal mesin memproses' },
  speed_packph: { label: 'Kecepatan isi', unit: 'pack/jam', help: 'Ubah ke L/jam = pack/jam × ukuran kemasan' },
  holding_time_limit_hours: { label: 'Batas holding', unit: 'jam', help: 'Umur maksimal susu di aset ini' },
  cip_duration_minutes: { label: 'Lama CIP', unit: 'menit', help: 'Aset tidak bisa dipakai selama dibersihkan' },
  max_parallel_transfers: { label: 'Transfer bersamaan maks.', unit: 'aliran', help: 'Berapa aliran boleh lewat header ini pada waktu yang sama' },
}

/** Parameter yang berlaku per jenis (yang N/A di dataset tidak ditampilkan). */
export function numFieldsFor(kind: EquipKind): NumKey[] {
  if (kind === 'filler') return ['speed_packph', 'capacity_l', 'input_flow_lph', 'output_flow_lph', 'holding_time_limit_hours', 'cip_duration_minutes']
  if (kind === 'header') return ['max_parallel_transfers', 'input_flow_lph', 'output_flow_lph', 'cip_duration_minutes']
  if (kind === 'separator') return ['process_speed_lph', 'input_flow_lph', 'output_flow_lph', 'cip_duration_minutes']
  return ['capacity_l', 'process_speed_lph', 'input_flow_lph', 'output_flow_lph', 'holding_time_limit_hours', 'cip_duration_minutes']
}

export const emptySpec = (name: string): AssetSpec => ({
  asset_name: name,
  compatible_product_family: [],
  capacity_l: null,
  input_flow_lph: null,
  output_flow_lph: null,
  process_speed_lph: null,
  holding_time_limit_hours: null,
  cip_duration_minutes: null,
  speed_packph: null,
})

export interface EquipData extends Record<string, unknown> {
  kind: EquipKind
  label: string
  level?: number
  /** Ditandai saat "Cek rute" menemukan mesin belum tersambung. */
  warn?: boolean
}

export interface GroupData extends Record<string, unknown> {
  label: string
  cols: number
}

export type PipeKind = 'susu' | 'cream' | 'premix' | 'campuran'
export interface PipeData extends Record<string, unknown> {
  /** Warna pipa (diturunkan dari flow_type). */
  kind: PipeKind
  flow_type: FlowType
  max_flow_lph: number | null
}

export const kindOfFlow = (f: FlowType): PipeKind => (f === 'cream' ? 'cream' : f === 'premix' ? 'premix' : f === 'mixed_product' ? 'campuran' : 'susu')

interface KindInfo {
  label: string
  prefix: string
  size: [w: number, h: number]
  file: (level?: number) => string | null
  /** asset_type di dataset. */
  type: string
}

const tank = (level?: number) => tankFile('tangki', level)

export const CATALOG: Record<EquipKind, KindInfo> = {
  bay: { label: 'Unloading bay', prefix: 'UB', size: [88, 34], file: () => 'bay-kosong.png', type: 'Unloading Bay' },
  degasser: { label: 'Degasser', prefix: 'DG', size: [34, 58], file: () => 'degasser.png', type: 'Degassing' },
  rmt: { label: 'Tangki mentah', prefix: 'RMT', size: [32, 48], file: tank, type: 'Raw Milk Tank' },
  thermizer: { label: 'Thermizer', prefix: 'TH', size: [76, 50], file: () => 'thermizer.png', type: 'Thermizer' },
  separator: { label: 'Separator', prefix: 'SEP', size: [50, 52], file: () => 'separator.png', type: 'Separation / Standardization' },
  sfp: { label: 'Tangki simpan', prefix: 'SFP', size: [30, 45], file: tank, type: 'SFP Storage Tank' },
  premix: { label: 'Tangki premix', prefix: 'PRX', size: [36, 54], file: tank, type: 'Premix Tank' },
  mix: { label: 'Tangki mixing', prefix: 'MIX', size: [32, 48], file: tank, type: 'Mixing Tank' },
  cream: { label: 'Tangki cream', prefix: 'CRT', size: [30, 45], file: tank, type: 'Cream Tank' },
  sterilizer: { label: 'Sterilizer', prefix: 'ST', size: [104, 72], file: () => 'sterilizer.png', type: 'Sterilizer' },
  aseptic: { label: 'Aseptic tank', prefix: 'AT', size: [36, 55], file: (l) => tankFile('aseptic', l), type: 'Aseptic Tank' },
  filler: { label: 'Filling line', prefix: 'FL', size: [92, 58], file: () => 'filler.png', type: 'Filling Line' },
  header: { label: 'Header pipa', prefix: 'HDR', size: [26, 26], file: () => null, type: 'Logical Routing Header' },
}

export const PALETTE_ORDER: EquipKind[] = [
  'bay',
  'degasser',
  'rmt',
  'thermizer',
  'separator',
  'sfp',
  'premix',
  'mix',
  'cream',
  'sterilizer',
  'aseptic',
  'filler',
  'header',
]

export const PIPE_LABEL: Record<PipeKind, string> = { susu: 'Susu', cream: 'Cream', premix: 'Premix', campuran: 'Campuran' }

export const DND_TYPE = 'application/x-lactiq-kind'
