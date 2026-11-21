import { useState } from 'react'
import { CalendarRange, Crosshair, Sparkles, Thermometer, Workflow } from 'lucide-react'
import { Gantt } from '@/components/charts/Gantt'
import { Banner, Button, Card, CardTitle, Pill, Segmented } from '@/components/ui/primitives'
import { PageHeader } from '@/components/ui/PageHeader'
import { PlantDiagram } from '@/features/plant/PlantDiagram'
import { BLOCK_GANTT, blockAxisLabel } from '@/mocks/schedule'
import { NOW_LABEL } from '@/mocks/plant'
import { ORDERS } from '@/mocks/orders'
import { useProduction } from '@/stores/production'
import { DetailPanel } from './DetailPanel'

type View = 'peta' | 'gantt'

export function ProduksiPage() {
  const [view, setView] = useState<View>('peta')
  const orderFilter = useProduction((s) => s.orderFilter)
  const setOrderFilter = useProduction((s) => s.setOrderFilter)
  const selectedId = useProduction((s) => s.selectedId)
  const proposal = useProduction((s) => s.proposal)
  const openProposal = useProduction((s) => s.openProposal)
  const openSensor = useProduction((s) => s.openSensor)
  const kerak = useProduction((s) => s.kerak)

  return (
    <div className="flex flex-col gap-5">
      <PageHeader
        title="Produksi"
        sub={`Jadwal V3 berlaku · ${NOW_LABEL}`}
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
            <Pill tone="ok">V3 berlaku</Pill>
          </>
        }
      />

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
      {kerak === 'peringatan' && (
        <Banner
          tone="warn"
          icon={Thermometer}
          title="Peringatan dini · suhu keluar ST-05 turun 1,1 °C dalam 90 menit"
          actions={
            <Button size="sm" variant="secondary" onClick={() => openSensor(true)}>
              Lihat grafik
            </Button>
          }
        >
          Polanya mirip kerak. Minta operator mengecek sebelum jadwal diubah.
        </Banner>
      )}

      {view === 'peta' ? (
        <div className="grid gap-5 xl:grid-cols-[1fr_380px]">
          <Card className="min-w-0">
            <CardTitle
              icon={Workflow}
              title="Peta aliran · live"
              sub="Seluruh sistem produksi. Pilih order untuk menyorot rutenya."
              right={
                <label className="flex items-center gap-2 rounded-xl bg-white px-3 py-2 text-[13px] font-bold ring-1 ring-line">
                  <Crosshair className="size-4 text-brand" aria-hidden />
                  <span className="sr-only">Lacak order</span>
                  <select
                    value={orderFilter ?? ''}
                    onChange={(e) => setOrderFilter(e.target.value || null)}
                    className="cursor-pointer bg-transparent outline-none"
                  >
                    <option value="">Lacak: Semua order</option>
                    {ORDERS.filter((o) => o.status !== 'terjadwal').map((o) => (
                      <option key={o.id} value={o.id}>
                        Lacak: {o.id} · {o.sku}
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
            title="Gantt hari ini · hulu ke hilir"
            sub="Satu warna = satu order. Garis merah = sekarang. Geser ke samping di layar kecil."
          />
          <Gantt groups={BLOCK_GANTT} start={48} end={66} step={2} now={52.5} axisLabel={blockAxisLabel} minWidth={900} />
        </Card>
      )}
    </div>
  )
}
