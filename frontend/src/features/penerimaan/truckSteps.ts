import type { Step } from '@/components/ui/Stepper'
import { NOW_TIME } from '@/mocks/plant'
import type { Truck } from '@/types/domain'

export function truckSteps(t: Truck): Step[] {
  const order = ['terjadwal', 'perjalanan', 'datang', 'lab', 'bongkar', 'selesai']
  const idx = order.indexOf(t.status === 'telat' ? 'perjalanan' : t.status === 'ditolak' ? 'lab' : t.status)
  const st = (i: number) => (i < idx ? 'done' : i === idx ? 'active' : 'todo') as Step['state']
  return [
    { label: 'Terjadwal', time: t.scheduledAt, state: st(0) },
    { label: 'Perjalanan', time: `ETA ${t.eta}`, state: st(1) },
    { label: 'Datang', time: t.arrivedAt, state: st(2) },
    { label: 'Masuk lab', time: t.labInAt, state: st(3) },
    {
      label: 'Hasil lab',
      time: t.status === 'ditolak' ? 'Tidak lolos' : t.labResult === 'lolos' ? 'Lolos' : undefined,
      state: t.status === 'ditolak' ? 'fail' : idx > 3 ? 'done' : 'todo',
    },
    { label: 'Bongkar', time: t.doneAt, state: t.status === 'selesai' ? 'done' : t.status === 'bongkar' ? 'active' : 'todo' },
  ]
}

const toMin = (hhmm: string) => {
  const [h, m] = hhmm.split('.').map(Number)
  return h * 60 + m
}

/** Menit lewat ETA untuk truk yang belum datang (0 kalau masih dalam rentang ETA ± sebaran). */
export function overdueMin(t: Truck, now = NOW_TIME) {
  if (!['perjalanan', 'terjadwal', 'telat'].includes(t.status)) return 0
  const past = toMin(now) - toMin(t.eta)
  return past > t.etaSpreadMin ? past : 0
}

/** Menit telat dari jadwal kalau truk dicatat datang sekarang. */
export const lateVsSchedule = (t: Truck, now = NOW_TIME) => Math.max(0, toMin(now) - toMin(t.scheduledAt))
