import { jam } from '@/lib/format'
import { ORDER_BY_ID, ORDERS } from '@/mocks/orders'
import type { Order, Truck } from '@/types/domain'

/**
 * Hitungan dummy dampak truk telat / lab gagal untuk dialog usulan. Nanti dari solver backend.
 * ponytail: satu truk dianggap memasok satu order (lewat tangki tujuannya).
 */

const NOW_H = 10.5
/** Stok di tangki tujuan menutup 45 menit pertama keterlambatan. */
export const BUFFER_H = 0.75

export const toH = (s: string) => {
  const [h, m] = s.split('.').map(Number)
  return h + m / 60
}
/** Batas order hari ini (Rab) dalam jam; null kalau batasnya hari lain. */
export const dueHour = (o: Order) => (o.due.startsWith('Rab') ? toH(o.due.split(' ')[1]) : null)
export const orderForTruck = (t: Truck) => ORDERS.find((o) => o.route.includes(t.targetTank)) ?? ORDER_BY_ID['ORD-06']

export function lateImpact(t: Truck, lateMin: number) {
  const order = orderForTruck(t)
  const sched = toH(t.scheduledAt)
  const eta = sched + lateMin / 60
  const shift = Math.max(0, lateMin / 60 - BUFFER_H)
  const end = toH(order.end)
  const newEnd = end + shift
  const due = dueHour(order)
  return { order, sched, eta, shift, end, newEnd, due, late: due !== null && newEnd > due }
}

export interface LabOption {
  id: 'A' | 'B' | 'C'
  title: string
  detail: string
  endH: number
  packs: number
  ok: boolean
  trucks: Truck[]
}

export function labOptions(t: Truck) {
  const order = orderForTruck(t)
  const end = toH(order.end)
  const due = dueHour(order)
  const ok = (h: number) => due === null || h <= due
  const packL = order.sku.includes('200 ml') ? 0.2 : 1
  const fresh = (id: string, farm: string, volumeL: number, etaH: number): Truck => ({
    id,
    farm,
    volumeL,
    scheduledAt: jam(etaH),
    eta: jam(etaH),
    etaSpreadMin: 10,
    status: 'perjalanan',
    targetTank: t.targetTank,
    roadProgress: 0.05,
  })
  const cut = Math.min(order.qtyPack, Math.round(t.volumeL / packL))
  const options: LabOption[] = [
    {
      id: 'A',
      title: 'Truk pengganti',
      detail: `T-05 · Farm 2 · ${t.volumeL.toLocaleString('id-ID')} L, tiba ${jam(NOW_H + 2)}`,
      endH: end + 1.5,
      packs: order.qtyPack,
      ok: ok(end + 1.5),
      trucks: [fresh('T-05', 'Farm 2', t.volumeL, NOW_H + 2)],
    },
    {
      id: 'B',
      title: '2 truk kecil',
      detail: `Farm 4 + Farm 5 · 2 × ${(t.volumeL / 2).toLocaleString('id-ID')} L, tiba ${jam(NOW_H + 1.5)} · biaya angkut 2 trip`,
      endH: end + 1,
      packs: order.qtyPack,
      ok: ok(end + 1),
      trucks: [fresh('T-06', 'Farm 4', t.volumeL / 2, NOW_H + 1.5), fresh('T-07', 'Farm 5', t.volumeL / 2, NOW_H + 1.5)],
    },
    {
      id: 'C',
      title: `Kurangi ${order.id}`,
      detail: `Jadi ${(order.qtyPack - cut).toLocaleString('id-ID')} pack; ${cut.toLocaleString('id-ID')} pack dibawa ke blok berikutnya`,
      endH: end,
      packs: order.qtyPack - cut,
      ok: true,
      trucks: [],
    },
  ]
  const recommended = options.find((o) => o.trucks.length && o.ok)?.id ?? 'C'
  return { order, shortL: t.volumeL, options, recommended }
}
