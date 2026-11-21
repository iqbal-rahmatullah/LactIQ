import { useShallow } from 'zustand/react/shallow'
import { Container, Droplets, FlaskConical, Milk } from 'lucide-react'
import { Card, CardTitle, Kpi, MachineImg, Pill, Progress } from '@/components/ui/primitives'
import { tankFile } from '@/lib/machines'
import { PageHeader } from '@/components/ui/PageHeader'
import { STATUS_LABEL, STATUS_TONE } from '@/components/ui/tone'
import { liter, pct } from '@/lib/format'
import { NOW_LABEL } from '@/mocks/plant'
import { useProduction } from '@/stores/production'
import type { Machine } from '@/types/domain'

const GROUPS: { title: string; ids: string[]; kind: 'tangki' | 'aseptic' }[] = [
  { title: 'Tangki susu mentah', ids: ['RMT-01', 'RMT-02', 'RMT-03'], kind: 'tangki' },
  { title: 'Tangki simpan', ids: Array.from({ length: 15 }, (_, i) => `SFP-${String(i + 1).padStart(2, '0')}`), kind: 'tangki' },
  { title: 'Premix, mixing, dan cream', ids: ['PREMIX', 'MIX-01', 'MIX-02', 'CRT-01', 'CRT-02'], kind: 'tangki' },
  { title: 'Aseptic tank', ids: ['AT-01', 'AT-02', 'AT-03', 'AT-04', 'AT-05'], kind: 'aseptic' },
]
const ALL = GROUPS.flatMap((g) => g.ids)
const HOLDING: Record<string, [left: string, p: number]> = { 'SFP-14': ['sisa 1 j', 0.85], 'SFP-01': ['sisa 18 j', 0.25], 'SFP-06': ['sisa 20 j', 0.15] }

function TankCard({ t, kind }: { t: Machine; kind: 'tangki' | 'aseptic' }) {
  const hold = HOLDING[t.id]
  const empty = (t.level ?? 0) <= 0
  return (
    <div className="flex flex-col items-center gap-1.5 rounded-2xl bg-bg p-3 text-center transition hover:-translate-y-0.5 hover:bg-brand-soft">
      <MachineImg file={tankFile(kind, t.level)} alt="" className="h-20 w-14" />
      <span className="text-sm font-extrabold">{t.id}</span>
      <span className="text-[11px] text-muted">{empty ? 'Kosong' : t.content}</span>
      {!empty && <span className="text-xs font-bold">{t.volumeL ? liter(t.volumeL) : pct(t.level ?? 0)}</span>}
      <Pill tone={STATUS_TONE[t.status]}>{t.status === 'jalan' ? 'Dipakai' : !empty && t.status === 'diam' ? 'Siap' : STATUS_LABEL[t.status]}</Pill>
      {hold && (
        <div className="mt-1 w-full">
          <Progress value={hold[1]} color={hold[1] > 0.7 ? 'var(--color-warn-dot)' : undefined} className="h-1.5" />
          <span className={`text-[10px] font-bold ${hold[1] > 0.7 ? 'text-warn' : 'text-muted'}`}>Holding {hold[0]}</span>
        </div>
      )}
    </div>
  )
}

export function TangkiPage() {
  const machines = useProduction(useShallow((s) => ALL.map((id) => s.machines[id])))
  const byId = Object.fromEntries(machines.map((m) => [m.id, m]))
  const sfp = machines.filter((m) => m.kind === 'sfp')
  const totalL = sfp.reduce((a, m) => a + (m.volumeL ?? 0), 0)
  return (
    <div className="flex flex-col gap-5">
      <PageHeader title="Tangki" sub={`Isi semua tangki · ${NOW_LABEL}`} />
      <div className="grid grid-cols-2 gap-3 sm:gap-4 xl:grid-cols-4">
        <Kpi icon={Milk} label="Susu di tangki simpan" value={liter(totalL)} sub="15 tangki × 30.000 L" />
        <Kpi icon={Container} label="Tangki berisi" value={`${sfp.filter((m) => (m.level ?? 0) > 0).length} / 15`} sub="4 kosong & siap" tone="ok" />
        <Kpi icon={Droplets} label="Sedang CIP" value={`${sfp.filter((m) => m.status === 'cip').length}`} sub="SFP-04, SFP-10" tone="idle" />
        <Kpi icon={FlaskConical} label="Holding hampir habis" value="1" sub="SFP-14 · sisa 1 jam" tone="warn" emphasize />
      </div>
      {GROUPS.map((g) => (
        <Card key={g.title}>
          <CardTitle title={g.title} />
          <div className="grid grid-cols-3 gap-2.5 sm:grid-cols-5 lg:grid-cols-8">
            {g.ids.map((id) => (
              <TankCard key={id} t={byId[id]} kind={g.kind} />
            ))}
          </div>
        </Card>
      ))}
    </div>
  )
}
