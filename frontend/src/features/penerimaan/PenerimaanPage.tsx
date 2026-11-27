import { useState, type ReactNode } from 'react'
import { Link, useLoaderData, useRevalidator } from 'react-router'
import type { LucideIcon } from 'lucide-react'
import {
  Ban,
  CalendarDays,
  CircleCheck,
  CircleX,
  FastForward,
  FlaskConical,
  Milk,
  Route,
  Scale,
  TestTube,
  TriangleAlert,
  Truck as TruckIcon,
  Warehouse,
  Wind,
} from 'lucide-react'
import { Button, ButtonLink, Card, CardTitle, Kpi, MachineImg, Pill, Segmented } from '@/components/ui/primitives'
import { PageHeader } from '@/components/ui/PageHeader'
import { Stepper } from '@/components/ui/Stepper'
import { api, errorText, type Trip } from '@/lib/api'
import { cn } from '@/lib/cn'
import { jamWib, liter, num } from '@/lib/format'
import { clockLabel, useClock } from '@/stores/clock'
import { useMilkAlert } from '@/stores/milkAlert'
import { useToast } from '@/stores/toast'
import type { TripsData } from './loaders'
import { TruckDialog, type DialogKind } from './TruckDialogs'
import { advanceBay, BAYS, busyBaysAt, byPlan, nextStage, routeOf, STAGES, stationOf, tabOf, truckSteps, type Station, type StageKey, type TripTab } from './truckSteps'
import { TruckStatusPill } from './truckStatus'

const LABEL = Object.fromEntries(STAGES) as Record<StageKey, string>
const ICON: Record<StageKey, LucideIcon> = {
  berangkat: Route,
  tiba: TruckIcon,
  timbang_masuk: Scale,
  sampel_mulai: TestTube,
  sampel_selesai: TestTube,
  lab_lolos: FlaskConical,
  masuk_bay: Warehouse,
  degassing_mulai: Wind,
  susu_siap: Milk,
  timbang_keluar: Scale,
}

const range = (r: [string, string] | null) => (r ? ` (${jamWib(r[0])}–${jamWib(r[1])})` : '')
const when = (s: Trip['tiba']) => (s.jam ? `${s.asli ? '' : '≈ '}${jamWib(s.jam)}` : '—')
const officialL = (ts: Trip[]) => ts.reduce((a, t) => a + (t.received_volume_l ?? 0), 0)
const gone = (t: Trip) => t.status === 'ditolak' || t.status === 'tidak_datang'

const LANES = [
  { bays: ['UB-01', 'UB-02'], dg: 'DG-01', tujuan: 'Tangki susu mentah', mesin: 'RMT-01/02/03', img: 'tangki-65.png' },
  { bays: ['UB-03', 'UB-04'], dg: 'DG-02', tujuan: 'Langsung thermizer', mesin: 'TH-01/02', img: 'thermizer.png' },
]

const TABS: { value: TripTab; label: string }[] = [
  { value: 'jalan', label: 'Di jalan' },
  { value: 'pabrik', label: 'Di pabrik' },
  { value: 'selesai', label: 'Selesai' },
  { value: 'masalah', label: 'Bermasalah' },
]

type Open = (t: Trip, kind: DialogKind) => void

/** `narrow`: tombol boleh turun baris di kartu stasiun yang sempit (tanpa memotong teks). */
function Actions({ t, onOpen, size = 'sm', narrow }: { t: Trip; onOpen: Open; size?: 'sm' | 'md'; narrow?: boolean }) {
  const next = nextStage(t)
  if (!next || byPlan(t)) return null
  const fit = narrow ? 'h-auto min-h-9 shrink py-1.5 text-left' : undefined
  return (
    <span className="flex flex-wrap gap-1.5">
      <Button
        size={size}
        className={fit}
        variant={t.status === 'telat' ? 'danger' : next === 'berangkat' || next === 'tiba' ? 'primary' : 'soft'}
        icon={ICON[next]}
        onClick={() => onOpen(t, next)}
        title={t.status === 'telat' ? 'Lewat perkiraan. Klik saat kejadian terjadi; perkiraan dihitung ulang dari jam asli.' : undefined}
      >
        {LABEL[next]}
      </Button>
      {t.status === 'telat' && !t.tiba.asli && (
        <Button size={size} variant="secondary" icon={Ban} className={fit} onClick={() => onOpen(t, 'tidak_datang')}>
          Tidak datang
        </Button>
      )}
    </span>
  )
}

function EarlyPill({ t }: { t: Trip }) {
  if (!t.lebih_awal_mnt) return null
  return (
    <Pill tone="ok" icon={FastForward}>
      {t.dimajukan ? `Dimajukan ke ${t.bay_pesanan ?? 'bay'}` : `Lebih awal ${t.lebih_awal_mnt} mnt`}
    </Pill>
  )
}

/** Truk tiba lebih awal + ada bay kosong: tawarkan bay itu sekarang (keputusan PPIC dicatat). */
function AdvanceCard({ t, busyBays, onDone }: { t: Trip; busyBays: Record<string, string>; onDone: () => void }) {
  const now = useClock((s) => s.iso)
  const push = useToast((s) => s.push)
  const [hidden, setHidden] = useState(false)
  const [saving, setSaving] = useState(false)
  const bay = advanceBay(t, busyBays)
  if (!bay || hidden) return null
  const advance = async () => {
    setSaving(true)
    const res = await api
      .POST('/api/truck-trips/{delivery_id}/events', {
        params: { path: { delivery_id: t.delivery_id }, query: { sekarang: now } },
        body: { jenis: 'majukan', bay_id: bay },
      })
      .catch(() => null)
    setSaving(false)
    if (!res?.data) return push(errorText(res?.error), 'danger')
    push(`${t.delivery_id} dimajukan: ${bay} dipesan untuk truk ini. Perkiraan susu siap dihitung ulang.`, 'ok')
    onDone()
  }
  return (
    <div className="mt-3 flex flex-wrap items-center gap-3 rounded-2xl bg-ok-soft p-3 ring-1 ring-ok/30">
      <FastForward className="size-5 shrink-0 text-ok" aria-hidden />
      <p className="min-w-48 flex-1 text-[13px]">
        <b className="text-ok">Rekomendasi: majukan susu.</b> {t.delivery_id} tiba {t.lebih_awal_mnt} mnt lebih awal dan {bay} kosong sekarang. Pesan {bay}{' '}
        untuk truk ini supaya susu siap lebih cepat.
      </p>
      <span className="flex gap-1.5">
        <Button size="sm" icon={FastForward} disabled={saving} onClick={advance}>
          Majukan
        </Button>
        <Button size="sm" variant="secondary" onClick={() => setHidden(true)}>
          Abaikan
        </Button>
      </span>
    </div>
  )
}

function Stop({ icon: Icon, title, sub, busy, children }: { icon: LucideIcon; title: string; sub?: string; busy?: boolean; children: ReactNode }) {
  return (
    <div className={cn('flex flex-col gap-2 rounded-2xl bg-white p-3 ring-1', busy ? 'ring-brand' : 'ring-line')}>
      <div className="flex items-center gap-1.5 text-xs font-extrabold">
        <Icon className="size-4 shrink-0 text-brand" aria-hidden />
        {title}
      </div>
      {sub && <p className="-mt-1 text-[11px] text-muted">{sub}</p>}
      {children}
    </div>
  )
}

function Here({ trips, detail, onOpen }: { trips: Trip[]; detail: (t: Trip) => string; onOpen: Open }) {
  if (!trips.length) return <p className="text-[11px] text-muted">Kosong</p>
  return trips.map((t) => (
    <div key={t.delivery_id} className="flex flex-col gap-1.5 rounded-xl bg-bg p-2">
      <span className="text-[11px] font-extrabold">
        {t.delivery_id} · {t.farm_id}
      </span>
      <span className="text-[11px] text-muted">{detail(t)}</span>
      <Actions t={t} onOpen={onOpen} narrow />
    </div>
  ))
}

function Road({ trips, onOpen }: { trips: Trip[]; onOpen: Open }) {
  const nowIso = useClock((s) => s.iso)
  const onRoad = trips.filter((t) => stationOf(t) === 'jalan')
  const waiting = trips.filter((t) => stationOf(t) === 'belum')
  const progress = (t: Trip) => {
    const a = new Date(t.berangkat.jam ?? nowIso).getTime()
    const b = new Date(t.tiba.jam ?? nowIso).getTime()
    return Math.min(1, Math.max(0, (new Date(nowIso).getTime() - a) / Math.max(1, b - a)))
  }
  return (
    <div className="rounded-3xl bg-bg p-3 sm:p-4">
      <span className="rounded-full bg-idle px-3 py-1 text-[11px] font-extrabold text-white">DI JALAN · {onRoad.length} truk</span>
      {onRoad.length > 0 ? (
        <div className="mt-3 grid gap-2.5 sm:grid-cols-2 xl:grid-cols-3">
          {onRoad.map((t) => (
            <div key={t.delivery_id} className={cn('rounded-2xl bg-white p-3 ring-2', t.status === 'telat' ? 'ring-danger' : 'ring-line')}>
              <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs font-extrabold">
                {t.delivery_id} · {t.farm_id}
                <span className={t.status === 'telat' ? 'text-danger' : 'text-brand'}>
                  tiba ≈ {t.tiba.jam ? jamWib(t.tiba.jam) : '—'}
                  {range(t.tiba_rentang)}
                </span>
              </div>
              <div className="mt-2 flex items-center gap-2 text-[10px] font-extrabold text-idle">
                Farm
                <div className="relative h-7 flex-1 rounded-full bg-slate-500">
                  <div className="absolute inset-x-3 top-1/2 h-0.5 -translate-y-1/2 bg-[repeating-linear-gradient(90deg,#fff_0_10px,transparent_10px_20px)]" />
                  <span className="absolute top-1/2 -translate-y-1/2" style={{ left: `calc(${progress(t)} * (100% - 3.5rem))` }}>
                    <MachineImg file="truk.png" alt="" className="h-6 w-14 drop-shadow" />
                  </span>
                </div>
                Gerbang
              </div>
              <div className="mt-2">
                <Actions t={t} onOpen={onOpen} />
              </div>
            </div>
          ))}
        </div>
      ) : (
        <p className="mt-3 text-xs text-muted">Tidak ada truk di jalan sekarang.</p>
      )}
      {waiting.length > 0 && (
        <div className="mt-3 flex flex-wrap items-center gap-2">
          {waiting.slice(0, 3).map((t) => (
            <span key={t.delivery_id} className="flex flex-wrap items-center gap-2 rounded-2xl bg-white/80 px-3 py-2 text-xs ring-1 ring-line">
              <MachineImg file="truk.png" alt="" className="h-5 w-12 opacity-50" />
              <b>{t.delivery_id}</b> belum berangkat · jadwal {jamWib(t.planned_departure_time)}
              <Actions t={t} onOpen={onOpen} />
            </span>
          ))}
          {waiting.length > 3 && <span className="text-xs font-bold text-muted">+{waiting.length - 3} truk lagi di tab Di jalan</span>}
        </div>
      )}
    </div>
  )
}

function BayCard({ bay, trips, busyBays, onOpen }: { bay: string; trips: Trip[]; busyBays: Record<string, string>; onOpen: Open }) {
  const inBay = trips.find((t) => ['bay', 'degassing'].includes(stationOf(t)) && t.bay_id === bay)
  const booked = trips.find((t) => t.bay_pesanan === bay && !t.masuk_bay.asli && !gone(t) && !byPlan(t))
  const [label, id, tone] = inBay
    ? ['terisi', inBay.delivery_id, 'text-brand']
    : busyBays[bay]
      ? [busyBays[bay], null, 'text-warn']
      : booked
        ? ['dipesan', booked.delivery_id, 'text-violet']
        : ['kosong', null, 'text-ok']
  return (
    <div className="flex flex-col gap-1.5 rounded-2xl bg-white p-2.5 ring-1 ring-line">
      <MachineImg file={inBay ? 'bay.png' : 'bay-kosong.png'} alt="" className="h-10 w-full" />
      <span className="text-[11px] font-extrabold">{bay}</span>
      <span className={cn('text-[11px] font-bold', tone)}>
        {label}
        {id && <span className="block whitespace-nowrap">{id}</span>}
      </span>
      {inBay && stationOf(inBay) === 'bay' && <Actions t={inBay} onOpen={onOpen} narrow />}
    </div>
  )
}

function ProcessMap({ trips, busyBays, onOpen }: { trips: Trip[]; busyBays: Record<string, string>; onOpen: Open }) {
  const at = (s: Station) => trips.filter((t) => stationOf(t) === s)
  const sampling = at('sampel')
  const done = at('selesai')
  const dropped = trips.filter(gone)
  return (
    <Card>
      <CardTitle
        icon={Route}
        title="Alur proses hari ini"
        sub="Setiap stasiun menampilkan truk yang sedang ada di sana. Tombol di kartu truk = langkah berikutnya; jam tercatat otomatis saat diklik."
      />
      <Road trips={trips} onOpen={onOpen} />
      <div className="mt-3 rounded-3xl bg-ok-soft p-3 sm:p-4">
        <span className="rounded-full bg-ok px-3 py-1 text-[11px] font-extrabold text-white">DI PABRIK</span>
        <div className="mt-3 grid gap-2.5 sm:grid-cols-2 xl:grid-cols-4">
          <Stop icon={Scale} title="1 · Gerbang & timbang masuk" busy={at('timbang').length > 0}>
            <Here trips={at('timbang')} detail={(t) => `tiba ${when(t.tiba)}`} onOpen={onOpen} />
          </Stop>
          <Stop icon={TestTube} title="2 · Titik sampel" sub={`${sampling.filter((t) => t.sampel_mulai.asli).length}/2 titik dipakai`} busy={sampling.length > 0}>
            <Here
              trips={sampling}
              detail={(t) => (t.sampel_mulai.asli ? `ambil sampel sejak ${when(t.sampel_mulai)}` : `antre titik sampel · mulai ${when(t.sampel_mulai)}`)}
              onOpen={onOpen}
            />
          </Stop>
          <Stop icon={FlaskConical} title="3 · Lab QC" sub="Bongkar hanya setelah lab lolos" busy={at('lab').length > 0}>
            <Here trips={at('lab')} detail={(t) => `hasil ${when(t.lab_lolos)}`} onOpen={onOpen} />
          </Stop>
          <Stop icon={Warehouse} title="4 · Antre bay" sub="Lolos lab, menunggu bay pesanan" busy={at('antre_bay').length > 0}>
            <Here trips={at('antre_bay')} detail={(t) => `bay pesanan ${t.bay_pesanan ?? t.bay_id ?? '—'} · masuk ${when(t.masuk_bay)}`} onOpen={onOpen} />
          </Stop>
        </div>
        <div className="mt-2.5 grid gap-2.5 xl:grid-cols-2">
          {LANES.map((lane) => {
            const degassing = at('degassing').filter((t) => routeOf(t.bay_id)?.dg === lane.dg)
            const delivered = trips.filter((t) => t.susu_siap.asli && routeOf(t.bay_id)?.dg === lane.dg)
            return (
              <div key={lane.dg} className="rounded-2xl bg-white/60 p-2.5 ring-1 ring-line">
                <p className="text-[11px] font-extrabold text-muted">
                  5 · {lane.bays.join('/')} → {lane.dg} → {lane.tujuan.toLowerCase()}
                </p>
                <div className="mt-2 grid gap-2 sm:grid-cols-[1.4fr_1fr_1fr]">
                  <div className="grid grid-cols-2 gap-2">
                    {lane.bays.map((b) => (
                      <BayCard key={b} bay={b} trips={trips} busyBays={busyBays} onOpen={onOpen} />
                    ))}
                  </div>
                  <Stop icon={Wind} title={`Degasser ${lane.dg}`} busy={degassing.length > 0}>
                    <MachineImg file="degasser.png" alt="" className="h-10 w-full" />
                    <Here trips={degassing} detail={(t) => `selesai ${when(t.susu_siap)}`} onOpen={onOpen} />
                  </Stop>
                  <Stop icon={Milk} title={lane.tujuan} sub={lane.mesin}>
                    <MachineImg file={lane.img} alt="" className="h-10 w-full" />
                    <span className="text-[11px] font-bold">
                      {delivered.length} truk · {liter(delivered.reduce((a, t) => a + (t.received_volume_l ?? t.planned_volume_l), 0))} hari ini
                    </span>
                  </Stop>
                </div>
              </div>
            )
          })}
        </div>
        <div className="mt-2.5 grid gap-2.5 sm:grid-cols-3">
          <Stop icon={Scale} title="6 · Timbang keluar" sub="Volume resmi = timbang masuk − timbang keluar" busy={at('keluar').length > 0}>
            <Here trips={at('keluar')} detail={(t) => `selesai degassing ${when(t.susu_siap)} · timbang keluar ${when(t.timbang_keluar)}`} onOpen={onOpen} />
          </Stop>
          <Stop icon={CircleCheck} title="Selesai hari ini">
            <span className="text-[11px] font-bold">
              {done.length} truk · volume resmi {liter(officialL(done))}
            </span>
          </Stop>
          <Stop icon={CircleX} title="Tidak dibongkar">
            {dropped.length ? (
              <span className="flex flex-wrap gap-1.5">
                {dropped.map((t) => (
                  <Pill key={t.delivery_id} tone="danger">
                    {t.delivery_id} · {t.status === 'ditolak' ? 'tidak lolos lab' : 'tidak datang'}
                  </Pill>
                ))}
              </span>
            ) : (
              <p className="text-[11px] text-muted">Belum ada</p>
            )}
          </Stop>
        </div>
      </div>
    </Card>
  )
}

function TruckCard({ t, busyBays, onOpen, onDone }: { t: Trip; busyBays: Record<string, string>; onOpen: Open; onDone: () => void }) {
  const bay = t.bay_id ?? t.bay_pesanan
  const route = gone(t) ? null : routeOf(bay)
  const facts = [
    `${num(t.planned_volume_l)} L rencana`,
    `ETA surat jalan ${jamWib(t.eta_delivery_note)}`,
    t.tiba.jam && `tiba ${when(t.tiba)}${t.tiba.asli ? '' : range(t.tiba_rentang)}`,
    t.susu_siap.jam && `susu siap ${when(t.susu_siap)}`,
  ].filter(Boolean)
  return (
    <li className="rounded-3xl bg-bg p-4">
      <div className="flex flex-wrap items-center gap-3">
        <MachineImg file="truk.png" alt="" className="h-8 w-20" />
        <div className="min-w-0 flex-[1_1_16rem]">
          <div className="flex flex-wrap items-center gap-2">
            <span className="font-extrabold">
              {t.delivery_id} · {t.farm_id}
            </span>
            <TruckStatusPill status={t.status} />
            <EarlyPill t={t} />
          </div>
          <p className="mt-0.5 text-xs text-muted">{facts.join(' · ')}</p>
        </div>
        <Actions t={t} onOpen={onOpen} size="md" />
      </div>
      <Stepper steps={truckSteps(t)} className="mt-3" />
      {(route || t.received_volume_l !== null) && (
        <div className="mt-3 flex flex-wrap gap-2">
          {route && (
            <Pill tone="brand" icon={Route}>
              {t.masuk_bay.asli ? bay : `${bay} (${t.bay_pesanan ? 'pesanan' : 'perkiraan'})`} → {route.dg} → {route.tujuan}
            </Pill>
          )}
          {t.received_volume_l !== null && (
            <Pill tone="ok" icon={Milk}>
              Volume resmi {liter(t.received_volume_l)} · selisih {t.received_volume_l >= t.planned_volume_l ? '+' : ''}
              {num(t.received_volume_l - t.planned_volume_l)} L
            </Pill>
          )}
        </div>
      )}
      {gone(t) && (
        <p className="mt-3 flex items-start gap-2 rounded-2xl bg-danger-soft p-3 text-[13px] font-semibold text-danger">
          <TriangleAlert className="mt-0.5 size-4 shrink-0" aria-hidden />
          {t.status === 'ditolak' ? 'Tidak lolos lab' : 'Tidak datang'}: {num(t.planned_volume_l)} L tidak masuk pasokan susu minggu ini.
        </p>
      )}
      {byPlan(t) && <p className="mt-3 text-xs text-muted">Tanpa catatan tombol: dianggap berjalan sesuai rencana.</p>}
      <AdvanceCard t={t} busyBays={busyBays} onDone={onDone} />
    </li>
  )
}

function TruckList({ trips, busyBays, onOpen, onDone }: { trips: Trip[]; busyBays: Record<string, string>; onOpen: Open; onDone: () => void }) {
  const count = (tab: TripTab) => trips.filter((t) => tabOf(t) === tab).length
  const [tab, setTab] = useState<TripTab>(() => (count('pabrik') ? 'pabrik' : count('masalah') ? 'masalah' : 'jalan'))
  const shown = trips.filter((t) => tabOf(t) === tab)
  return (
    <Card>
      <CardTitle
        icon={TruckIcon}
        title="Truk hari ini"
        sub="Jam tanpa tanda = jam asli dari tombol. Jam bertanda ≈ = perkiraan LactIQ (model ML + simulasi antrean), dihitung ulang setiap tombol ditekan."
      />
      <Segmented
        label="Tahap truk"
        value={tab}
        onChange={setTab}
        className="grid w-full grid-cols-2 sm:inline-flex sm:w-auto"
        options={TABS.map((o) => ({ ...o, label: `${o.label} ${count(o.value)}`, tone: o.value === 'masalah' && count('masalah') ? 'danger' : undefined }))}
      />
      {shown.length ? (
        <ul className="mt-3 flex flex-col gap-3">
          {shown.map((t) => (
            <TruckCard key={t.delivery_id} t={t} busyBays={busyBays} onOpen={onOpen} onDone={onDone} />
          ))}
        </ul>
      ) : (
        <p className="mt-3 text-sm text-muted">Tidak ada truk di tahap ini.</p>
      )}
    </Card>
  )
}

export function PenerimaanPage() {
  const { trips, error } = useLoaderData() as TripsData
  const { revalidate: reload } = useRevalidator()
  const cek = useMilkAlert((s) => s.cek)
  // Setiap tombol truk: muat ulang truk + cek ulang kecukupan susu minggu ini (alert global).
  const revalidate = () => {
    void reload()
    void useMilkAlert.getState().refresh()
  }
  const [open, setOpen] = useState<{ id: string; kind: DialogKind } | null>(null)
  const truck = open ? (trips.find((t) => t.delivery_id === open.id) ?? null) : null
  const onOpen: Open = (t, kind) => setOpen({ id: t.delivery_id, kind })
  const now = useClock((s) => s.iso)
  const busyBays = busyBaysAt(trips, now)
  const weighed = trips.filter((t) => t.received_volume_l !== null)
  const inLab = trips.filter((t) => stationOf(t) === 'lab')
  const nextLab = inLab.flatMap((t) => (!t.lab_lolos.asli && t.lab_lolos.jam ? [t.lab_lolos.jam] : [])).sort()[0]
  const booked = BAYS.filter((b) => !busyBays[b] && trips.some((t) => t.bay_pesanan === b && !t.masuk_bay.asli && !gone(t) && !byPlan(t))).length
  const busy = Object.keys(busyBays).length
  const inTab = (tab: TripTab) => trips.filter((t) => tabOf(t) === tab).length

  return (
    <div className="flex flex-col gap-5">
      <PageHeader
        title="Penerimaan"
        sub={`Truk berangkat, tiba, timbang, uji lab, bongkar di bay, degassing, lalu timbang keluar · ${clockLabel(now)} (jam demo)`}
        actions={
          <ButtonLink to="/penerimaan/jadwal-truk" variant="secondary" icon={CalendarDays}>
            Jadwal truk
          </ButtonLink>
        }
      />
      {error && (
        <Card className="flex items-start gap-3 bg-danger-soft text-danger">
          <TriangleAlert className="mt-0.5 size-5 shrink-0" aria-hidden />
          <p className="text-sm font-semibold">Data truk belum bisa dimuat: {error}. Pastikan backend LactIQ berjalan.</p>
        </Card>
      )}
      {!error && trips.length === 0 && (
        <Card className="flex flex-wrap items-center gap-3">
          <TruckIcon className="size-5 text-brand" aria-hidden />
          <p className="flex-1 text-sm font-semibold">Belum ada truk untuk hari ini. Upload jadwal truk bulanan dulu.</p>
          <ButtonLink to="/penerimaan/jadwal-truk" icon={CalendarDays}>
            Upload jadwal truk
          </ButtonLink>
        </Card>
      )}
      <div className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-3 xl:grid-cols-5">
        <Kpi
          icon={TruckIcon}
          label="Truk hari ini"
          value={`${trips.length}`}
          sub={`${inTab('jalan')} belum tiba · ${inTab('pabrik')} di pabrik · ${inTab('selesai')} selesai`}
        />
        <Kpi icon={Milk} label="Susu diterima" value={liter(officialL(weighed))} sub={`Volume resmi timbang keluar · ${weighed.length} truk`} tone="ok" />
        <Kpi icon={FlaskConical} label="Di lab" value={`${inLab.length}`} sub={nextLab ? `Hasil berikutnya ≈ ${jamWib(nextLab)}` : 'Tidak ada sampel di lab'} tone="lab" />
        <Kpi icon={Warehouse} label="Bay terpakai" value={`${busy}/${BAYS.length}`} sub={`${booked} dipesan · ${BAYS.length - busy - booked} kosong`} tone="warn" />
        {cek && (
          <Link to={`/rencana/kecukupan-susu?minggu=${cek.minggu}`} className="col-span-2 rounded-card lg:col-span-1">
            <Kpi
              icon={cek.cukup ? CircleCheck : TriangleAlert}
              label={`Susu minggu ${cek.minggu}`}
              value={cek.cukup ? 'Cukup' : `Kurang ${liter(-cek.selisih_l)}`}
              sub={cek.cukup ? `Lebih ${liter(cek.selisih_l)} · lihat neraca` : 'Lihat & atasi di Kecukupan susu'}
              tone={cek.cukup ? 'ok' : 'danger'}
              emphasize
            />
          </Link>
        )}
      </div>

      {trips.length > 0 && <ProcessMap trips={trips} busyBays={busyBays} onOpen={onOpen} />}
      {trips.length > 0 && <TruckList trips={trips} busyBays={busyBays} onOpen={onOpen} onDone={revalidate} />}

      <TruckDialog
        key={open ? `${open.id}-${open.kind}` : 'none'}
        truck={truck}
        kind={open?.kind ?? null}
        busyBays={busyBays}
        onClose={() => setOpen(null)}
        onDone={revalidate}
      />
    </div>
  )
}
