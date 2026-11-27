import { useLoaderData } from 'react-router'
import { Clock3, Container, Droplets, Milk, ServerCrash, Sparkles } from 'lucide-react'
import { LineChart } from '@/components/charts/LineChart'
import { Banner, Card, CardTitle, Kpi, MachineImg } from '@/components/ui/primitives'
import { PageHeader } from '@/components/ui/PageHeader'
import { clockAt, hourOf, liters } from '@/features/rencana/schedule'
import type { AssetBody } from '@/lib/api'
import { tankFile } from '@/lib/machines'
import { num } from '@/lib/format'
import { clockLabel, useClock } from '@/stores/clock'
import type { TangkiData } from './loaders'

const GROUPS: { title: string; types: string[]; img: 'tangki' | 'aseptic' }[] = [
  { title: 'Tangki susu mentah', types: ['Raw Milk Tank'], img: 'tangki' },
  { title: 'Tangki simpan (SFP)', types: ['SFP Storage Tank'], img: 'tangki' },
  { title: 'Premix, mixing, dan cream', types: ['Premix Tank', 'Mixing Tank', 'Cream Tank'], img: 'tangki' },
  { title: 'Aseptic tank', types: ['Aseptic Tank'], img: 'aseptic' },
]

const range = (vs: number[], unit: string) => {
  const lo = Math.min(...vs)
  const hi = Math.max(...vs)
  return vs.length ? `${num(lo)}${lo === hi ? '' : `–${num(hi)}`} ${unit}` : '—'
}

function TankCard({ t, img }: { t: AssetBody; img: 'tangki' | 'aseptic' }) {
  return (
    <div className="flex flex-col items-center gap-1 rounded-2xl bg-bg p-3 text-center">
      <MachineImg file={tankFile(img, 0)} alt="" className="h-16 w-12 opacity-70" />
      <span className="text-sm font-extrabold">{t.asset_id}</span>
      <span className="text-xs font-bold">{t.capacity_l ? `${num(t.capacity_l)} L` : '—'}</span>
      <span className="text-[11px] leading-snug text-muted">
        simpan maks. {t.holding_time_limit_hours ?? '—'} jam
        <br />
        CIP {t.cip_duration_minutes ?? '—'} menit
      </span>
    </div>
  )
}

export function TangkiPage() {
  const { schedule, tanks, error } = useLoaderData() as TangkiData
  const clock = useClock((s) => s.iso)
  const storage = tanks.filter((t) => t.asset_type === 'Raw Milk Tank' || t.asset_type === 'SFP Storage Tank')
  const capacity = storage.reduce((a, t) => a + (t.capacity_l ?? 0), 0)
  const now = schedule ? hourOf(schedule, clock) : null
  const stock = schedule?.kurva.map((p): [number, number] => [hourOf(schedule, p.jam), Math.max(0, p.siap_l - p.pakai_l)]) ?? []
  const current = now === null ? null : ([...stock].reverse().find(([h]) => h <= now)?.[1] ?? null)
  const of = (type: string) => tanks.filter((t) => t.asset_type === type)
  const top = Math.max(capacity, ...stock.map(([, v]) => v), 1)
  const step = 10 ** Math.floor(Math.log10(top / 4))
  const tick = Math.ceil(top / 4 / step) * step

  return (
    <div className="flex flex-col gap-5">
      <PageHeader title="Tangki" sub={`Kapasitas, batas simpan, dan CIP dari master · stok dari jadwal berlaku · ${clockLabel(clock)}`} />
      {error && (
        <Banner tone="danger" icon={ServerCrash} title="Sebagian data belum termuat dari server">
          {error}
        </Banner>
      )}
      <div className="grid grid-cols-2 gap-3 sm:gap-4 xl:grid-cols-4">
        <Kpi
          icon={Milk}
          label="Stok susu siap (perkiraan)"
          value={current === null ? '—' : liters(current)}
          sub={schedule ? 'Gabungan semua tangki: truk masuk − ditarik jadwal' : 'Belum ada jadwal berlaku'}
        />
        <Kpi
          icon={Container}
          label="Kapasitas tangki susu"
          value={liters(capacity)}
          sub={`${of('Raw Milk Tank').length} tangki mentah + ${of('SFP Storage Tank').length} tangki simpan`}
        />
        <Kpi
          icon={Clock3}
          label="Batas simpan"
          value={range(
            of('SFP Storage Tank').map((t) => t.holding_time_limit_hours ?? 0),
            'jam',
          )}
          sub={`Tangki simpan · mentah ${range(
            of('Raw Milk Tank').map((t) => t.holding_time_limit_hours ?? 0),
            'jam',
          )}`}
        />
        <Kpi
          icon={Droplets}
          label="Lama CIP tangki"
          value={range(
            of('SFP Storage Tank').map((t) => t.cip_duration_minutes ?? 0),
            'menit',
          )}
          sub={`Tangki simpan · mentah ${range(
            of('Raw Milk Tank').map((t) => t.cip_duration_minutes ?? 0),
            'menit',
          )}`}
          tone="idle"
        />
      </div>

      {schedule && (
        <Card>
          <CardTitle
            icon={Sparkles}
            title="Stok susu siap minggu ini (perkiraan)"
            sub="Susu siap dari truk dikurangi yang ditarik sterilizer menurut jadwal berlaku. Di atas garis kapasitas = tangki penuh."
          />
          <LineChart
            label="Perkiraan stok susu siap dibanding kapasitas tangki"
            series={[
              { label: 'Stok susu (perkiraan)', color: 'var(--color-brand)', points: stock },
              {
                label: 'Kapasitas tangki mentah + simpan',
                color: 'var(--color-danger)',
                points: [
                  [0, capacity],
                  [168, capacity],
                ],
                dashed: true,
              },
            ]}
            x={[0, 168]}
            y={[0, tick * 4]}
            xTicks={Array.from({ length: 8 }, (_, i) => i * 24)}
            yTicks={[0, tick, tick * 2, tick * 3, tick * 4]}
            xLabel={(h) => clockAt(schedule, h, h % 24 === 0)}
            yLabel={liters}
            now={now ?? undefined}
          />
        </Card>
      )}

      <Banner tone="violet" icon={Container} title="Isi per tangki belum tercatat">
        LactIQ belum mencatat truk masuk ke tangki mana dan kapan tangki dipindah, jadi isi tiap tangki belum bisa ditampilkan. Yang tampil: kapasitas, batas
        simpan, dan lama CIP tiap tangki dari master.
      </Banner>
      {GROUPS.map((g) => {
        const list = tanks.filter((t) => g.types.includes(t.asset_type))
        if (!list.length) return null
        return (
          <Card key={g.title}>
            <CardTitle title={`${g.title} · ${list.length}`} />
            <div className="grid grid-cols-3 gap-2.5 sm:grid-cols-5 lg:grid-cols-8">
              {list.map((t) => (
                <TankCard key={t.asset_id} t={t} img={g.img} />
              ))}
            </div>
          </Card>
        )
      })}
    </div>
  )
}
