import { useState } from 'react'
import { useLoaderData, useRevalidator } from 'react-router'
import { CalendarDays, ChevronLeft, ChevronRight, Milk, Navigation, TriangleAlert } from 'lucide-react'
import { ButtonLink, Card, CardTitle, MachineImg, Pill } from '@/components/ui/primitives'
import { PageHeader } from '@/components/ui/PageHeader'
import { ExcelUpload } from '@/components/ExcelUpload'
import { ImportErrors } from '@/components/ImportErrors'
import { api, errorText, type RowError, type Trip } from '@/lib/api'
import { cn } from '@/lib/cn'
import { addDays, hariLabel, jamWib, num } from '@/lib/format'
import { DEMO_DAY } from '@/mocks/plant'
import { useToast } from '@/stores/toast'
import type { WeekData } from './loaders'

const isoDay = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Jakarta' })
/** Hari produksi (mulai 06.00 WIB) dari ETA surat jalan, sama dengan backend. */
const productionDay = (iso: string) => isoDay.format(new Date(new Date(iso).getTime() - 6 * 3_600_000))

interface Upload {
  file: string
  ok: boolean
  meta: string
  errors: RowError[]
}

function TripCard({ t }: { t: Trip }) {
  return (
    <div className="flex flex-col gap-1 rounded-2xl bg-white p-3 ring-1 ring-line">
      <span className="flex items-center gap-2">
        <MachineImg file="truk.png" alt="" className="h-4 w-10" />
        <span className="text-sm font-extrabold">SJ {jamWib(t.eta_delivery_note)}</span>
      </span>
      <span className="text-xs font-semibold text-muted">
        {t.delivery_id} · {t.farm_id} · {num(t.planned_volume_l)} L
      </span>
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
    </div>
  )
}

export function JadwalTrukPage() {
  const { trips, error, mulai } = useLoaderData() as WeekData
  const { revalidate } = useRevalidator()
  const push = useToast((s) => s.push)
  const [upload, setUpload] = useState<Upload | null>(null)
  const days = Array.from({ length: 7 }, (_, i) => addDays(mulai, i))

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
      <Card>
        <CardTitle
          icon={CalendarDays}
          title={`Minggu ${hariLabel(days[0])} – ${hariLabel(days[6])} Nov`}
          sub="Jam SJ = ETA surat jalan. Biru = perkiraan tiba LactIQ (rentang 80%). Hijau = perkiraan susu siap dipakai."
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
    </div>
  )
}
