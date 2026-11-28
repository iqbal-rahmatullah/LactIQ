import { useEffect, useState } from 'react'
import {
  Ban,
  CircleCheck,
  CircleX,
  Clock3,
  Container,
  FlaskConical,
  Hourglass,
  Milk,
  Route,
  Scale,
  TestTube,
  TriangleAlert,
  Truck as TruckIcon,
  Warehouse,
  Wind,
} from 'lucide-react'
import type { LucideIcon } from 'lucide-react'
import { Button, ButtonLink, Field, MachineImg, Progress } from '@/components/ui/primitives'
import { Dialog } from '@/components/ui/Dialog'
import { Stepper } from '@/components/ui/Stepper'
import { api, errorText, type RawTank, type Trip, type TruckEventKind } from '@/lib/api'
import { cn } from '@/lib/cn'
import { jamWib, num, pct } from '@/lib/format'
import { tankFile } from '@/lib/machines'
import { useClock } from '@/stores/clock'
import { useSettings } from '@/app/settings'
import { useToast } from '@/stores/toast'
import { proposeIfImpacted } from '@/features/produksi/scheduleImpact'
import { BAYS, EVENT_OF, routeOf, truckSteps, type StageKey } from './truckSteps'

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
            style={{ left: `${(used / limit) * 100}%`, width: `${(Math.max(0, projected - used) / limit) * 100}%` }}
          />
        )}
      </div>
      <p className="mt-1.5 text-[11px] text-muted">
        {projected !== undefined ? `Perkiraan sampai masuk bay: ${projected} menit. ` : ''}Batas diatur di Pengaturan. Kalau terlewat, susu perlu dicek ulang
        QA.
      </p>
    </div>
  )
}

export type DialogKind = StageKey | 'tidak_datang'

const META: Record<DialogKind, [title: string, icon: LucideIcon]> = {
  berangkat: ['Truk berangkat', Route],
  tiba: ['Truk tiba', TruckIcon],
  timbang_masuk: ['Timbang masuk', Scale],
  sampel_mulai: ['Sampel mulai', TestTube],
  sampel_selesai: ['Sampel selesai, dikirim ke lab', TestTube],
  lab_lolos: ['Hasil lab', FlaskConical],
  masuk_bay: ['Masuk bay', Warehouse],
  degassing_mulai: ['Mulai degassing', Wind],
  susu_siap: ['Selesai degassing', Milk],
  timbang_keluar: ['Timbang keluar', Scale],
  tidak_datang: ['Truk tidak datang', Ban],
}

const minutes = (a: string, b: string) => Math.max(0, Math.round((new Date(b).getTime() - new Date(a).getTime()) / 60_000))
const at = (iso: string | null) => (iso ? jamWib(iso) : '—')

/** Pesan setelah tombol: angka dari perkiraan baru backend. */
function message(jenis: TruckEventKind, t: Trip) {
  const id = t.delivery_id
  switch (jenis) {
    case 'berangkat':
      return `${id} berangkat ${at(t.berangkat.jam)}. Perkiraan tiba ${at(t.tiba.jam)}.`
    case 'tiba':
      return `${id} tiba ${at(t.tiba.jam)}. Perkiraan susu siap ${at(t.susu_siap.jam)}.`
    case 'timbang_masuk':
    case 'sampel_mulai':
    case 'sampel_selesai':
      return `${id} tercatat. Perkiraan lolos lab ${at(t.lab_lolos.jam)}, susu siap ${at(t.susu_siap.jam)}.`
    case 'lab_lolos':
      return `${id} lolos lab. Perkiraan masuk ${t.bay_id ?? 'bay'} ${at(t.masuk_bay.jam)}, susu siap ${at(t.susu_siap.jam)}.`
    case 'lab_gagal':
      return `${id} tidak lolos lab. ${num(t.planned_volume_l)} L tidak dibongkar.`
    case 'masuk_bay':
      return `${id} masuk ${t.bay_id}. Perkiraan susu siap ${at(t.susu_siap.jam)}.`
    case 'degassing_mulai':
      return `${id} mulai degassing di ${t.degassing_id}. Perkiraan susu siap ${at(t.susu_siap.jam)}.`
    case 'degassing_selesai':
      return `${id} selesai degassing ${at(t.susu_siap.jam)}, susu ${t.tank_id ? `masuk ${t.tank_id}` : 'langsung ke thermizer'}. Timbang keluar untuk volume resmi.`
    case 'timbang_keluar':
      return `${id} timbang keluar. Volume resmi ${num(t.received_volume_l ?? 0)} L.`
    case 'majukan':
      return `${id} dimajukan ke ${t.bay_pesanan ?? 'bay'}.`
    case 'tidak_datang':
      return `${id} ditandai tidak datang. ${num(t.planned_volume_l)} L dihapus dari hitungan susu.`
  }
}

type RawState = { tanks: RawTank[] | null; error?: string }

/** Isi tangki susu mentah terkini, dimuat saat dialog Selesai degassing dibuka. */
function useRawTanks(on: boolean, sekarang: string): RawState {
  const [state, setState] = useState<RawState>({ tanks: null })
  useEffect(() => {
    if (!on) return
    let live = true
    api
      .GET('/api/tanks/raw', { params: { query: { sekarang } } })
      .then((r) => live && setState(r.data ? { tanks: r.data.tangki } : { tanks: null, error: errorText(r.error) }))
      .catch(() => live && setState({ tanks: null, error: errorText(null) }))
    return () => {
      live = false
    }
  }, [on, sekarang])
  return state
}

/** Tangki tujuan pompa: hanya tangki yang dialiri degasser truk ini (pipa master); tanpa tangki = langsung thermizer. */
function TankChoice({
  dg,
  need,
  raw,
  choices,
  value,
  onChange,
}: {
  dg: string
  need: number
  raw: RawState
  choices: RawTank[]
  value: string | null
  onChange: (id: string) => void
}) {
  if (raw.error) return <p className="rounded-2xl bg-danger-soft p-3 text-[13px] font-semibold text-danger">Isi tangki belum termuat: {raw.error}</p>
  if (!raw.tanks) return <p className="rounded-2xl bg-bg p-3 text-[13px] text-muted">Memuat isi tangki susu mentah…</p>
  if (!choices.length)
    return (
      <p className="flex items-center gap-2 rounded-2xl bg-brand-soft p-3 text-[13px] font-bold text-brand">
        <Route className="size-4 shrink-0" aria-hidden />
        Langsung ke thermizer ({dg})
      </p>
    )
  return (
    <div className="rounded-2xl bg-bg p-3.5">
      <span className="flex items-center gap-2 text-[11px] font-bold tracking-wide text-muted uppercase">
        <Container className="size-4" aria-hidden /> Tangki tujuan pompa <span className="text-danger">*</span>
      </span>
      <div className="mt-2 flex flex-col gap-2" role="radiogroup" aria-label="Pilih tangki tujuan">
        {choices.map((t) => {
          const room = (t.kapasitas_l ?? 0) - t.isi_l
          return (
            <button
              key={t.tank_id}
              type="button"
              role="radio"
              aria-checked={value === t.tank_id}
              onClick={() => onChange(t.tank_id)}
              className={cn(
                'flex cursor-pointer items-center gap-3 rounded-2xl p-2.5 text-left ring-2 transition',
                value === t.tank_id ? 'bg-brand-soft ring-brand' : 'bg-white ring-line hover:ring-brand/40',
              )}
            >
              <MachineImg file={tankFile('tangki', t.persen)} alt="" className="h-10 w-8 shrink-0" />
              <span className="min-w-0 flex-1 text-xs">
                <b className="block text-sm">{t.tank_id}</b>
                <span className="block text-muted">
                  Isi {num(t.isi_l)} / {num(t.kapasitas_l ?? 0)} L ({pct(t.persen)})
                </span>
                <span className={cn('block font-bold', room >= need ? 'text-ok' : 'text-warn')}>
                  {room >= need ? `Muat ${num(room)} L lagi` : `Sisa ruang ${num(Math.max(0, room))} L, tidak muat`}
                </span>
              </span>
            </button>
          )
        })}
      </div>
      <p className="mt-2 text-xs text-muted">Isi = susu yang tercatat masuk, dikurangi perkiraan tarikan thermizer dari jadwal berlaku.</p>
    </div>
  )
}

export function TruckDialog({
  truck,
  kind,
  busyBays,
  onClose,
  onDone,
}: {
  truck: Trip | null
  kind: DialogKind | null
  /** Bay yang masih dipakai truk lain (termasuk 10 mnt bersih-bersih): bay → keterangan. */
  busyBays: Record<string, string>
  onClose: () => void
  onDone: () => void
}) {
  const push = useToast((s) => s.push)
  const now = useClock((s) => s.iso)
  const [weight, setWeight] = useState('')
  const [lab, setLab] = useState<'lolos' | 'gagal'>('lolos')
  const reserved = truck?.bay_pesanan ?? truck?.bay_id
  const [bay, setBay] = useState(reserved && !busyBays[reserved] ? reserved : (BAYS.find((b) => !busyBays[b]) ?? 'UB-01'))
  const [saving, setSaving] = useState(false)
  const [tank, setTank] = useState<string | null>(null)
  const raw = useRawTanks(kind === 'susu_siap', now)
  if (!truck || !kind)
    return (
      <Dialog open={false} onClose={onClose} title="">
        {null}
      </Dialog>
    )

  const [title, Icon] = META[kind]
  const jenis: TruckEventKind = kind === 'tidak_datang' ? kind : kind === 'lab_lolos' ? (lab === 'lolos' ? 'lab_lolos' : 'lab_gagal') : EVENT_OF[kind]
  const kg = weight ? Number(weight) : null
  const gross = truck.gross_weight_kg
  const volume = kind === 'timbang_keluar' && kg !== null && gross !== null && kg < gross ? gross - kg : null
  const needsWeight = (kind === 'timbang_masuk' || kind === 'timbang_keluar') && !kg
  const badTare = kind === 'timbang_keluar' && kg !== null && gross !== null && kg >= gross
  const route = routeOf(kind === 'masuk_bay' ? bay : truck.bay_id)
  const dg = truck.degassing_id ?? route?.dg ?? '—'
  const choices = raw.tanks?.filter((t) => t.degasser.includes(dg)) ?? []
  const needsTank = kind === 'susu_siap' && (!raw.tanks || (choices.length > 0 && !tank))
  const arrived = truck.tiba.asli && truck.tiba.jam
  const save = async () => {
    setSaving(true)
    const res = await api
      .POST('/api/truck-trips/{delivery_id}/events', {
        params: { path: { delivery_id: truck.delivery_id }, query: { sekarang: now } },
        body: {
          jenis,
          bay_id: kind === 'masuk_bay' ? bay : undefined,
          gross_weight_kg: kind === 'timbang_masuk' && kg ? kg : undefined,
          tare_weight_kg: kind === 'timbang_keluar' && kg ? kg : undefined,
          tank_id: kind === 'susu_siap' ? (tank ?? undefined) : undefined,
        },
      })
      .catch(() => null)
    setSaving(false)
    if (!res?.data) {
      push(errorText(res?.error), 'danger')
      return
    }
    push(message(jenis, res.data as Trip), jenis === 'lab_gagal' || jenis === 'tidak_datang' ? 'danger' : 'ok')
    onDone()
    onClose()
    void proposeIfImpacted(now, jenis, truck.delivery_id)
  }

  return (
    <Dialog
      open
      onClose={onClose}
      icon={Icon}
      tone={kind === 'lab_lolos' || kind === 'sampel_mulai' || kind === 'sampel_selesai' ? 'lab' : undefined}
      title={`${title} · ${truck.delivery_id} ${truck.farm_id}`}
      sub={`Surat jalan ${truck.delivery_note_no} · ${num(truck.planned_volume_l)} L · ETA surat jalan ${jamWib(truck.eta_delivery_note)}`}
      size="lg"
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            Batal
          </Button>
          <Button
            variant={jenis === 'lab_gagal' || jenis === 'tidak_datang' ? 'danger' : 'primary'}
            icon={CircleCheck}
            disabled={saving || needsWeight || badTare || needsTank}
            onClick={save}
          >
            {saving ? 'Menyimpan…' : `Simpan: ${title.toLowerCase()}`}
          </Button>
        </>
      }
    >
      <Stepper steps={truckSteps(truck)} className="mb-5" />
      {(jenis === 'tidak_datang' || jenis === 'lab_gagal') && (
        <div className="mb-4 flex flex-wrap items-center gap-3 rounded-2xl bg-danger-soft p-3.5 text-[13px] font-semibold text-danger">
          <TriangleAlert className="size-4 shrink-0" aria-hidden />
          <p className="min-w-48 flex-1">
            Susu {num(truck.planned_volume_l)} L dari truk ini keluar dari pasokan. LactIQ langsung mengecek kecukupan susu minggu ini; kalau kurang, muncul
            peringatan merah.
          </p>
          <ButtonLink to="/rencana/kecukupan-susu" variant="secondary" size="sm">
            Buka Kecukupan susu
          </ButtonLink>
        </div>
      )}
      <div className="grid gap-4 sm:grid-cols-[1fr_1.2fr]">
        <div className="flex flex-col items-center gap-3 rounded-2xl bg-bg p-4">
          <MachineImg
            file={kind === 'masuk_bay' || kind === 'susu_siap' || kind === 'degassing_mulai' ? 'bay.png' : 'truk.png'}
            alt=""
            className="h-24 w-full"
          />
          <p className="flex w-full items-center gap-2 text-sm font-bold text-ink">
            <Clock3 className="size-4 text-brand" aria-hidden />
            Jam tercatat otomatis: {jamWib(now)}
          </p>
        </div>
        <div className="flex flex-col gap-3">
          {kind === 'berangkat' && truck.tiba.jam && (
            <Field
              label="Perkiraan tiba sekarang"
              value={jamWib(truck.tiba.jam)}
              icon={TruckIcon}
              note="Setelah disimpan, dihitung ulang dari jam berangkat + lama perjalanan."
            />
          )}
          {kind === 'tiba' && truck.susu_siap.jam && (
            <Field
              label="Perkiraan susu siap"
              value={jamWib(truck.susu_siap.jam)}
              icon={Milk}
              note="Setelah disimpan, antrean timbang, lab, dan bay dihitung ulang."
            />
          )}
          {(kind === 'timbang_masuk' || kind === 'timbang_keluar') && (
            <label className="rounded-2xl bg-bg p-3.5">
              <span className="flex items-center gap-2 text-[11px] font-bold tracking-wide text-muted uppercase">
                <Scale className="size-4" aria-hidden /> {kind === 'timbang_masuk' ? 'Isi berat truk + susu' : 'Isi berat truk kosong'}
                <span className="text-danger">*</span>
              </span>
              <span
                className={cn(
                  'mt-2 flex h-14 items-center gap-2 rounded-xl bg-white px-4 ring-2 transition focus-within:ring-brand',
                  badTare ? 'ring-danger' : 'ring-line',
                )}
              >
                <input
                  type="number"
                  inputMode="numeric"
                  min={1}
                  autoFocus
                  value={weight}
                  onChange={(e) => setWeight(e.target.value)}
                  placeholder={kind === 'timbang_masuk' ? 'mis. 40000' : 'mis. 12500'}
                  className="w-full min-w-0 bg-transparent text-xl font-extrabold outline-none placeholder:font-semibold placeholder:text-muted/60"
                  aria-label={kind === 'timbang_masuk' ? 'Berat timbang masuk (kg)' : 'Berat timbang keluar (kg)'}
                />
                <span className="shrink-0 text-sm font-bold text-muted">kg</span>
              </span>
              <span className="mt-2 block text-xs text-muted">
                {kind === 'timbang_masuk'
                  ? 'Volume resmi dihitung saat timbang keluar (timbang masuk − timbang keluar, 1 kg = 1 L).'
                  : `Timbang masuk tadi ${gross !== null ? `${num(gross)} kg` : '—'}.`}
              </span>
            </label>
          )}
          {kind === 'timbang_keluar' && (
            <Field
              label="Volume resmi"
              value={volume !== null ? `${num(volume)} L` : badTare ? 'Berat keluar harus < berat masuk' : '—'}
              icon={Milk}
              note={
                volume !== null
                  ? `Rencana ${num(truck.planned_volume_l)} L · selisih ${volume >= truck.planned_volume_l ? '+' : ''}${num(volume - truck.planned_volume_l)} L`
                  : undefined
              }
            />
          )}
          {route && (kind === 'masuk_bay' || kind === 'degassing_mulai') && (
            <p className="flex items-center gap-2 rounded-2xl bg-brand-soft p-3 text-[13px] font-bold text-brand">
              <Route className="size-4 shrink-0" aria-hidden />
              {kind === 'masuk_bay' ? bay : truck.bay_id} → {route.dg} → {route.tujuan}
            </p>
          )}
          {kind === 'lab_lolos' && (
            <div className="grid grid-cols-2 gap-3" role="radiogroup" aria-label="Hasil lab">
              {(
                [
                  ['lolos', 'Lolos', 'Susu boleh dibongkar', CircleCheck, 'ok'],
                  ['gagal', 'Tidak lolos', 'Muatan tidak dibongkar', CircleX, 'danger'],
                ] as const
              ).map(([v, t, s, I, tone]) => (
                <button
                  key={v}
                  type="button"
                  role="radio"
                  aria-checked={lab === v}
                  onClick={() => setLab(v)}
                  className={cn(
                    'flex cursor-pointer flex-col items-center gap-2 rounded-3xl p-4 text-center ring-2 transition',
                    lab === v ? (tone === 'ok' ? 'bg-ok-soft ring-ok' : 'bg-danger-soft ring-danger') : 'bg-white ring-line hover:ring-brand/40',
                  )}
                >
                  <I className={cn('size-8', lab === v ? (tone === 'ok' ? 'text-ok' : 'text-danger') : 'text-muted')} aria-hidden />
                  <span className={cn('font-extrabold', lab === v && (tone === 'ok' ? 'text-ok' : 'text-danger'))}>{t}</span>
                  <span className="text-xs text-muted">{s}</span>
                </button>
              ))}
            </div>
          )}
          {kind === 'masuk_bay' && (
            <div className="grid grid-cols-2 gap-2.5" role="radiogroup" aria-label="Pilih bay">
              {BAYS.map((b) => {
                const used = busyBays[b]
                return (
                  <button
                    key={b}
                    type="button"
                    role="radio"
                    aria-checked={bay === b}
                    disabled={Boolean(used)}
                    onClick={() => setBay(b)}
                    className={cn(
                      'flex cursor-pointer flex-col items-center gap-1 rounded-2xl p-2.5 text-xs font-extrabold ring-2 transition disabled:cursor-not-allowed disabled:opacity-50',
                      bay === b ? 'bg-brand-soft ring-brand' : 'bg-white ring-line hover:ring-brand/40',
                    )}
                  >
                    <MachineImg file={used ? 'bay.png' : 'bay-kosong.png'} alt="" className="h-10 w-full" />
                    {b}
                    <span className="font-semibold text-muted">{used ? used : b === reserved ? 'dipesan saat Tiba' : 'kosong'}</span>
                  </button>
                )
              })}
            </div>
          )}
          {arrived && !truck.masuk_bay.asli && kind !== 'tiba' && (
            <WaitBudget
              used={minutes(truck.tiba.jam ?? now, now)}
              projected={truck.masuk_bay.jam ? minutes(truck.tiba.jam ?? now, truck.masuk_bay.jam) : undefined}
            />
          )}
          {kind === 'tiba' && truck.bay_pesanan === null && (
            <Field
              label="Bay"
              value="Dipesan otomatis"
              icon={Warehouse}
              note="Bay kosong nomor terkecil saat perkiraan lab lolos. Dikonfirmasi saat Masuk bay."
            />
          )}
          {kind === 'susu_siap' && (
            <TankChoice dg={dg} need={truck.received_volume_l ?? truck.planned_volume_l} raw={raw} choices={choices} value={tank} onChange={setTank} />
          )}
          {kind === 'susu_siap' && truck.susu_siap.jam && (
            <Field
              label="Perkiraan selesai degassing"
              value={jamWib(truck.susu_siap.jam)}
              icon={Milk}
              note="Susu masuk pasokan setelah disimpan. Bay bebas 10 menit kemudian."
            />
          )}
        </div>
      </div>
    </Dialog>
  )
}
