import { Pill } from '@/components/ui/primitives'
import type { Tone } from '@/components/ui/tone'
import type { TruckStatus } from '@/types/domain'

const TRUCK_STATUS: Record<TruckStatus, [label: string, tone: Tone]> = {
  terjadwal: ['Terjadwal', 'idle'],
  perjalanan: ['Dalam perjalanan', 'brand'],
  datang: ['Datang', 'violet'],
  lab: ['Di lab', 'lab'],
  bongkar: ['Bongkar', 'brand'],
  selesai: ['Selesai', 'ok'],
  ditolak: ['Tidak lolos lab', 'danger'],
  telat: ['Telat', 'warn'],
}

export function TruckStatusPill({ status, overdue = 0 }: { status: TruckStatus; overdue?: number }) {
  if (overdue) return <Pill tone="danger">Telat · lewat ETA {overdue} mnt</Pill>
  const [label, tone] = TRUCK_STATUS[status]
  return <Pill tone={tone}>{label}</Pill>
}
