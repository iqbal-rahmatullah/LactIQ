import { create } from 'zustand'
import type { Live, Running } from '@/features/produksi/live'
import type { ScheduleProposal } from '@/lib/api'
import { MACHINES, PIPES } from '@/mocks/plant'
import type { Machine, MachineStatus, Pipe } from '@/types/domain'

export interface Downtime {
  start: string
  estimate: string
  reason: string
  /** Id catatan downtime di backend (`/api/schedule/downtime/{id}/selesai`). */
  apiId?: number
}

/** Usulan jadwal dari engine CP-SAT (mesin/pipa berhenti, truk telat/lebih awal, susu kurang, susun dari
 * Neraca). Terbuka sebagai dialog di mana pun kejadiannya dilaporkan. */
export type Proposal = { kind: 'jadwal'; title: string; reason: string; data: ScheduleProposal }

interface ProductionState {
  machines: Record<string, Machine>
  pipes: Record<string, Pipe>
  pipeDown: Record<string, Downtime>
  downtimes: Record<string, Downtime>
  selectedId: string | null
  /** Kode kampanye yang dilacak di peta. */
  orderFilter: string | null
  running: Running[]
  stockL: number | null
  proposal: Proposal | null
  proposalOpen: boolean
  select: (id: string | null) => void
  setOrderFilter: (orderId: string | null) => void
  /** Tandai berhenti (status di peta). Usulan jadwalnya dibuka lewat `propose` setelah engine selesai.
   * isPipe untuk pipa yang hanya ada di editor (mis. pipa header). */
  markDown: (id: string, d: Downtime, isPipe?: boolean) => void
  markUp: (id: string) => void
  /** Samakan status berhenti dengan downtime aktif di backend (muat ulang halaman tidak menghapusnya). */
  syncDowntimes: (active: { id: string; isPipe: boolean; d: Downtime }[]) => void
  propose: (p: Proposal) => void
  /** Terapkan status dari jadwal berlaku + truk; mesin yang ditandai berhenti tetap berhenti. */
  applyLive: (live: Live) => void
  openProposal: (open: boolean) => void
  approveProposal: () => void
  discardProposal: () => void
}

const byId = <T extends { id: string }>(items: T[]) => Object.fromEntries(items.map((i) => [i.id, i]))

export const useProduction = create<ProductionState>()((set) => ({
  machines: byId(MACHINES),
  pipes: byId(PIPES),
  pipeDown: {},
  downtimes: {},
  selectedId: null,
  orderFilter: null,
  running: [],
  stockL: null,
  proposal: null,
  proposalOpen: false,
  select: (id) => set({ selectedId: id }),
  setOrderFilter: (orderFilter) => set({ orderFilter }),
  markDown: (id, d, isPipe) =>
    set((s) => {
      if (s.pipes[id] || isPipe) return { pipeDown: { ...s.pipeDown, [id]: d } }
      const machine = s.machines[id]
      return {
        machines: machine ? { ...s.machines, [id]: { ...machine, status: 'berhenti' as MachineStatus } } : s.machines,
        downtimes: { ...s.downtimes, [id]: d },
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
  syncDowntimes: (active) =>
    set((s) => {
      const downtimes: Record<string, Downtime> = {}
      const pipeDown: Record<string, Downtime> = {}
      for (const a of active) (a.isPipe ? pipeDown : downtimes)[a.id] = a.d
      const machines = Object.fromEntries(
        Object.entries(s.machines).map(([id, m]) => [
          id,
          downtimes[id] ? { ...m, status: 'berhenti' as MachineStatus } : s.downtimes[id] ? { ...m, status: 'jalan' as MachineStatus } : m,
        ]),
      )
      return { downtimes, pipeDown, machines }
    }),
  propose: (proposal) => set({ proposal, proposalOpen: true }),
  applyLive: (live) =>
    set((s) => {
      const machines = Object.fromEntries(
        Object.entries(s.machines).map(([id, m]) => {
          const next = { ...m, ...live.machines[id] }
          return [id, s.downtimes[id] ? { ...next, status: 'berhenti' as MachineStatus } : next]
        }),
      )
      const on = (id: string) => (id === 'SFP' ? 'jalan' : machines[id]?.status)
      const pipes = Object.fromEntries(Object.entries(s.pipes).map(([id, p]) => [id, { ...p, flowing: on(p.from) === 'jalan' && on(p.to) === 'jalan' }]))
      return { machines, pipes, running: live.running, stockL: live.stockL }
    }),
  openProposal: (proposalOpen) => set({ proposalOpen }),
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
