import { useState } from 'react'
import { CircleCheck, Clock3, Play, Power, SquareCheck, Timer } from 'lucide-react'
import { useSettings } from '@/app/settings'
import { Button, Field, Pill, ReasonChips, Segmented } from '@/components/ui/primitives'
import { jamWib } from '@/lib/format'
import { useClock } from '@/stores/clock'
import { useProduction } from '@/stores/production'
import { useToast } from '@/stores/toast'

type Reason = [label: string, minutes: number, n: number]

/** Kategori kerusakan di log mitra (01 filler, 02 hulu): median lama berhenti (menit) dan jumlah kejadian. */
const FILLER: Reason[] = [
  ['Conveyor macet / kemasan numpuk', 48, 104],
  ['Sealing bermasalah', 50, 81],
  ['Cardboard packer macet', 55, 68],
  ['Paper nyangkut / mark meleset', 46, 49],
  ['Robot nyangkut / posisi tidak pas', 55, 41],
  ['Sensor filling error', 60, 35],
  ['Suhu filling tidak masuk setpoint', 37, 5],
]
const tank = (minutes: number, n: number): Reason[] => [['Valve / level tangki bermasalah', minutes, n]]
const MACHINE_REASONS: Record<string, Reason[]> = {
  FL: FILLER,
  ST: [['Sterilizer stop, instrumen / utilitas', 54, 207]],
  TH: [['Mesin proses stop', 52, 92]],
  SEP: [['Mesin proses stop', 47, 83]],
  AT: tank(28, 61),
  SFP: tank(29, 179),
  RMT: tank(30, 30),
  MIX: tank(34, 23),
  PREMIX: tank(46, 9),
  CRT: tank(31, 22),
}
// Log mitra tidak mencatat kerusakan pipa, bay, dan degasser: pilihan cepat tanpa riwayat.
const PIPE_REASONS = ['Bocor', 'Katup macet']
const OTHER = 'Lainnya'

const durasi = (m: number) => (m < 60 ? `${m} menit` : m % 60 ? `${Math.floor(m / 60)} j ${m % 60} m` : `${m / 60} jam`)
const addMin = (hhmm: string, m: number) => {
  const [h, mm] = hhmm.split('.').map(Number)
  const t = h * 60 + mm + m
  return `${String(Math.floor(t / 60) % 24).padStart(2, '0')}.${String(t % 60).padStart(2, '0')}`
}

function DownForm({ id, isPipe, onDone }: { id: string; isPipe: boolean; onDone: () => void }) {
  const markDown = useProduction((s) => s.markDown)
  const push = useToast((s) => s.push)
  const fallback = useSettings((s) => s.downtime_default_min)
  const fixed = useSettings((s) => s.downtime_estimate_mode === 'tetap')
  const history = isPipe ? [] : (MACHINE_REASONS[id.split('-')[0]] ?? [])
  const reasons: Reason[] = [...(isPipe ? PIPE_REASONS.map((r): Reason => [r, fallback, 0]) : history), [OTHER, fallback, 0]]
  const [reason, setReason] = useState(reasons[0][0])
  const [other, setOther] = useState('')
  const [start] = useState(() => jamWib(useClock.getState().iso))
  const [, median, n] = reasons.find((r) => r[0] === reason) ?? reasons[0]
  const minutes = fixed || !n ? fallback : median
  const finalReason = reason === OTHER ? other.trim() : reason
  const end = addMin(start, minutes)
  return (
    <div className="flex flex-col gap-3">
      <Field label="Mulai berhenti" value={start} icon={Clock3} note="Terisi jam sekarang. Bisa dikoreksi." />
      <Field
        label="Perkiraan selesai"
        value={`${durasi(minutes)} · ${end}`}
        icon={Timer}
        right={!fixed && n > 0 && <Pill tone="violet">dari riwayat</Pill>}
        note={
          fixed
            ? 'Perkiraan tetap dari Pengaturan › Aturan & batas.'
            : n
              ? `Median ${n} kejadian "${reason}" di log pabrik.`
              : 'Belum ada riwayat untuk alasan ini, pakai perkiraan umum dari Pengaturan.'
        }
      />
      <div>
        <div className="mb-2 text-[11px] font-extrabold tracking-wide text-muted uppercase">Alasan</div>
        <ReasonChips label="Alasan berhenti" options={reasons.map((r) => r[0])} value={reason} onChange={setReason} other={other} onOtherChange={setOther} />
      </div>
      <div className="flex flex-wrap justify-end gap-2 pt-1">
        <Button variant="secondary" onClick={onDone}>
          Batal
        </Button>
        <Button
          variant="danger"
          icon={Power}
          disabled={!finalReason}
          onClick={() => {
            markDown(id, { start, estimate: end, reason: finalReason }, isPipe)
            push(`${id} ditandai berhenti. Usulan jadwal disusun.`, 'info')
            onDone()
          }}
        >
          Simpan & susun ulang
        </Button>
      </div>
    </div>
  )
}

/** Status jalan/berhenti mesin atau pipa. Satu sumber data dengan Produksi (store produksi). */
export function DownControl({ id, isPipe }: { id: string; isPipe: boolean }) {
  const down = useProduction((s) => s.downtimes[id] ?? s.pipeDown[id])
  const markUp = useProduction((s) => s.markUp)
  const push = useToast((s) => s.push)
  const [form, setForm] = useState(false)

  if (down)
    return (
      <div className="flex flex-col gap-3 rounded-2xl bg-danger-soft p-3.5">
        <div className="text-sm font-extrabold text-danger">
          Berhenti sejak {down.start} · {down.reason}
        </div>
        <div className="text-xs text-muted">Perkiraan selesai {down.estimate}. Rute yang lewat sini ditutup sementara.</div>
        <label className="flex items-center gap-2 text-xs font-semibold text-violet">
          <SquareCheck className="size-4" aria-hidden />
          Durasi aktual dicatat ke riwayat untuk perkiraan berikutnya
        </label>
        <Button
          icon={Play}
          onClick={() => {
            markUp(id)
            push(`${id} jalan lagi. Riwayat diperbarui.`)
          }}
        >
          Tandai jalan lagi
        </Button>
      </div>
    )
  if (form) return <DownForm id={id} isPipe={isPipe} onDone={() => setForm(false)} />
  return (
    <Segmented
      label="Ubah status"
      className="w-full"
      value="Jalan"
      onChange={(v) => v === 'Berhenti' && setForm(true)}
      options={[
        { value: 'Jalan', label: 'Jalan', icon: CircleCheck, tone: 'ok' },
        { value: 'Berhenti', label: 'Tandai berhenti', icon: Power, tone: 'danger' },
      ]}
    />
  )
}
