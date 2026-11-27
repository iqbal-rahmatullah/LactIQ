import { useState } from 'react'
import { useLoaderData, useRevalidator } from 'react-router'
import { CalendarClock, CalendarDays, ChevronLeft, ChevronRight, CircleCheck, Hourglass, Milk, Navigation, TriangleAlert } from 'lucide-react'
import { Banner, Button, ButtonLink, Card, CardTitle, MachineImg, Pill } from '@/components/ui/primitives'
import { PageHeader } from '@/components/ui/PageHeader'
import { ExcelUpload } from '@/components/ExcelUpload'
import { ImportErrors } from '@/components/ImportErrors'
import { api, errorText, type BayPlan, type RowError, type Trip } from '@/lib/api'
import { cn } from '@/lib/cn'
import { addDays, hariLabel, jamWib, num } from '@/lib/format'
import { DEMO_DAY } from '@/mocks/plant'
import { useClock } from '@/stores/clock'
import { useToast } from '@/stores/toast'
import { BayPlanDialog } from './BayPlanDialog'
import { bayClash, bayWait, durasi, productionDay, shiftedBy } from './bayPlan'
import type { WeekData } from './loaders'

interface Upload {
  file: string
  ok: boolean
  meta: string
  errors: RowError[]
}

function TripCard({ t }: { t: Trip }) {
  const wait = bayWait(t)
  const moved = shiftedBy(t)
  return (
    <div className="flex flex-col gap-1 rounded-2xl bg-white p-3 ring-1 ring-line">
      <span className="flex items-center gap-2">
        <MachineImg file="truk.png" alt="" className="h-4 w-10" />
        <span className="text-sm font-extrabold">SJ {jamWib(t.eta_delivery_note)}</span>
      </span>
      <span className="text-xs font-semibold text-muted">
        {t.delivery_id} · {t.farm_id} · {num(t.planned_volume_l)} L
      </span>
      {moved !== null && (
        <span className="inline-flex w-fit items-center gap-1 rounded-md bg-violet-soft px-1.5 py-0.5 text-[10px] font-bold text-violet">
          <CalendarClock className="size-2.5" aria-hidden />
          Berangkat {jamWib(t.planned_departure_time)} (mundur {durasi(moved)})
        </span>
      )}
      {t.tiba.jam && (
        <span className="inline-flex w-fit items-center gap-1 rounded-md bg-brand-soft px-1.5 py-0.5 text-[10px] font-bold text-brand">
          <Navigation className="size-2.5" aria-hidden />
          Tiba ≈ {jamWib(t.tiba.jam)}
          {t.tiba_rentang && ` (${jamWib(t.tiba_rentang[0])}–${jamWib(t.tiba_rentang[1])})`}
        </span>
      )}
      {t.susu_siap.jam && (
        <span className="inline-flex w-fit items-center gap-1 rounded-md bg-ok-soft px-1.5 py-0.5 text-[10px] font-bold text-ok">
          <Milk className="size-2.5" aria-hidden />
          Susu siap ≈ {jamWib(t.susu_siap.jam)}
        </span>
      )}
      {wait !== null && wait >= 1 && (
        <span className="inline-flex w-fit items-center gap-1 rounded-md bg-warn-soft px-1.5 py-0.5 text-[10px] font-bold text-warn">
          <Hourglass className="size-2.5" aria-hidden />
          Antre bay ≈ {durasi(Math.round(wait))}
        </span>
      )}
    </div>
  )
}

export function JadwalTrukPage() {
  const { trips, error, mulai } = useLoaderData() as WeekData
  const { revalidate } = useRevalidator()
  const push = useToast((s) => s.push)
  const [upload, setUpload] = useState<Upload | null>(null)
  const [plan, setPlan] = useState<BayPlan | null>(null)
  const [checking, setChecking] = useState(false)
  const days = Array.from({ length: 7 }, (_, i) => addDays(mulai, i))
  const clash = bayClash(trips)

  /** Usulan jam berangkat supaya bay tidak bentrok; `quiet` = jangan buka dialog kalau aman.
   *  Jam demo dikirim: truk yang jadwal berangkatnya sudah lewat tidak ikut digeser. */
  async function checkBays(from: string, to: string, quiet = false) {
    setChecking(true)
    const query = { mulai: from, sampai: to, sekarang: useClock.getState().iso }
    const res = await api.GET('/api/truck-schedule/bay-plan', { params: { query } }).catch(() => null)
    setChecking(false)
    if (!res?.data) return push(`Antre bay belum bisa dicek: ${errorText(res?.error)}`, 'danger')
    if (quiet && !res.data.bentrok) return push(`Tidak ada truk yang antre bay (${num(res.data.truk)} truk dicek).`, 'ok')
    setPlan(res.data)
  }

  async function send(file: File) {
    const res = await api
      .POST('/api/truck-schedule/import', {
        body: { file: '' },
        bodySerializer: () => {
          const fd = new FormData()
          fd.append('file', file)
          return fd
        },
      })
      .catch(() => null)
    if (res?.data) {
      const d = res.data
      setUpload({
        file: file.name,
        ok: true,
        meta: `${num(d.jumlah)} truk · hari ${d.hari_mulai} s/d ${d.hari_selesai}${d.diganti ? ` · ${num(d.diganti)} trip lama diganti` : ''}`,
        errors: [],
      })
      push(`Jadwal truk tersimpan: ${num(d.jumlah)} truk. LactIQ menghitung perkiraan tiap truk.`, 'ok')
      revalidate()
      await checkBays(d.hari_mulai, d.hari_selesai, true)
      return
    }
    const err = res?.error
    const rows = err && 'baris' in err ? err.baris : []
    setUpload({ file: file.name, ok: false, meta: errorText(err), errors: rows })
  }

  return (
    <div className="flex flex-col gap-5">
      <PageHeader title="Jadwal truk" sub="Upload Excel jadwal truk sebulan (kolom sama dengan file mitra). LactIQ menghitung perkiraan tiap truk." />
      <ExcelUpload
        template="template-jadwal-truk.xlsx"
        drop="Seret file Excel jadwal truk ke sini"
        file={upload?.file ?? 'Belum ada file diunggah'}
        meta={upload?.meta ?? `${num(trips.length)} truk di minggu ini`}
        ok={upload?.ok ?? true}
        status={
          upload ? (upload.ok ? 'Tersimpan semua' : upload.errors.length ? `${upload.errors.length} masalah di file` : 'Tidak tersimpan') : 'Siap diunggah'
        }
        onFile={send}
      />
      {upload && !upload.ok && upload.errors.length > 0 && <ImportErrors rows={upload.errors} />}
      {error && (
        <Card className="flex items-start gap-3 bg-danger-soft text-danger">
          <TriangleAlert className="mt-0.5 size-5 shrink-0" aria-hidden />
          <p className="text-sm font-semibold">Jadwal belum bisa dimuat: {error}. Pastikan backend LactIQ berjalan.</p>
        </Card>
      )}
      {trips.length > 0 &&
        (clash.truk ? (
          <Banner
            tone="warn"
            icon={Hourglass}
            title={`${num(clash.truk)} truk diperkirakan antre bay minggu ini`}
            actions={
              <Button icon={CalendarClock} size="sm" disabled={checking} onClick={() => checkBays(days[0], days[6])}>
                {checking ? 'Menghitung…' : 'Atur jam berangkat'}
              </Button>
            }
          >
            Total {durasi(clash.menit)} menunggu bay di pabrik. LactIQ bisa memundurkan jam berangkat truk yang belum berangkat supaya tiba tepat saat bay
            kosong.
          </Banner>
        ) : (
          <Banner tone="ok" icon={CircleCheck} title="Tidak ada truk yang antre bay minggu ini">
            {clash.digeser
              ? `${num(clash.digeser)} truk berangkat lebih lambat dari jadwal awal supaya bay tidak bentrok.`
              : 'Setiap truk tiba saat bay kosong.'}
          </Banner>
        ))}
      <Card>
        <CardTitle
          icon={CalendarDays}
          title={`Minggu ${hariLabel(days[0])} – ${hariLabel(days[6])} Nov`}
          sub="Jam SJ = ETA surat jalan. Biru = perkiraan tiba LactIQ (rentang 80%). Hijau = perkiraan susu siap dipakai. Kuning = perkiraan antre bay. Ungu = berangkat lebih lambat dari jadwal awal."
          right={
            <span className="flex flex-wrap gap-2">
              <ButtonLink to={`?mulai=${addDays(mulai, -7)}`} variant="secondary" size="sm" icon={ChevronLeft}>
                Minggu lalu
              </ButtonLink>
              <ButtonLink to={`?mulai=${addDays(mulai, 7)}`} variant="secondary" size="sm" icon={ChevronRight}>
                Minggu depan
              </ButtonLink>
            </span>
          }
        />
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4 xl:grid-cols-7">
          {days.map((d) => {
            const list = trips.filter((t) => productionDay(t.eta_delivery_note) === d)
            return (
              <div key={d} className={cn('flex flex-col gap-2 rounded-3xl p-3', d === DEMO_DAY ? 'bg-brand-soft ring-2 ring-brand' : 'bg-bg')}>
                <div className="flex flex-wrap items-center justify-between gap-1 text-sm font-extrabold">
                  {hariLabel(d)}
                  {d === DEMO_DAY ? <Pill tone="brand">Hari ini</Pill> : <span className="text-xs font-bold text-muted">{list.length} truk</span>}
                </div>
                {list.length ? list.map((t) => <TripCard key={t.delivery_id} t={t} />) : <p className="text-xs text-muted">Belum ada truk</p>}
              </div>
            )
          })}
        </div>
      </Card>
      {plan && (
        <BayPlanDialog
          key={`${plan.mulai}-${plan.sampai}-${plan.antre_mnt}`}
          plan={plan}
          onClose={() => setPlan(null)}
          onApplied={() => {
            setPlan(null)
            revalidate()
          }}
        />
      )}
    </div>
  )
}
