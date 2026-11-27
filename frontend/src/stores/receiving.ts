import { create } from 'zustand'
import { TRUCKS_TODAY } from '@/mocks/trucks'
import type { Truck } from '@/types/domain'

/** Truk dummy untuk halaman yang belum tersambung API (Beranda, dialog usulan). Penerimaan memakai API. */
interface ReceivingState {
  trucks: Truck[]
  addTrucks: (trucks: Truck[]) => void
}

export const useReceiving = create<ReceivingState>()((set) => ({
  trucks: TRUCKS_TODAY,
  addTrucks: (list) => set((s) => ({ trucks: [...s.trucks, ...list.filter((t) => !s.trucks.some((x) => x.id === t.id))] })),
}))
