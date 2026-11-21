import { useState } from 'react'
import { CircleCheck, Clock3, Play, Power, SquareCheck, Timer } from 'lucide-react'
import { Button, Field, Pill, ReasonChips, Segmented } from '@/components/ui/primitives'
import { useProduction } from '@/stores/production'
import { useToast } from '@/stores/toast'

/** Perkiraan lama berhenti dari riwayat (dummy): median per alasan. */
const MACHINE_REASONS: Record<string, [label: string, minutes: number, n: number]> = {
  Macet: ['45 menit', 45, 12],
  'Suhu drop': ['30 menit', 30, 7],
  'Lem drop': ['1 j 50 m', 110, 6],
  'CIP darurat': ['1 j 30 m', 90, 4],
  Lainnya: ['1 jam', 60, 0],
}
const PIPE_REASONS: Record<string, [string, number, number]> = {
  Bocor: ['55 menit', 55, 4],
  'Gasket rusak': ['1 jam', 60, 3],
  'Katup macet': ['40 menit', 40, 5],
  Lainnya: ['1 jam', 60, 0],
}
const addMin = (hhmm: string, m: number) => {
  const [h, mm] = hhmm.split('.').map(Number)
  const t = h * 60 + mm + m
  return `${String(Math.floor(t / 60) % 24).padStart(2, '0')}.${String(t % 60).padStart(2, '0')}`
}

function DownForm({ id, isPipe, onDone }: { id: string; isPipe: boolean; onDone: () => void }) {
  const markDown = useProduction((s) => s.markDown)
  const push = useToast((s) => s.push)
  const reasons = isPipe ? PIPE_REASONS : MACHINE_REASONS
  const [reason, setReason] = useState(Object.keys(reasons)[isPipe ? 0 : 2])
  const [other, setOther] = useState('')
  const [start] = useState('10.30')
  const [label, minutes, n] = reasons[reason]
  const finalReason = reason === 'Lainnya' ? other.trim() : reason
  const end = addMin(start, minutes)
  return (
    <div className="flex flex-col gap-3">
      <Field label="Mulai berhenti" value={start} icon={Clock3} note="Terisi jam sekarang. Bisa dikoreksi." />
      <Field
        label="Perkiraan selesai"
        value={`${label} · ${end}`}
        icon={Timer}
        right={<Pill tone="violet">dari riwayat</Pill>}
        note={n ? `Median ${n} kejadian "${reason}" sebelumnya.` : 'Belum ada riwayat, pakai perkiraan umum.'}
      />
      <div>
        <div className="mb-2 text-[11px] font-extrabold tracking-wide text-muted uppercase">Alasan</div>
        <ReasonChips label="Alasan berhenti" options={Object.keys(reasons)} value={reason} onChange={setReason} other={other} onOtherChange={setOther} />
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
