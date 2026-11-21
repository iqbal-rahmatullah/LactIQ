import { useState } from 'react'
import { CircleCheck, CircleX, FlaskConical, Hourglass, Scale, TriangleAlert, Truck as TruckIcon } from 'lucide-react'
import { Button, Field, MachineImg, Pill, Progress } from '@/components/ui/primitives'
import { tankFile } from '@/lib/machines'
import { Dialog } from '@/components/ui/Dialog'
import { Stepper } from '@/components/ui/Stepper'
import { lateVsSchedule, truckSteps } from './truckSteps'
import { cn } from '@/lib/cn'
import { num } from '@/lib/format'
import { NOW_TIME } from '@/mocks/plant'
import { useProduction } from '@/stores/production'
import { useReceiving } from '@/stores/receiving'
import { useSettings } from '@/stores/settings'
import { useToast } from '@/stores/toast'
import type { Truck } from '@/types/domain'

const NOW = NOW_TIME
const minutesBetween = (a: string, b: string) => {
  const [h1, m1] = a.split('.').map(Number)
  const [h2, m2] = b.split('.').map(Number)
  return Math.max(0, h2 * 60 + m2 - (h1 * 60 + m1))
}

export function WaitBudget({ used, projected }: { used: number; projected?: number }) {
  const limit = useSettings((s) => s.tolerance_time_min)
  const warnPct = useSettings((s) => s.threshold_tolerance_applied_pct)
  const warn = (projected ?? used) > (limit * warnPct) / 100
  return (
    <div className="rounded-2xl bg-bg p-3.5">
      <div className="flex items-center gap-2 text-xs font-bold text-muted">
        <Hourglass className={cn('size-4', warn ? 'text-warn' : 'text-brand')} aria-hidden />
        Waktu tunggu truk sejak datang
        <span className={cn('ml-auto text-sm font-extrabold', warn ? 'text-warn' : 'text-ink')}>
          {used} / {limit} mnt
        </span>
      </div>
      <div className="relative mt-2">
        <Progress value={used / limit} color={warn ? 'var(--color-warn-dot)' : undefined} className="h-3" />
        {projected !== undefined && (
          <span
            className="absolute top-0 h-3 rounded-full bg-brand/25"
            style={{ left: `${(used / limit) * 100}%`, width: `${((projected - used) / limit) * 100}%` }}
          />
        )}
      </div>
      <p className="mt-1.5 text-[11px] text-muted">
        {projected !== undefined ? `Perkiraan sampai bongkar: ${projected} menit. ` : ''}Batas diatur di Pengaturan. Kalau terlewat, susu perlu dicek ulang QA.
      </p>
    </div>
  )
}

type Kind = 'datang' | 'lab' | 'hasil'

export function TruckDialog({ truck, kind, onClose }: { truck: Truck | null; kind: Kind | null; onClose: () => void }) {
  const { datang, masukLab, hasilLab } = useReceiving()
  const propose = useProduction((s) => s.propose)
  const lateTolerance = useSettings((s) => s.late_tolerance_min)
  const push = useToast((s) => s.push)
  const targetLevel = useProduction((s) => (truck ? (s.machines[truck.targetTank]?.level ?? 0) : 0))
  const [weight, setWeight] = useState(0)
  const [result, setResult] = useState<'lolos' | 'tidak'>('lolos')
  const [reason, setReason] = useState('')
  const [altTank, setAltTank] = useState(false)
  if (!truck || !kind)
    return (
      <Dialog open={false} onClose={onClose} title="">
        {null}
      </Dialog>
    )

  const used = truck.arrivedAt ? minutesBetween(truck.arrivedAt, NOW) : 0
  const tankFull = targetLevel > 0.4
  const finish = () => {
    setReason('')
    setResult('lolos')
    setAltTank(false)
    onClose()
  }

  if (kind === 'datang') {
    const kg = weight || Math.round(truck.volumeL * 1.0016)
    const lateMin = lateVsSchedule(truck)
    const reschedule = lateMin >= lateTolerance
    return (
      <Dialog
        open
        onClose={finish}
        icon={TruckIcon}
        title={`Truk datang · ${truck.id} ${truck.farm}`}
        sub={`Jadwal ${truck.scheduledAt} · surat jalan ${num(truck.volumeL)} L · tujuan ${truck.targetTank}`}
        size="lg"
        footer={
          <>
            <span className="mr-auto text-xs text-muted">Berikutnya: ambil sampel, lalu klik Masuk lab.</span>
            <Button variant="secondary" onClick={finish}>
              Batal
            </Button>
            <Button
              icon={CircleCheck}
              onClick={() => {
                datang(truck.id, NOW, kg)
                if (reschedule)
                  propose({
                    kind: 'truk-telat',
                    truckId: truck.id,
                    title: `${truck.id} tiba telat ${lateMin} menit`,
                    reason: `tiba ${NOW}, jadwal ${truck.scheduledAt}`,
                    lateMin,
                  })
                push(
                  `${truck.id} tercatat datang ${NOW}.${reschedule ? ' Usulan jadwal disusun.' : ' Waktu tunggu mulai dihitung.'}`,
                  reschedule ? 'info' : 'ok',
                )
                finish()
              }}
            >
              Simpan: truk datang
            </Button>
          </>
        }
      >
        <Stepper steps={truckSteps({ ...truck, status: 'datang', arrivedAt: NOW })} className="mb-5" />
        {lateMin > 0 && (
          <p
            className={cn(
              'mb-4 flex items-start gap-2 rounded-2xl p-3.5 text-[13px] font-semibold',
              reschedule ? 'bg-danger-soft text-danger' : 'bg-warn-soft text-warn',
            )}
          >
            <TriangleAlert className="mt-0.5 size-4 shrink-0" aria-hidden />
            Tiba {NOW}, telat {lateMin} menit dari jadwal {truck.scheduledAt}.{' '}
            {reschedule
              ? `Lewat toleransi ${lateTolerance} menit, jadi setelah disimpan LactIQ menyusun usulan jadwal.`
              : `Masih dalam toleransi ${lateTolerance} menit, jadwal tidak diubah.`}
          </p>
        )}
        <div className="grid gap-4 sm:grid-cols-[1fr_1.2fr]">
          <div className="flex flex-col items-center gap-3 rounded-2xl bg-bg p-4">
            <MachineImg file="truk.png" alt="Truk tangki" className="h-24 w-full" />
            <Field label="Jam datang" value={NOW} note="Terisi otomatis saat tombol diklik. Bisa dikoreksi." />
          </div>
          <div className="flex flex-col gap-3">
            <label className="rounded-2xl bg-bg p-3.5">
              <span className="flex items-center gap-2 text-[11px] font-bold tracking-wide text-muted uppercase">
                <Scale className="size-4" aria-hidden /> Hasil timbang (kg)
              </span>
              <input
                type="number"
                inputMode="numeric"
                value={kg}
                onChange={(e) => setWeight(Number(e.target.value))}
                className="mt-1 w-full bg-transparent text-xl font-extrabold outline-none"
              />
              <Pill tone="ok" className="mt-1">
                Sesuai surat jalan
              </Pill>
            </label>
            <WaitBudget used={0} projected={38} />
          </div>
        </div>
      </Dialog>
    )
  }

  if (kind === 'lab') {
    return (
      <Dialog
        open
        onClose={finish}
        icon={FlaskConical}
        tone="lab"
        title={`Sampel masuk lab · ${truck.id} ${truck.farm}`}
        sub={`Datang ${truck.arrivedAt} · tujuan ${altTank ? 'SFP-11' : truck.targetTank}`}
        size="lg"
        footer={
          <>
            <Button variant="secondary" onClick={finish}>
              Batal
            </Button>
            <Button
              icon={CircleCheck}
              onClick={() => {
                masukLab(truck.id, NOW)
                push(`Sampel ${truck.id} masuk lab ${NOW}. Perkiraan hasil 28 menit lagi.`)
                finish()
              }}
            >
              Simpan: masuk lab
            </Button>
          </>
        }
      >
        <Stepper steps={truckSteps({ ...truck, status: 'lab', labInAt: NOW })} className="mb-5" />
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label="Perkiraan hasil lab" value="10.58 · 28 mnt" icon={FlaskConical} right={<Pill tone="violet">dari 20 uji</Pill>} />
          <div className={cn('flex items-center gap-3 rounded-2xl p-3.5 ring-2', tankFull && !altTank ? 'bg-warn-soft ring-warn-dot' : 'bg-ok-soft ring-ok')}>
            <MachineImg file={tankFile('tangki', altTank ? 0 : targetLevel)} alt="" className="h-16 w-11" />
            <div className="text-[13px]">
              <div className="font-extrabold">{altTank ? 'SFP-11 · kosong' : `${truck.targetTank} · tangki tujuan`}</div>
              <div className="text-muted">{tankFull && !altTank ? 'Masih terisi, kosong sekitar 11.30' : 'Siap menerima'}</div>
            </div>
          </div>
        </div>
        {tankFull && !altTank && (
          <div className="mt-3 flex flex-col gap-3 rounded-2xl bg-warn-soft p-3.5 text-[13px] text-warn sm:flex-row sm:items-center">
            <TriangleAlert className="size-5 shrink-0" aria-hidden />
            <span className="flex-1">
              <b>Tangki tujuan masih terisi.</b> Truk harus menunggu tangki kosong; waktu tunggu tetap berjalan. SFP-11 kosong dan sudah CIP.
            </span>
            <Button size="sm" variant="secondary" onClick={() => setAltTank(true)}>
              Pakai SFP-11
            </Button>
          </div>
        )}
        <div className="mt-3">
          <WaitBudget used={used} projected={used + 30} />
        </div>
      </Dialog>
    )
  }

  return (
    <Dialog
      open
      onClose={finish}
      icon={FlaskConical}
      tone="lab"
      title={`Hasil lab · ${truck.id} ${truck.farm}`}
      sub={`Masuk lab ${truck.labInAt} · uji ${minutesBetween(truck.labInAt ?? NOW, NOW)} menit · tujuan ${truck.targetTank}`}
      footer={
        <>
          <span className="mr-auto text-xs text-muted">
            {result === 'lolos' ? 'Kalau Lolos, bongkar disiapkan otomatis.' : 'Kalau Tidak lolos, bay dan tangki dibebaskan.'}
          </span>
          <Button variant="secondary" onClick={finish}>
            Batal
          </Button>
          <Button
            variant={result === 'lolos' ? 'primary' : 'danger'}
            icon={CircleCheck}
            onClick={() => {
              hasilLab(truck.id, result, reason)
              if (result === 'tidak')
                propose({ kind: 'lab-gagal', truckId: truck.id, title: `${truck.id} tidak lolos lab`, reason: reason.trim() || 'Tidak lolos lab' })
              push(
                result === 'lolos' ? `${truck.id} lolos lab. Bongkar disiapkan di ${truck.bay}.` : `${truck.id} tidak lolos lab. Muatan tidak dibongkar.`,
                result === 'lolos' ? 'ok' : 'danger',
              )
              finish()
            }}
          >
            Simpan hasil lab
          </Button>
        </>
      }
    >
      <div className="grid grid-cols-2 gap-3" role="radiogroup" aria-label="Hasil lab">
        {(
          [
            ['lolos', 'Lolos', 'Susu boleh dibongkar', CircleCheck, 'ok'],
            ['tidak', 'Tidak lolos', 'Muatan tidak dibongkar', CircleX, 'danger'],
          ] as const
        ).map(([v, t, s, Icon, tone]) => (
          <button
            key={v}
            type="button"
            role="radio"
            aria-checked={result === v}
            onClick={() => setResult(v)}
            className={cn(
              'flex cursor-pointer flex-col items-center gap-2 rounded-3xl p-5 text-center ring-2 transition',
              result === v ? (tone === 'ok' ? 'bg-ok-soft ring-ok' : 'bg-danger-soft ring-danger') : 'bg-white ring-line hover:ring-brand/40',
            )}
          >
            <Icon className={cn('size-10', result === v ? (tone === 'ok' ? 'text-ok' : 'text-danger') : 'text-slate-400')} aria-hidden />
            <span className={cn('text-lg font-extrabold', result === v && (tone === 'ok' ? 'text-ok' : 'text-danger'))}>{t}</span>
            <span className="text-xs text-muted">{s}</span>
          </button>
        ))}
      </div>
      <label className="mt-4 block">
        <span className="text-[13px] font-bold">
          Alasan <span className="font-medium text-muted">(opsional)</span>
        </span>
        <input
          value={reason}
          onChange={(e) => setReason(e.target.value)}
          placeholder="Contoh: antibiotik positif, TPC tinggi"
          className="mt-1.5 h-12 w-full rounded-2xl bg-white px-4 text-sm ring-1 ring-line outline-none focus:ring-2 focus:ring-brand"
        />
      </label>
    </Dialog>
  )
}
