import { useState } from 'react'
import { CircleCheck, ClipboardCheck, Flame, Info, RotateCcw, Send, Sparkles, Thermometer } from 'lucide-react'
import { LineChart } from '@/components/charts/LineChart'
import { Gantt } from '@/components/charts/Gantt'
import { Banner, Button, Card, CardTitle, Field, MachineImg, Pill } from '@/components/ui/primitives'
import { Stepper, type Step } from '@/components/ui/Stepper'
import { Dialog } from '@/components/ui/Dialog'
import { cn } from '@/lib/cn'
import { ST05_TEMP } from '@/mocks/reports'
import { AiSummary } from '@/features/assistant/AiSummary'
import { useProduction, type KerakStage } from '@/stores/production'
import { useToast } from '@/stores/toast'

const LINES = [
  { value: 138, label: 'SETPOINT 138,0 °C', color: '#15803D' },
  { value: 137, label: 'BATAS BAWAH 137,0 °C', color: '#E5484D' },
]

function steps(k: KerakStage): Step[] {
  const done = (a: KerakStage[]) => a.includes(k)
  return [
    { label: 'Peringatan', time: '13.30', state: 'done' },
    {
      label: 'Cek lapangan',
      time: done(['dicek']) ? 'menunggu operator' : done(['ada-kerak', 'tidak-ada', 'selesai']) ? '13.38' : undefined,
      state: k === 'peringatan' ? 'todo' : k === 'dicek' ? 'active' : 'done',
    },
    {
      label: 'Keputusan',
      time: k === 'ada-kerak' ? 'CIP dimajukan' : k === 'tidak-ada' ? 'Jadwal tetap' : undefined,
      state: done(['ada-kerak', 'tidak-ada']) ? 'done' : 'todo',
    },
  ]
}

export function SensorDialog() {
  const open = useProduction((s) => s.sensorOpen)
  const openSensor = useProduction((s) => s.openSensor)
  const kerak = useProduction((s) => s.kerak)
  const setKerak = useProduction((s) => s.setKerak)
  const push = useToast((s) => s.push)
  const [answer, setAnswer] = useState<'ya' | 'tidak'>('ya')
  const recovered: [number, number][] = [...ST05_TEMP, [13.6, 137.6], [13.7, 137.9]]

  return (
    <Dialog
      open={open}
      onClose={() => openSensor(false)}
      size="xl"
      tone="warn"
      icon={Thermometer}
      title="Peringatan sensor · suhu keluar ST-05 turun"
      sub="Sensor suhu dikirim tiap menit. Jadwal hanya berubah kalau dikonfirmasi di lapangan."
      footer={
        <>
          <Button variant="ghost" size="sm" icon={RotateCcw} onClick={() => setKerak('peringatan')} className="mr-auto">
            Ulangi contoh
          </Button>
          <Button variant="secondary" onClick={() => openSensor(false)}>
            Tutup
          </Button>
          {kerak === 'peringatan' && (
            <Button
              icon={Send}
              onClick={() => {
                setKerak('dicek')
                push('Permintaan cek dikirim ke operator sterilizer shift 1.', 'info')
              }}
            >
              Minta cek lapangan
            </Button>
          )}
          {kerak === 'dicek' && (
            <Button
              icon={Send}
              onClick={() => {
                setKerak(answer === 'ya' ? 'ada-kerak' : 'tidak-ada')
                push(answer === 'ya' ? 'Kerak dikonfirmasi. Usulan jadwal disusun.' : 'Tidak ada kerak. Peringatan ditutup.', answer === 'ya' ? 'info' : 'ok')
              }}
            >
              Kirim hasil
            </Button>
          )}
          {kerak === 'ada-kerak' && (
            <>
              <Button variant="secondary" onClick={() => setKerak('peringatan')}>
                Buang usulan
              </Button>
              <Button
                icon={CircleCheck}
                onClick={() => {
                  setKerak('selesai')
                  push('Jadwal disetujui. CIP ST-05 dimajukan ke 14.30.')
                }}
              >
                Setujui jadwal
              </Button>
            </>
          )}
        </>
      }
    >
      <div className="flex flex-col gap-5">
        <Stepper steps={steps(kerak)} className="mx-auto w-full max-w-2xl" />

        <div className="grid gap-5 lg:grid-cols-[280px_1fr]">
          <Card className="flex flex-col items-center gap-3 text-center">
            <div className={cn('w-full rounded-3xl p-4 ring-2', kerak === 'tidak-ada' ? 'bg-ok-soft ring-ok' : 'bg-warn-soft ring-warn-dot')}>
              <MachineImg file="sterilizer.png" alt="Sterilizer ST-05" className="mx-auto h-28 w-40" />
              <div className="mt-2 text-lg font-extrabold">ST-05 · Sterilizer 5</div>
              <Pill tone={kerak === 'tidak-ada' ? 'ok' : 'warn'} icon={Thermometer} className="mt-1">
                Sensor suhu keluar
              </Pill>
            </div>
            <Field
              label="Suhu keluar sekarang"
              value={kerak === 'tidak-ada' ? '137,9 °C' : '136,9 °C'}
              icon={Thermometer}
              tone={kerak === 'tidak-ada' ? 'ok' : 'warn'}
              note="Setpoint 138,0 °C"
            />
            <Field label="Order di jalur ini" value="ORD-07 · Stroberi" note="FL-09 dan FL-10 lewat AT-05" />
          </Card>

          <Card className="min-w-0">
            <CardTitle
              icon={Thermometer}
              title="Suhu keluar ST-05 hari ini"
              sub="Garis biru = data sensor · putus-putus oranye = perkiraan 30 menit ke depan"
            />
            <LineChart
              data={kerak === 'tidak-ada' ? recovered : ST05_TEMP}
              forecast={
                kerak === 'tidak-ada'
                  ? undefined
                  : [
                      [13.5, 136.9],
                      [14, 136.5],
                    ]
              }
              x={[8, 14]}
              y={[135, 139]}
              lines={LINES}
              now={13.5}
              unit="°"
            />
            <div className="mt-4 flex items-start gap-2.5 rounded-2xl bg-warn-soft p-3.5 text-[13px] text-warn">
              <Info className="mt-0.5 size-4 shrink-0" aria-hidden />
              <span>
                <b>Kenapa diperingatkan?</b> Suhu turun pelan-pelan biasanya tanda kerak: panas tidak lagi berpindah dengan baik ke susu. Kalau dibiarkan, suhu
                di bawah 137,0 °C sekitar 13.40 dan produk harus ditahan QA.
              </span>
            </div>
          </Card>
        </div>

        {kerak === 'peringatan' && <Banner tone="warn" icon={ClipboardCheck} title="Jadwal belum diubah. Minta operator mengecek ST-05 (tombol di bawah)." />}

        {kerak === 'dicek' && (
          <Card>
            <CardTitle icon={ClipboardCheck} title="Hasil cek lapangan · ST-05" sub="Diisi operator sterilizer · shift 1" />
            <div className="grid gap-3 sm:grid-cols-2" role="radiogroup" aria-label="Hasil cek">
              {(
                [
                  ['ya', 'Ya, ada tanda kerak', 'Tekanan uap naik, beda suhu masuk dan keluar melebar.', Flame],
                  ['tidak', 'Tidak ada kerak', 'Suhu turun karena hal lain, misalnya steam perlu disetel.', CircleCheck],
                ] as const
              ).map(([v, t, s, Icon]) => (
                <button
                  key={v}
                  type="button"
                  role="radio"
                  aria-checked={answer === v}
                  onClick={() => setAnswer(v)}
                  className={cn(
                    'flex cursor-pointer items-start gap-3 rounded-2xl p-4 text-left ring-2 transition',
                    answer === v ? 'bg-brand-soft ring-brand' : 'bg-white ring-line hover:ring-brand/40',
                  )}
                >
                  <Icon className={cn('mt-0.5 size-6', v === 'ya' ? 'text-warn' : 'text-ok')} aria-hidden />
                  <span>
                    <span className="block font-extrabold">{t}</span>
                    <span className="text-[13px] text-muted">{s}</span>
                  </span>
                </button>
              ))}
            </div>
            <label className="mt-4 block">
              <span className="text-[13px] font-bold">
                Catatan operator <span className="font-medium text-muted">(opsional)</span>
              </span>
              <textarea
                rows={2}
                className="mt-1.5 w-full rounded-2xl bg-white p-3 text-sm ring-1 ring-line outline-none focus:ring-2 focus:ring-brand"
                defaultValue={
                  answer === 'ya'
                    ? 'Tekanan uap 4,6 bar (biasanya 4,1). Beda suhu masuk-keluar 3,2 °C.'
                    : 'Steam disetel ulang 13.35. Suhu naik lagi ke 137,9 °C.'
                }
                key={answer}
              />
            </label>
          </Card>
        )}

        {kerak === 'ada-kerak' && (
          <AiSummary
            text="Operator mengonfirmasi tanda kerak di ST-05 (tekanan uap naik, beda suhu melebar). CIP ST-05 dimajukan ke 14.30 memakai jeda ganti produk setelah ORD-07, jadi ORD-08 hanya mundur 10 menit. Semua order tetap selesai sebelum batas."
            advice="setujui sebelum 14.30 supaya CIP sempat disiapkan."
          />
        )}
        {kerak === 'ada-kerak' && (
          <Card>
            <CardTitle
              icon={Sparkles}
              title="Usulan · CIP ST-05 dimajukan ke 14.30"
              sub="Memakai jeda ganti produk supaya dampaknya kecil"
              right={<Pill tone="ok">Semua order tepat waktu</Pill>}
            />
            <Gantt
              start={12}
              end={20}
              step={1}
              now={13.6}
              minWidth={620}
              rows={[
                {
                  id: 'ST-05',
                  label: 'ST-05',
                  img: 'sterilizer.png',
                  blocks: [
                    { start: 12, end: 14.5, color: '#E0558A', label: 'ORD-07' },
                    { start: 14.5, end: 15.5, color: '#94A3B8', label: 'CIP', variant: 'new' },
                    { start: 15.5, end: 19.6, color: '#8B5A2B', label: 'ORD-08 Cokelat', variant: 'new' },
                    { start: 18.4, end: 19.4, color: '', variant: 'ghost' },
                  ],
                },
                {
                  id: 'FL-09',
                  label: 'FL-09/10',
                  img: 'filler.png',
                  blocks: [
                    { start: 12, end: 15, color: '#E0558A', label: 'ORD-07' },
                    { start: 16, end: 19.8, color: '#8B5A2B', label: 'ORD-08 · mundur 10 mnt', variant: 'new' },
                  ],
                },
              ]}
            />
          </Card>
        )}

        {(kerak === 'tidak-ada' || kerak === 'selesai') && (
          <Banner
            tone="ok"
            icon={CircleCheck}
            title={kerak === 'tidak-ada' ? 'Tidak ada perubahan jadwal · peringatan ST-05 ditutup' : 'Jadwal baru berlaku · CIP ST-05 jam 14.30'}
          >
            Tercatat di riwayat. Peringatan muncul lagi kalau suhu di bawah 137,0 °C selama 15 menit.
          </Banner>
        )}
      </div>
    </Dialog>
  )
}
