import { useState } from 'react'
import { CalendarDays, CircleCheck, FlaskConical, Milk, Route, Scale, Truck as TruckIcon, Warehouse } from 'lucide-react'
import { Button, ButtonLink, Card, CardTitle, Kpi, MachineImg, Pill } from '@/components/ui/primitives'
import { PageHeader } from '@/components/ui/PageHeader'
import { Stepper } from '@/components/ui/Stepper'
import { cn } from '@/lib/cn'
import { liter, num } from '@/lib/format'
import { NOW_LABEL } from '@/mocks/plant'
import { useReceiving } from '@/stores/receiving'
import type { Truck } from '@/types/domain'
import { TruckDialog } from './TruckDialogs'
import { overdueMin, truckSteps } from './truckSteps'
import { TruckStatusPill } from './truckStatus'

type Action = 'datang' | 'lab' | 'hasil'
const actionFor = (t: Truck): [Action, string] | null => {
  if (['perjalanan', 'terjadwal', 'telat'].includes(t.status)) return ['datang', 'Datang']
  if (t.status === 'datang') return ['lab', 'Masuk lab']
  if (t.status === 'lab') return ['hasil', 'Isi hasil lab']
  return null
}

function ActionButton({ t, onOpen, size = 'sm' }: { t: Truck; onOpen: (t: Truck, k: Action) => void; size?: 'sm' | 'md' }) {
  const a = actionFor(t)
  if (!a) return null
  return (
    <Button
      size={size}
      variant={a[0] === 'datang' ? (overdueMin(t) ? 'danger' : 'primary') : 'soft'}
      icon={a[0] === 'datang' ? TruckIcon : FlaskConical}
      onClick={() => onOpen(t, a[0])}
      title={overdueMin(t) ? `Lewat ETA ${overdueMin(t)} menit. Klik saat truk tiba; jadwal disusun ulang dari jam aktual.` : undefined}
    >
      {a[1]}
    </Button>
  )
}

function Journey({ trucks, onOpen }: { trucks: Truck[]; onOpen: (t: Truck, k: Action) => void }) {
  const onRoad = trucks.filter((t) => ['perjalanan', 'telat'].includes(t.status))
  const atFarm = trucks.filter((t) => t.status === 'terjadwal')
  const inPlant = trucks.filter((t) => ['datang', 'lab', 'bongkar'].includes(t.status))
  const done = trucks.filter((t) => ['selesai', 'ditolak'].includes(t.status))
  const at = (zone: 'gate' | 'lab', t: Truck) => (zone === 'gate' ? t.status === 'datang' : t.status === 'lab')

  return (
    <Card>
      <CardTitle
        icon={Route}
        title="Alur truk hari ini"
        sub={`${trucks.length} truk · ${onRoad.length} di jalan · ${inPlant.length} di pabrik · ${done.length} selesai`}
      />
      <div className="grid gap-4 lg:grid-cols-[1.5fr_1fr]">
        <div className="relative overflow-hidden rounded-3xl bg-[#F3F6FB] p-4">
          <span className="rounded-full bg-idle px-3 py-1 text-[11px] font-extrabold text-white">DI JALAN</span>
          <div className="mt-32 flex items-center gap-3 sm:mt-28">
            <span className="flex shrink-0 flex-col items-center gap-1 text-[11px] font-extrabold text-idle">
              <Warehouse className="size-7" aria-hidden />
              Farm
            </span>
            <div className="relative h-9 flex-1 rounded-full bg-slate-500">
              <div className="absolute inset-x-4 top-1/2 h-0.5 -translate-y-1/2 bg-[repeating-linear-gradient(90deg,#fff_0_14px,transparent_14px_28px)]" />
              {onRoad.map((t) => {
                const left = `${Math.min(80, Math.max(2, (t.roadProgress ?? 0.5) * 100))}%`
                return (
                  <div key={t.id} className="absolute bottom-3 flex flex-col items-center" style={{ left }}>
                    <div
                      className={cn(
                        'mb-1 rounded-xl bg-white px-2.5 py-1.5 text-center shadow-card ring-2',
                        overdueMin(t) ? 'ring-danger' : t.status === 'telat' ? 'ring-warn-dot' : 'ring-brand',
                      )}
                    >
                      <div className="text-xs font-extrabold whitespace-nowrap">
                        {t.id} · {t.farm}
                      </div>
                      <div className={cn('text-[10px] font-bold whitespace-nowrap', overdueMin(t) ? 'text-danger' : 'text-brand')}>
                        {overdueMin(t) ? `ETA ${t.eta} · lewat ${overdueMin(t)} mnt` : `ETA ${t.eta} ± ${t.etaSpreadMin} mnt`}
                      </div>
                      <div className="mt-1.5 flex justify-center">
                        <ActionButton t={t} onOpen={onOpen} />
                      </div>
                    </div>
                    <MachineImg file="truk.png" alt="" className="h-9 w-24 drop-shadow" />
                  </div>
                )
              })}
            </div>
            <span className="shrink-0 text-[11px] font-extrabold text-idle">Gerbang</span>
          </div>
          {atFarm.length > 0 && (
            <div className="mt-4 flex flex-wrap items-center gap-2">
              {atFarm.map((t) => (
                <span key={t.id} className="flex items-center gap-2 rounded-2xl bg-white/80 px-3 py-2 text-xs ring-1 ring-line">
                  <MachineImg file="truk.png" alt="" className="h-5 w-12 opacity-50" />
                  <b>{t.id}</b> belum berangkat · jadwal {t.scheduledAt}
                  <ActionButton t={t} onOpen={onOpen} />
                </span>
              ))}
            </div>
          )}
        </div>

        <div className="rounded-3xl bg-[#EEF7EF] p-4">
          <span className="rounded-full bg-ok px-3 py-1 text-[11px] font-extrabold text-white">DI PABRIK</span>
          <div className="mt-3 grid grid-cols-2 gap-2.5">
            {(['gate', 'lab'] as const).map((z) => {
              const here = inPlant.filter((t) => at(z, t))
              const Icon = z === 'gate' ? Scale : FlaskConical
              return (
                <div key={z} className={cn('rounded-2xl bg-white p-3 ring-1', here.length ? 'ring-brand' : 'ring-line')}>
                  <div className="flex items-center gap-1.5 text-xs font-extrabold">
                    <Icon className="size-4 text-brand" aria-hidden />
                    {z === 'gate' ? 'Gerbang & timbang' : 'Lab QC'}
                  </div>
                  {here.length ? (
                    here.map((t) => (
                      <div key={t.id} className="mt-2 flex flex-col gap-1.5">
                        <span className="text-[11px] font-bold">
                          {t.id} · sejak {z === 'gate' ? t.arrivedAt : t.labInAt}
                        </span>
                        <ActionButton t={t} onOpen={onOpen} />
                      </div>
                    ))
                  ) : (
                    <p className="mt-1 text-[11px] text-muted">Kosong</p>
                  )}
                </div>
              )
            })}
          </div>
          <div className="mt-2.5 grid grid-cols-2 gap-2.5">
            {['UB-01', 'UB-02', 'UB-03', 'UB-04'].map((b) => {
              const t = inPlant.find((x) => x.bay === b)
              return (
                <div key={b} className="rounded-2xl bg-white p-2.5 ring-1 ring-line">
                  <MachineImg file={t ? 'bay.png' : 'bay-kosong.png'} alt="" className="h-10 w-full" />
                  <div className="mt-1 flex items-center justify-between text-[11px] font-extrabold">
                    {b}
                    <span className={t ? 'text-brand' : 'text-ok'}>{t ? `${t.id} · ${t.status === 'bongkar' ? 'bongkar' : 'parkir'}` : 'siap'}</span>
                  </div>
                </div>
              )
            })}
          </div>
        </div>
      </div>
      <div className="mt-4 flex flex-wrap items-center gap-2">
        <span className="text-xs font-extrabold text-muted">Sudah selesai:</span>
        {done.length ? (
          done.map((t) => (
            <Pill key={t.id} tone={t.status === 'ditolak' ? 'danger' : 'ok'} icon={CircleCheck}>
              {t.id} · {t.status === 'ditolak' ? `tidak lolos${t.labReason ? ` (${t.labReason})` : ''}` : `${t.bay} ${t.doneAt}`}
            </Pill>
          ))
        ) : (
          <span className="text-xs text-muted">belum ada</span>
        )}
      </div>
    </Card>
  )
}

export function PenerimaanPage() {
  const trucks = useReceiving((s) => s.trucks)
  const [open, setOpen] = useState<{ id: string; kind: Action } | null>(null)
  const truck = open ? (trucks.find((t) => t.id === open.id) ?? null) : null
  const onOpen = (t: Truck, kind: Action) => setOpen({ id: t.id, kind })
  const received = trucks.filter((t) => ['selesai', 'bongkar'].includes(t.status)).reduce((a, t) => a + t.volumeL, 0)
  const next = trucks.find((t) => ['perjalanan', 'terjadwal', 'telat'].includes(t.status))

  return (
    <div className="flex flex-col gap-5">
      <PageHeader
        title="Penerimaan"
        sub={`Truk datang, uji lab, lalu bongkar ke tangki · ${NOW_LABEL}`}
        actions={
          <ButtonLink to="/penerimaan/jadwal-truk" variant="secondary" icon={CalendarDays}>
            Jadwal truk
          </ButtonLink>
        }
      />
      <div className="grid grid-cols-2 gap-3 sm:gap-4 xl:grid-cols-4">
        <Kpi icon={TruckIcon} label="Truk hari ini" value={`${trucks.length}`} sub={`${trucks.filter((t) => t.status === 'selesai').length} selesai bongkar`} />
        <Kpi icon={Milk} label="Susu masuk" value={liter(received)} sub="Dari 90.000 L jadwal hari ini" tone="ok" />
        <Kpi icon={FlaskConical} label="Di lab" value={`${trucks.filter((t) => t.status === 'lab').length}`} sub="Rata-rata uji 28 menit" tone="lab" />
        <Kpi
          icon={Route}
          label="Truk berikutnya"
          value={next?.id ?? '—'}
          sub={next ? `ETA ${next.eta} ± ${next.etaSpreadMin} mnt · ${next.farm}` : 'Semua sudah datang'}
          tone="warn"
        />
      </div>

      <Journey trucks={trucks} onOpen={onOpen} />

      <Card>
        <CardTitle icon={TruckIcon} title="Truk hari ini" sub="Jadwal dari kalender bulanan (acuan). Perkiraan tiba dihitung dari riwayat per farm." />
        <ul className="flex flex-col gap-3">
          {trucks.map((t) => (
            <li key={t.id} className="rounded-3xl bg-bg p-4">
              <div className="flex flex-wrap items-center gap-3">
                <MachineImg file="truk.png" alt="" className="h-8 w-20" />
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-extrabold">
                      {t.id} · {t.farm}
                    </span>
                    <TruckStatusPill status={t.status} overdue={overdueMin(t)} />
                  </div>
                  <p className="mt-0.5 text-xs text-muted">
                    {num(t.volumeL)} L · jadwal {t.scheduledAt} · ETA {t.eta} ± {t.etaSpreadMin} mnt · tujuan {t.targetTank}
                    {t.bay ? ` · ${t.bay}` : ''}
                  </p>
                </div>
                <ActionButton t={t} onOpen={onOpen} size="md" />
              </div>
              <Stepper steps={truckSteps(t)} className="mt-3" />
            </li>
          ))}
        </ul>
      </Card>

      <TruckDialog truck={truck} kind={open?.kind ?? null} onClose={() => setOpen(null)} />
    </div>
  )
}
