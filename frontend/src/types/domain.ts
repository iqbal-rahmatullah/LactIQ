/** Ditulis tangan untuk data dummy; nanti diganti tipe hasil generate OpenAPI. */

export type MachineKind = 'bay' | 'degasser' | 'rmt' | 'thermizer' | 'separator' | 'sfp' | 'premix' | 'mix' | 'cream' | 'sterilizer' | 'aseptic' | 'filler'

export type MachineStatus = 'jalan' | 'diam' | 'cip' | 'berhenti' | 'menunggu'

export interface Machine {
  id: string
  kind: MachineKind
  name: string
  status: MachineStatus
  /** Isi tangki 0–1 (hanya untuk tangki). */
  level?: number
  content?: string
  volumeL?: number
  /** Kode kampanye yang sedang jalan di mesin ini. */
  orderId?: string
  reading?: string
  /** Teks pendek di bawah gambar mesin di peta (detail lengkap di `reading`). */
  label?: string
  progress?: number
  /** ID cairan kampanye berjalan (warna). */
  liquid?: string
}

export type PipeKind = 'susu' | 'cream' | 'premix' | 'campuran'

export interface Pipe {
  id: string
  from: string
  to: string
  kind: PipeKind
  flowing: boolean
  name: string
}

export type OrderStatus = 'terjadwal' | 'berjalan' | 'selesai' | 'berisiko'

export interface Order {
  id: string
  sku: string
  qtyPack: number
  priority: 1 | 2 | 3
  fillers: string[]
  route: string[]
  due: string
  start: string
  end: string
  status: OrderStatus
  progress: number
  color: string
}

export type TruckStatus = 'terjadwal' | 'perjalanan' | 'datang' | 'lab' | 'bongkar' | 'selesai' | 'ditolak' | 'telat'

export interface Truck {
  id: string
  farm: string
  volumeL: number
  scheduledAt: string
  eta: string
  etaSpreadMin: number
  status: TruckStatus
  bay?: string
  targetTank: string
  /** Posisi di jalan 0–1 untuk truk yang sedang dalam perjalanan. */
  roadProgress?: number
  arrivedAt?: string
  labInAt?: string
  labResult?: 'lolos' | 'tidak'
  labReason?: string
  doneAt?: string
}

export interface GanttBlock {
  start: number
  end: number
  label?: string
  color: string
  /** order = biasa, new = berubah di usulan, ghost = rencana lama, down = berhenti, cip = pembersihan, prep = langkah awal / ganti produk */
  variant?: 'order' | 'new' | 'ghost' | 'down' | 'cip' | 'truck' | 'prep'
}

export interface GanttRow {
  id: string
  label: string
  img?: string
  muted?: boolean
  blocks: GanttBlock[]
}

export interface GanttGroup {
  title: string
  img: string
  rows: GanttRow[]
}

export type EventKind = 'downtime' | 'truk' | 'lab' | 'jadwal'

export interface PlantEvent {
  id: string
  time: string
  text: string
  kind: EventKind
  tone: 'danger' | 'warn' | 'ok' | 'info'
}
