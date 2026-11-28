import { useEffect, useState } from 'react'
import { useLoaderData } from 'react-router'
import { CalendarClock, CalendarRange, Crosshair, ServerCrash, Sparkles, Workflow } from 'lucide-react'
import { Gantt } from '@/components/charts/Gantt'
import { Banner, Button, ButtonLink, Card, CardTitle, Pill, Segmented } from '@/components/ui/primitives'
import { PageHeader } from '@/components/ui/PageHeader'
import { PlantDiagram } from '@/features/plant/PlantDiagram'
import { clockAt, hourOf, shortSku, toGantt } from '@/features/rencana/schedule'
import { clockLabel, useClock } from '@/stores/clock'
import { useProduction } from '@/stores/production'
import { DetailPanel } from './DetailPanel'
import { liveState } from './live'
import type { ProduksiData } from './loaders'

type View = 'peta' | 'gantt'

export function ProduksiPage() {
  const { schedule, trips, error } = useLoaderData() as ProduksiData
  const clock = useClock((s) => s.iso)
  const [view, setView] = useState<View>('peta')
  const orderFilter = useProduction((s) => s.orderFilter)
  const setOrderFilter = useProduction((s) => s.setOrderFilter)
  const selectedId = useProduction((s) => s.selectedId)
  const proposal = useProduction((s) => s.proposal)
  const openProposal = useProduction((s) => s.openProposal)
  const running = useProduction((s) => s.running)
  const applyLive = useProduction((s) => s.applyLive)

  useEffect(() => {
    applyLive(liveState(schedule, trips, Object.keys(useProduction.getState().machines), clock))
  }, [schedule, trips, clock, applyLive])

  const now = schedule ? hourOf(schedule, clock) : 0
  const day = Math.max(0, Math.floor(now / 24) * 24)

  return (
    <div className="flex flex-col gap-5">
      <PageHeader
        title="Produksi"
        sub={`${schedule ? `Jadwal V${schedule.id} berlaku` : 'Belum ada jadwal berlaku'} · ${clockLabel(clock)}`}
        actions={
          <>
            <Segmented
              label="Tampilan"
              value={view}
              onChange={setView}
              options={[
                { value: 'peta', label: 'Peta aliran', icon: Workflow },
                { value: 'gantt', label: 'Gantt', icon: CalendarRange },
              ]}
            />
            {schedule && <Pill tone="ok">V{schedule.id} berlaku</Pill>}
          </>
        }
      />

      {error && (
        <Banner tone="danger" icon={ServerCrash} title="Sebagian data belum termuat dari server">
          {error}
        </Banner>
      )}
      {!schedule && !error && (
        <Banner tone="warn" icon={CalendarClock} title="Belum ada jadwal berlaku minggu ini" actions={<ButtonLink to="/rencana">Buka Jadwal blok</ButtonLink>}>
          Status sterilizer, aseptic tank, dan filler mengikuti jadwal yang sudah disetujui. Susun dan setujui jadwal dulu.
        </Banner>
      )}
      {proposal && (
        <Banner
          icon={Sparkles}
          title={`Usulan jadwal baru · ${proposal.title}`}
          actions={
            <Button size="sm" onClick={() => openProposal(true)}>
              Lihat usulan
            </Button>
          }
        >
          Alasan: {proposal.reason}. Jadwal yang berlaku tidak berubah sampai usulan disetujui.
        </Banner>
      )}

      {view === 'peta' ? (
        <div className="grid gap-5 xl:grid-cols-[1fr_380px]">
          <Card className="min-w-0">
            <CardTitle
              icon={Workflow}
              title="Peta aliran · live"
              sub="Jalur produksi dari jadwal berlaku, bay dari truk hari ini. Pilih kampanye untuk menyorot jalurnya."
              right={
                <label className="flex items-center gap-2 rounded-xl bg-white px-3 text-[13px] font-bold ring-1 ring-line">
                  <Crosshair className="size-4 text-brand" aria-hidden />
                  <span className="sr-only">Lacak kampanye</span>
                  <select
                    value={orderFilter ?? ''}
                    onChange={(e) => setOrderFilter(e.target.value || null)}
                    className="cursor-pointer bg-transparent py-2 outline-none"
                  >
                    <option value="">Lacak: semua kampanye</option>
                    {running.map((r) => (
                      <option key={r.kode} value={r.kode}>
                        Lacak: {r.kode} · {r.nama}
                      </option>
                    ))}
                  </select>
                </label>
              }
            />
            <PlantDiagram />
          </Card>
          <DetailPanel key={selectedId ?? 'ringkasan'} />
        </div>
      ) : (
        <Card>
          <CardTitle
            icon={CalendarRange}
            title={schedule ? `Hari produksi ${clockAt(schedule, day, true)} – ${clockAt(schedule, day + 24, true)}` : 'Gantt hari ini'}
            sub="Kampanye per jalur dari jadwal berlaku. Garis merah = sekarang. Geser ke samping di layar kecil."
          />
          {schedule ? (
            <Gantt
              groups={toGantt(schedule, shortSku)}
              start={day}
              end={day + 24}
              step={2}
              now={now}
              axisLabel={(h) => clockAt(schedule, h)}
              minWidth={960}
              rowHeight={26}
            />
          ) : (
            <p className="text-sm text-muted">Belum ada jadwal berlaku.</p>
          )}
        </Card>
      )}
    </div>
  )
}
