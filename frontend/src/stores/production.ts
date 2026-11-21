import { create } from 'zustand'
import { MACHINES, PIPES } from '@/mocks/plant'
import type { Machine, MachineStatus, Pipe } from '@/types/domain'

export interface Downtime {
  start: string
  estimate: string
  reason: string
}

export type KerakStage = 'peringatan' | 'dicek' | 'ada-kerak' | 'tidak-ada' | 'selesai'

/** Mesin dengan sensor (mock: hanya ST-05) dan tahap peringatan yang masih perlu tindakan. */
export const SENSOR_MACHINE = 'ST-05'
export const SENSOR_ACTIVE: KerakStage[] = ['peringatan', 'dicek', 'ada-kerak']

/** Usulan jadwal dari satu kejadian. Terbuka sebagai dialog di mana pun kejadiannya dilaporkan. */
export type Proposal =
  | ({ kind: 'berhenti'; targetId: string; title: string } & Downtime)
  | { kind: 'truk-telat'; truckId: string; title: string; reason: string; lateMin: number }
  | { kind: 'lab-gagal'; truckId: string; title: string; reason: string }

interface ProductionState {
  machines: Record<string, Machine>
  pipes: Record<string, Pipe>
  pipeDown: Record<string, Downtime>
  downtimes: Record<string, Downtime>
  selectedId: string | null
  orderFilter: string | null
  kerak: KerakStage
  proposal: Proposal | null
  proposalOpen: boolean
  sensorOpen: boolean
  select: (id: string | null) => void
  setOrderFilter: (orderId: string | null) => void
  /** isPipe untuk pipa yang hanya ada di editor (mis. pipa header). */
  markDown: (id: string, d: Downtime, isPipe?: boolean) => void
  markUp: (id: string) => void
  setKerak: (k: KerakStage) => void
  propose: (p: Proposal) => void
  openProposal: (open: boolean) => void
  openSensor: (open: boolean) => void
  approveProposal: () => void
  discardProposal: () => void
}

const byId = <T extends { id: string }>(items: T[]) => Object.fromEntries(items.map((i) => [i.id, i]))

export const useProduction = create<ProductionState>()((set) => ({
  machines: byId(MACHINES),
  pipes: byId(PIPES),
  pipeDown: {},
  downtimes: { 'FL-09': { start: '10.05', estimate: '11.00', reason: 'Macet' } },
  selectedId: null,
  orderFilter: null,
  kerak: 'peringatan',
  proposal: null,
  proposalOpen: false,
  sensorOpen: false,
  select: (id) => set({ selectedId: id }),
  setOrderFilter: (orderFilter) => set({ orderFilter }),
  markDown: (id, d, isPipe) =>
    set((s) => {
      if (s.pipes[id] || isPipe) {
        return {
          pipeDown: { ...s.pipeDown, [id]: d },
          proposal: { kind: 'berhenti' as const, ...d, targetId: id, title: `${s.pipes[id]?.name ?? `Pipa ${id}`} berhenti ${d.start}–${d.estimate}` },
          proposalOpen: true,
        }
      }
      const machine = s.machines[id]
      return {
        machines: machine ? { ...s.machines, [id]: { ...machine, status: 'berhenti' as MachineStatus } } : s.machines,
        downtimes: { ...s.downtimes, [id]: d },
        proposal: { kind: 'berhenti' as const, ...d, targetId: id, title: `${id} berhenti ${d.start}–${d.estimate}` },
        proposalOpen: true,
      }
    }),
  markUp: (id) =>
    set((s) => {
      const { [id]: _pipe, ...pipeDown } = s.pipeDown
      const { [id]: _machine, ...downtimes } = s.downtimes
      void _pipe
      void _machine
      const machines = s.machines[id] ? { ...s.machines, [id]: { ...s.machines[id], status: 'jalan' as MachineStatus } } : s.machines
      return { pipeDown, downtimes, machines }
    }),
  setKerak: (kerak) => set({ kerak }),
  propose: (proposal) => set({ proposal, proposalOpen: true }),
  openProposal: (proposalOpen) => set({ proposalOpen }),
  openSensor: (sensorOpen) => set({ sensorOpen }),
  approveProposal: () => set({ proposal: null, proposalOpen: false }),
  discardProposal: () => set({ proposal: null, proposalOpen: false }),
}))

/** Status efektif sebuah pipa: berhenti kalau ditandai, atau kalau salah satu ujungnya berhenti. */
export function pipeState(s: Pick<ProductionState, 'pipes' | 'pipeDown' | 'machines'>, id: string) {
  const pipe = s.pipes[id]
  if (s.pipeDown[id]) return 'berhenti' as const
  const to = s.machines[pipe.to]
  if (to?.status === 'berhenti') return 'diam' as const
  return pipe.flowing ? ('jalan' as const) : ('diam' as const)
}
