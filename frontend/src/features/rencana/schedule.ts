import type { Campaign, Schedule } from '@/lib/api'
import { num } from '@/lib/format'
import { SKUS } from '@/mocks/assets'
import type { GanttGroup, GanttRow } from '@/types/domain'

const COLOR = Object.fromEntries(SKUS.map((s) => [s.id, s.color]))
export const CIP_COLOR = 'var(--color-idle)'
export const liquidColor = (cairan: string) => COLOR[cairan] ?? 'var(--color-brand)'

const HOUR = 3_600_000
/** Jam sejak awal minggu jadwal (Minggu 06.00). */
export const hourOf = (s: Pick<Schedule, 'mulai'>, iso: string) => (Date.parse(iso) - Date.parse(s.mulai)) / HOUR

const dayFmt = new Intl.DateTimeFormat('id-ID', { timeZone: 'Asia/Jakarta', weekday: 'short' })
const timeFmt = new Intl.DateTimeFormat('id-ID', { timeZone: 'Asia/Jakarta', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' })

/** Label sumbu waktu: nama hari di awal hari produksi (06.00), selain itu jam saja. */
export const clockAt = (s: Pick<Schedule, 'mulai'>, h: number, withDay = false) => {
  const d = new Date(Date.parse(s.mulai) + h * HOUR)
  const t = timeFmt.format(d)
  return withDay || h % 24 === 0 ? `${dayFmt.format(d)} ${t}` : t
}

/** Kampanye → Gantt per jalur: baris sterilizer/aseptic tank lalu satu baris per filler. */
export function toGantt(s: Schedule, short: (sku: string) => string): GanttGroup[] {
  return s.jalur.map((p) => {
    const camps = s.kampanye.filter((c) => c.path_id === p.path_id)
    const chain: GanttRow = {
      id: `${p.path_id}-st`,
      label: `${p.sterilizer} · ${p.aseptic_tank}`,
      blocks: camps.flatMap((c) => [
        {
          start: hourOf(s, c.mulai),
          end: hourOf(s, c.selesai),
          color: liquidColor(c.cairan),
          label: `${c.kode} · ${s.nama_cairan[c.cairan] ?? c.cairan}`,
        },
        { start: hourOf(s, c.selesai), end: hourOf(s, c.cip_selesai), color: CIP_COLOR, label: 'CIP', variant: 'cip' as const },
      ]),
    }
    const fillers: GanttRow[] = p.fillers.map((f) => ({
      id: f,
      label: f,
      blocks: camps.flatMap((c) =>
        c.slots
          .filter((x) => x.filler === f)
          .map((x) => ({
            start: hourOf(s, x.mulai),
            end: hourOf(s, x.selesai),
            color: liquidColor(c.cairan),
            label: x.jenis === 'isi' ? short(x.sku_id ?? '') : x.jenis === 'ganti' ? 'Ganti' : 'Siap',
            variant: x.jenis === 'isi' ? undefined : ('prep' as const),
          })),
      ),
    }))
    return { title: `${p.path_id} · ${p.sterilizer} → ${p.aseptic_tank} → ${p.fillers.join(' / ')}`, img: 'sterilizer.png', rows: [chain, ...fillers] }
  })
}

/** "UHT-ST-200-EXP" → "ST 200 EXP" supaya muat di blok kecil (nama lengkap ada di detail). */
export const shortSku = (sku: string) => sku.split('-').slice(1).join(' ')

export const campaignsOf = (s: Schedule, path: string): Campaign[] => s.kampanye.filter((c) => c.path_id === path)

/** 1234567 → "1,2 jt L", 820000 → "820 rb L" supaya sumbu grafik tetap pendek. */
export const liters = (v: number) =>
  Math.abs(v) >= 1e6 ? `${(v / 1e6).toFixed(1).replace('.', ',')} jt L` : Math.abs(v) >= 1000 ? `${num(v / 1000)} rb L` : `${num(v)} L`
