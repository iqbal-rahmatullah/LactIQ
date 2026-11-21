import type { MachineStatus } from '@/types/domain'

export type Tone = 'ok' | 'warn' | 'danger' | 'idle' | 'brand' | 'lab' | 'violet'

export const TONE: Record<Tone, { fg: string; bg: string; dot: string; ring: string }> = {
  ok: { fg: 'text-ok', bg: 'bg-ok-soft', dot: 'bg-ok-dot', ring: 'ring-ok/30' },
  warn: { fg: 'text-warn', bg: 'bg-warn-soft', dot: 'bg-warn-dot', ring: 'ring-warn-dot/40' },
  danger: { fg: 'text-danger', bg: 'bg-danger-soft', dot: 'bg-danger', ring: 'ring-danger/40' },
  idle: { fg: 'text-idle', bg: 'bg-idle-soft', dot: 'bg-slate-400', ring: 'ring-slate-300' },
  brand: { fg: 'text-brand', bg: 'bg-brand-soft', dot: 'bg-brand', ring: 'ring-brand/30' },
  lab: { fg: 'text-lab', bg: 'bg-lab-soft', dot: 'bg-lab', ring: 'ring-lab/30' },
  violet: { fg: 'text-violet', bg: 'bg-violet-soft', dot: 'bg-violet', ring: 'ring-violet/30' },
}

export const STATUS_TONE: Record<MachineStatus, Tone> = {
  jalan: 'ok',
  diam: 'idle',
  cip: 'idle',
  berhenti: 'danger',
  menunggu: 'warn',
}

export const STATUS_LABEL: Record<MachineStatus, string> = {
  jalan: 'Jalan',
  diam: 'Diam',
  cip: 'CIP',
  berhenti: 'Berhenti',
  menunggu: 'Menunggu',
}
