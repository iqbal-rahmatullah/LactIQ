import { create } from 'zustand'
import { CALENDAR, TRUCKS_TODAY, type CalendarTrip } from '@/mocks/trucks'
import type { Truck } from '@/types/domain'

interface ReceivingState {
  trucks: Truck[]
  calendar: CalendarTrip[]
  datang: (id: string, time: string, weightKg: number) => void
  masukLab: (id: string, time: string) => void
  hasilLab: (id: string, result: 'lolos' | 'tidak', reason: string) => void
  editTrip: (id: string, time: string, volumeL: number, reason: string) => void
  addTrucks: (trucks: Truck[]) => void
}

const patch = (list: Truck[], id: string, p: Partial<Truck>) => list.map((t) => (t.id === id ? { ...t, ...p } : t))

const freeBay = (trucks: Truck[]) =>
  ['UB-01', 'UB-02', 'UB-03', 'UB-04'].find((b) => !trucks.some((t) => t.bay === b && ['datang', 'lab', 'bongkar'].includes(t.status))) ?? 'UB-04'

export const useReceiving = create<ReceivingState>()((set) => ({
  trucks: TRUCKS_TODAY,
  calendar: CALENDAR,
  datang: (id, time) => set((s) => ({ trucks: patch(s.trucks, id, { status: 'datang', arrivedAt: time, bay: freeBay(s.trucks), roadProgress: undefined }) })),
  masukLab: (id, time) => set((s) => ({ trucks: patch(s.trucks, id, { status: 'lab', labInAt: time }) })),
  hasilLab: (id, result, reason) =>
    set((s) => ({
      trucks: patch(s.trucks, id, {
        status: result === 'lolos' ? 'bongkar' : 'ditolak',
        labResult: result,
        labReason: reason || undefined,
      }),
    })),
  editTrip: (id, time, volumeL, reason) => set((s) => ({ calendar: s.calendar.map((c) => (c.id === id ? { ...c, time, volumeL, edited: reason } : c)) })),
  addTrucks: (list) => set((s) => ({ trucks: [...s.trucks, ...list.filter((t) => !s.trucks.some((x) => x.id === t.id))] })),
}))
