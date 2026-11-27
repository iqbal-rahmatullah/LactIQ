import type { Schedule, Trip } from '@/lib/api'
import { shortSku } from '@/features/rencana/schedule'
import { jamWib } from '@/lib/format'
import type { Machine } from '@/types/domain'

export interface Running {
  kode: string
  path: string
  cairan: string
  nama: string
  mulai: string
  selesai: string
  progress: number
  machines: string[]
}

export interface Live {
  machines: Record<string, Partial<Machine>>
  running: Running[]
  /** Stok susu siap gabungan (perkiraan dari kurva jadwal), null kalau belum ada jadwal. */
  stockL: number | null
}

export const UNTRACKED = 'Belum dipantau: LactIQ belum mencatat isi per tangki atau status mesin ini'
const BLANK: Partial<Machine> = {
  status: 'diam',
  level: undefined,
  volumeL: undefined,
  content: undefined,
  orderId: undefined,
  progress: undefined,
  liquid: undefined,
}

/**
 * Status mesin pada jam `nowIso`: jalur produksi dari jadwal berlaku, bay & degasser dari truk.
 * Mesin hulu lain belum punya catatan di LactIQ, jadi ditampilkan "belum dipantau", bukan angka karangan.
 */
export function liveState(s: Schedule | null, trips: Trip[], ids: string[], nowIso: string): Live {
  const t = Date.parse(nowIso)
  const machines: Record<string, Partial<Machine>> = Object.fromEntries(ids.map((id) => [id, { ...BLANK, reading: UNTRACKED }]))
  const running: Running[] = []

  for (const bay of ids.filter((id) => id.startsWith('UB-') || id.startsWith('DG-'))) machines[bay] = { ...BLANK, reading: 'Kosong' }
  for (const trip of trips.filter((x) => x.status === 'bongkar')) {
    const reading = `${trip.delivery_id} · ${trip.farm_id} bongkar`
    if (trip.bay_id && machines[trip.bay_id]) machines[trip.bay_id] = { ...BLANK, status: 'jalan', reading }
    if (trip.degassing_id && machines[trip.degassing_id]) machines[trip.degassing_id] = { ...BLANK, status: 'jalan', reading }
  }

  let stockL: number | null = null
  if (s) {
    const at = (iso: string) => Date.parse(iso)
    const point = [...s.kurva].reverse().find((p) => at(p.jam) <= t)
    stockL = point ? Math.max(0, point.siap_l - point.pakai_l) : null
    for (const p of s.jalur) {
      const chain = [p.sterilizer, p.aseptic_tank, ...p.fillers]
      const camps = s.kampanye.filter((c) => c.path_id === p.path_id)
      const cur = camps.find((c) => at(c.mulai) <= t && t < at(c.selesai))
      const cip = camps.find((c) => at(c.selesai) <= t && t < at(c.cip_selesai))
      const next = camps.find((c) => at(c.mulai) > t)
      if (cur) {
        const nama = s.nama_cairan[cur.cairan] ?? cur.cairan
        const progress = (t - at(cur.mulai)) / (at(cur.selesai) - at(cur.mulai))
        const base = { ...BLANK, status: 'jalan' as const, orderId: cur.kode, progress, liquid: cur.cairan, label: cur.kode }
        machines[p.sterilizer] = { ...base, reading: `${cur.kode} · ${nama} · selesai ${jamWib(cur.selesai)}` }
        machines[p.aseptic_tank] = { ...base, content: nama, reading: `${cur.kode} · CIP mulai ${jamWib(cur.selesai)}` }
        for (const f of p.fillers) {
          const slot = cur.slots.find((x) => x.filler === f && at(x.mulai) <= t && t < at(x.selesai))
          const reading = !slot
            ? `Tidak dipakai di ${cur.kode}`
            : slot.jenis === 'isi'
              ? `${slot.sku_id} s.d. ${jamWib(slot.selesai)}`
              : `${slot.jenis === 'ganti' ? 'Ganti produk' : 'Langkah awal'} s.d. ${jamWib(slot.selesai)}`
          machines[f] = {
            ...base,
            status: slot?.jenis === 'isi' ? 'jalan' : slot ? 'menunggu' : 'diam',
            label: slot?.sku_id ? shortSku(slot.sku_id) : undefined,
            reading,
          }
        }
        running.push({
          kode: cur.kode,
          path: p.path_id,
          cairan: cur.cairan,
          nama,
          mulai: cur.mulai,
          selesai: cur.selesai,
          progress,
          machines: ['SFP', ...chain],
        })
      } else {
        const reading = cip
          ? `CIP s.d. ${jamWib(cip.cip_selesai)}`
          : next
            ? `Kampanye berikutnya ${next.kode} jam ${jamWib(next.mulai)}`
            : 'Tidak ada kampanye lagi minggu ini'
        for (const id of chain) machines[id] = { ...BLANK, status: cip ? 'cip' : 'diam', reading }
      }
    }
  }
  return { machines, running, stockL }
}
