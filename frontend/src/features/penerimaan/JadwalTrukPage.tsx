import { useState } from 'react'
import { CalendarDays, Navigation, Pencil } from 'lucide-react'
import { Button, Card, CardTitle, MachineImg, Pill, ReasonChips } from '@/components/ui/primitives'
import { Dialog } from '@/components/ui/Dialog'
import { PageHeader } from '@/components/ui/PageHeader'
import { ExcelUpload } from '@/components/ExcelUpload'
import { cn } from '@/lib/cn'
import { num } from '@/lib/format'
import { FARM_HISTORY, WEEK_DAYS, type CalendarTrip } from '@/mocks/trucks'
import { useReceiving } from '@/stores/receiving'
import { useToast } from '@/stores/toast'

const addMin = (hhmm: string, m: number) => {
  const [h, mm] = hhmm.split('.').map(Number)
  const t = h * 60 + mm + m
  return `${String(Math.floor(t / 60)).padStart(2, '0')}.${String(t % 60).padStart(2, '0')}`
}

function EditTrip({ trip, onClose }: { trip: CalendarTrip | null; onClose: () => void }) {
  const editTrip = useReceiving((s) => s.editTrip)
  const push = useToast((s) => s.push)
  const [time, setTime] = useState(trip?.time ?? '')
  const [vol, setVol] = useState(trip?.volumeL ?? 0)
  const [reason, setReason] = useState('Farm mengabari')
  const [other, setOther] = useState('')
  const finalReason = reason === 'Lainnya' ? other.trim() : reason
  if (!trip) return null
  return (
    <Dialog
      open
      onClose={onClose}
      icon={Pencil}
      title={`Edit truk · ${trip.truck} ${trip.farm} · ${trip.day} Nov`}
      sub="Hanya kiriman ini yang berubah. Jadwal bulanan lainnya tetap."
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            Batal
          </Button>
          <Button
            disabled={!finalReason}
            onClick={() => {
              editTrip(trip.id, time, vol, finalReason)
              push(`${trip.truck} ${trip.day} diubah ke ${time}. Usulan jadwal dihitung ulang.`, 'info')
              onClose()
            }}
          >
            Simpan perubahan
          </Button>
        </>
      }
    >
      <div className="grid gap-3 sm:grid-cols-2">
        <label className="rounded-2xl bg-bg p-3.5">
          <span className="text-[11px] font-bold tracking-wide text-muted uppercase">Jam tiba</span>
          <input
            value={time}
            onChange={(e) => setTime(e.target.value)}
            className="mt-1 w-full bg-transparent text-xl font-extrabold text-brand outline-none"
            aria-label="Jam tiba"
          />
          <span className="text-xs text-muted">Sebelumnya {trip.time}</span>
        </label>
        <label className="rounded-2xl bg-bg p-3.5">
          <span className="text-[11px] font-bold tracking-wide text-muted uppercase">Volume (L)</span>
          <input
            type="number"
            value={vol}
            onChange={(e) => setVol(Number(e.target.value))}
            className="mt-1 w-full bg-transparent text-xl font-extrabold text-brand outline-none"
            aria-label="Volume"
          />
          <span className="text-xs text-muted">Sebelumnya {num(trip.volumeL)} L</span>
        </label>
      </div>
      <div className="mt-4">
        <div className="mb-2 text-[11px] font-extrabold tracking-wide text-muted uppercase">Alasan</div>
        <ReasonChips
          label="Alasan perubahan"
          options={['Farm mengabari', 'Jalan ditutup', 'Truk rusak', 'Lainnya']}
          value={reason}
          onChange={setReason}
          other={other}
          onOtherChange={setOther}
        />
      </div>
    </Dialog>
  )
}

export function JadwalTrukPage() {
  const calendar = useReceiving((s) => s.calendar)
  const [edit, setEdit] = useState<CalendarTrip | null>(null)

  return (
    <div className="flex flex-col gap-5">
      <PageHeader title="Jadwal truk" sub="November 2026 · acuan penerimaan susu. Tetap bisa diedit kalau ada kejadian." />
      <ExcelUpload
        template="template-jadwal-truk.xlsx"
        drop="Seret file Excel jadwal truk ke sini"
        file="Jadwal_Truk_Nov2026.xlsx"
        meta="6 farm · 124 kiriman sebulan"
      />
      <Card>
        <CardTitle
          icon={CalendarDays}
          title="Minggu 9–15 Nov"
          sub="Klik kiriman untuk mengedit."
          right={
            <Pill tone="brand" icon={Navigation}>
              ETA = perkiraan tiba dari riwayat per farm
            </Pill>
          }
        />
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4 xl:grid-cols-7">
          {WEEK_DAYS.map((d) => (
            <div key={d} className={cn('flex flex-col gap-2 rounded-3xl p-3', d === 'Rab 11' ? 'bg-brand-soft ring-2 ring-brand' : 'bg-bg')}>
              <div className="flex items-center justify-between text-sm font-extrabold">
                {d}
                {d === 'Rab 11' && <Pill tone="brand">Hari ini</Pill>}
              </div>
              {calendar
                .filter((c) => c.day === d)
                .map((c) => {
                  const h = FARM_HISTORY[c.farm]
                  const late = h.lateMin >= 10
                  return (
                    <button
                      key={c.id}
                      type="button"
                      onClick={() => setEdit(c)}
                      className={cn(
                        'flex cursor-pointer flex-col gap-1 rounded-2xl bg-white p-3 text-left ring-1 transition hover:ring-brand',
                        c.edited ? 'ring-2 ring-warn-dot' : 'ring-line',
                      )}
                    >
                      <span className="flex items-center gap-2">
                        <MachineImg file="truk.png" alt="" className="h-4 w-10" />
                        <span className={cn('text-sm font-extrabold', c.edited ? 'text-warn' : 'text-brand')}>
                          {c.time}
                          {c.edited && ' · diedit'}
                        </span>
                      </span>
                      <span className="text-xs font-semibold text-muted">
                        {c.truck} · {c.farm} · {num(c.volumeL)} L
                      </span>
                      <span
                        className={cn(
                          'inline-flex w-fit items-center gap-1 rounded-md px-1.5 py-0.5 text-[10px] font-bold',
                          late ? 'bg-warn-soft text-warn' : 'bg-brand-soft text-brand',
                        )}
                      >
                        <Navigation className="size-2.5" aria-hidden />
                        ETA {addMin(c.time, h.lateMin)} ± {h.spreadMin} mnt
                      </span>
                    </button>
                  )
                })}
            </div>
          ))}
        </div>
      </Card>
      <EditTrip key={edit?.id ?? 'none'} trip={edit} onClose={() => setEdit(null)} />
    </div>
  )
}
