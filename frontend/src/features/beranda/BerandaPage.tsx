import { useNavigate } from 'react-router'
import { useShallow } from 'zustand/react/shallow'
import { CircleCheck, Droplets, Factory, FlaskConical, Gauge, Power, Radio, Target, Thermometer, Truck } from 'lucide-react'
import { Card, CardTitle, Dot, Kpi, MachineImg, Pill, Progress } from '@/components/ui/primitives'
import { tankFile } from '@/lib/machines'
import { PageHeader } from '@/components/ui/PageHeader'
import { STATUS_LABEL, STATUS_TONE } from '@/components/ui/tone'
import { PlantDiagram } from '@/features/plant/PlantDiagram'
import { TruckStatusPill } from '@/features/penerimaan/truckStatus'
import { overdueMin } from '@/features/penerimaan/truckSteps'
import { liter, num } from '@/lib/format'
import { EVENTS, WEEK_PROGRESS } from '@/mocks/reports'
import { NOW_LABEL } from '@/mocks/plant'
import { ORDER_BY_ID } from '@/mocks/orders'
import { useProduction } from '@/stores/production'
import { useReceiving } from '@/stores/receiving'

const FILLERS = Array.from({ length: 10 }, (_, i) => `FL-${String(i + 1).padStart(2, '0')}`)
const TANKS = Array.from({ length: 15 }, (_, i) => `SFP-${String(i + 1).padStart(2, '0')}`)
const UTIL = [0.88, 0.86, 0.7, 0.9, 0.82, 0.85, 0.91, 0.8, 0.74, 0.87]
const EVENT_ICON = { downtime: Power, truk: Truck, kerak: Thermometer, lab: FlaskConical, jadwal: CircleCheck }

export function BerandaPage() {
  const navigate = useNavigate()
  const select = useProduction((s) => s.select)
  const fillers = useProduction(useShallow((s) => FILLERS.map((id) => s.machines[id])))
  const tanks = useProduction(useShallow((s) => TANKS.map((id) => s.machines[id])))
  const trucks = useReceiving((s) => s.trucks)
  const running = fillers.filter((f) => f.status === 'jalan').length
  const stopped = fillers.filter((f) => f.status === 'berhenti').length

  return (
    <div className="flex flex-col gap-5 lg:gap-6">
      <PageHeader
        title="Beranda"
        sub={`Ringkasan pabrik · Minggu 9–15 Nov 2026 · ${NOW_LABEL}`}
        actions={
          <Pill tone="idle" icon={Radio}>
            Diperbarui tiap menit
          </Pill>
        }
      />

      <div className="grid grid-cols-2 gap-3 sm:gap-4 xl:grid-cols-4">
        <Kpi icon={Target} label="Plan minggu ini" value="54%" sub="220.000 dari 412.000 pack · sesuai jalur" tone="ok" />
        <Kpi icon={Gauge} label="Utilisasi filler 7 hari" value="84%" sub="Target 90–95%" tone="warn" />
        <Kpi icon={CircleCheck} label="Order tepat waktu" value="23 / 24" sub="1 dibawa ke blok berikutnya" />
        <Kpi icon={Power} label="Downtime minggu ini" value="3 j 05 m" sub="2 kejadian · lem drop, pipa bocor" tone="danger" />
      </div>

      <div className="grid gap-5 xl:grid-cols-[1fr_360px]">
        <Card>
          <CardTitle
            icon={Factory}
            title="Produksi sekarang · seluruh pabrik"
            sub="Dari truk datang sampai filler. Klik mesin untuk detail di halaman Produksi."
            right={
              <div className="flex flex-wrap gap-1.5">
                <Pill tone="ok">{running} filler jalan</Pill>
                {stopped > 0 && <Pill tone="danger">{stopped} berhenti</Pill>}
              </div>
            }
          />
          <div
            onClick={(e) => {
              if ((e.target as HTMLElement).closest('.react-flow__node, .react-flow__edge')) navigate('/produksi')
            }}
          >
            <PlantDiagram />
          </div>
        </Card>

        <Card>
          <CardTitle icon={Truck} title="Truk hari ini" sub="Rab 11 Nov" />
          <ul className="flex flex-col gap-2.5">
            {trucks.map((t) => (
              <li key={t.id} className="flex items-center gap-3 rounded-2xl bg-bg p-3">
                <MachineImg file="truk.png" alt="" className="h-7 w-[72px] shrink-0" />
                <div className="min-w-0 flex-1">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-sm font-extrabold">
                      {t.id} · {t.farm}
                    </span>
                    <TruckStatusPill status={t.status} overdue={overdueMin(t)} />
                  </div>
                  <p className="mt-0.5 truncate text-xs text-muted">
                    {t.status === 'selesai' && `Bongkar selesai ${t.doneAt} → ${t.targetTank}`}
                    {t.status === 'lab' && `Di lab sejak ${t.labInAt} · ${liter(t.volumeL)}`}
                    {t.status === 'perjalanan' && `ETA ${t.eta} ± ${t.etaSpreadMin} mnt · ${liter(t.volumeL)}`}
                    {t.status === 'terjadwal' && `Jadwal ${t.scheduledAt} · ETA ${t.eta} ± ${t.etaSpreadMin} mnt`}
                    {['datang', 'bongkar'].includes(t.status) && `Bay ${t.bay} · ${liter(t.volumeL)}`}
                    {t.status === 'ditolak' && `Tidak lolos lab${t.labReason ? ` · ${t.labReason}` : ''}`}
                  </p>
                </div>
              </li>
            ))}
          </ul>
          <button
            type="button"
            onClick={() => navigate('/penerimaan')}
            className="mt-3 w-full cursor-pointer rounded-full bg-brand-soft py-2.5 text-sm font-bold text-brand hover:bg-brand/15"
          >
            Buka Penerimaan
          </button>
        </Card>
      </div>

      <div className="grid gap-5 xl:grid-cols-[1fr_420px]">
        <Card>
          <CardTitle
            icon={Droplets}
            title="15 tangki simpan"
            sub={`${tanks.filter((t) => (t.level ?? 0) > 0).length} berisi · ${tanks.filter((t) => t.status === 'cip').length} CIP`}
          />
          <div className="grid grid-cols-3 gap-2.5 sm:grid-cols-5">
            {tanks.map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => {
                  select(t.id)
                  navigate('/produksi')
                }}
                className="flex cursor-pointer flex-col items-center gap-1 rounded-2xl bg-bg p-3 text-center transition hover:-translate-y-0.5 hover:bg-brand-soft"
              >
                <MachineImg file={tankFile('tangki', t.level)} alt="" className="h-16 w-11" />
                <span className="text-sm font-extrabold">{t.id}</span>
                <span className="text-[11px] text-muted">{t.content}</span>
                <span className="text-xs font-bold">{liter(t.volumeL ?? 0)}</span>
                <Pill tone={STATUS_TONE[t.status]}>
                  {t.id === 'SFP-14'
                    ? 'Holding 5 j'
                    : (t.level ?? 0) > 0 && t.status === 'diam'
                      ? 'Siap'
                      : t.status === 'jalan'
                        ? 'Dipakai'
                        : STATUS_LABEL[t.status]}
                </Pill>
              </button>
            ))}
          </div>
        </Card>

        <Card>
          <CardTitle icon={Gauge} title="10 filler sekarang" sub="Bar = utilisasi 7 hari · hijau ≥ 90%" />
          <ul className="flex flex-col gap-2">
            {fillers.map((f, i) => {
              const o = f.orderId ? ORDER_BY_ID[f.orderId] : undefined
              return (
                <li key={f.id} className="grid grid-cols-[40px_52px_1fr_auto] items-center gap-2">
                  <MachineImg file="filler.png" alt="" className="h-6 w-10" />
                  <span className="text-[13px] font-extrabold">{f.id}</span>
                  <span className="truncate text-xs text-muted">{f.status === 'menunggu' ? f.reading : o ? `${o.sku} · ${o.id}` : '—'}</span>
                  <Pill tone={STATUS_TONE[f.status]}>{STATUS_LABEL[f.status]}</Pill>
                  <span className="col-span-3 col-start-2">
                    <Progress value={UTIL[i]} color={UTIL[i] >= 0.9 ? 'var(--color-ok)' : 'var(--color-warn-dot)'} className="h-1.5" />
                  </span>
                  <span className="text-right text-[11px] font-bold text-muted">{Math.round(UTIL[i] * 100)}%</span>
                </li>
              )
            })}
          </ul>
        </Card>
      </div>

      <div className="grid gap-5 xl:grid-cols-[1fr_420px]">
        <Card>
          <CardTitle icon={Target} title="Progres plan mingguan per SKU" />
          <ul className="flex flex-col gap-3.5">
            {WEEK_PROGRESS.map((w) => (
              <li key={w.sku} className="grid gap-1.5 sm:grid-cols-[200px_1fr_190px] sm:items-center sm:gap-4">
                <span className="text-sm font-bold">{w.sku}</span>
                <Progress value={w.done / w.target} className="h-3" />
                <span className="text-xs font-semibold text-muted">
                  {num(w.done)} / {num(w.target)}
                  {w.note && <span className="block text-warn">{w.note}</span>}
                </span>
              </li>
            ))}
          </ul>
        </Card>
        <Card>
          <CardTitle icon={CircleCheck} title="Kejadian minggu ini" />
          <ul className="flex flex-col gap-2">
            {EVENTS.map((e) => {
              const Icon = EVENT_ICON[e.kind]
              return (
                <li key={e.id} className={`flex items-start gap-3 rounded-2xl p-3 ${e.id === 'e1' ? 'bg-danger-soft' : 'bg-bg'}`}>
                  <Icon className={`mt-0.5 size-4 shrink-0 ${e.tone === 'danger' ? 'text-danger' : e.tone === 'warn' ? 'text-warn' : 'text-ok'}`} aria-hidden />
                  <span className="w-[74px] shrink-0 text-xs font-extrabold">{e.time}</span>
                  <span className="text-xs">{e.text}</span>
                  {e.id === 'e1' && <Dot tone="danger" pulse className="mt-1 ml-auto" />}
                </li>
              )
            })}
          </ul>
        </Card>
      </div>
    </div>
  )
}
