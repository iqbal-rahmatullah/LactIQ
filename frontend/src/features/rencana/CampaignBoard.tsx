import { useEffect, useRef, useState, type KeyboardEvent, type PointerEvent } from 'react'
import { useRevalidator } from 'react-router'
import { CircleCheck, Hand, LoaderCircle, RotateCcw, Sparkles, TriangleAlert } from 'lucide-react'
import { Button, MachineImg, Pill } from '@/components/ui/primitives'
import { api, errorText, type Campaign, type CampaignDraft, type Schedule, type Violation } from '@/lib/api'
import { cn } from '@/lib/cn'
import { jamWib, num } from '@/lib/format'
import { useToast } from '@/stores/toast'
import { CIP_COLOR, clockAt, liquidColor } from './schedule'

const ROW_H = 56
const PX_PER_HOUR = 14
const SNAP = 15 // menit

interface Drag {
  kode: string
  pointer: number
  x0: number
  dx: number
}

const draftOf = (s: Schedule, shift: Record<string, number>): CampaignDraft[] =>
  s.kampanye.map((c) => ({
    path_id: c.path_id,
    cairan: c.cairan,
    mulai_menit: c.mulai_menit + (shift[c.kode] ?? 0),
    selesai_menit: c.selesai_menit + (shift[c.kode] ?? 0),
    runs: c.runs.map((r) => ({ sku_id: r.sku_id, filler: r.filler, menit: r.menit })),
  }))

/** Seret kampanye di jalurnya → draf → pemeriksa aturan backend → usulan. Pindah jalur belum didukung. */
export function CampaignBoard({ s, from, to, onSaved }: { s: Schedule; from: number; to: number; onSaved: () => void }) {
  const revalidator = useRevalidator()
  const push = useToast((x) => x.push)
  const [shift, setShift] = useState<Record<string, number>>({})
  const [drag, setDrag] = useState<Drag | null>(null)
  const [picked, setPicked] = useState<string | null>(null)
  const [found, setFound] = useState<Violation[] | null>(null)
  const [checking, setChecking] = useState(false)
  const [saving, setSaving] = useState(false)
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined)
  const seq = useRef(0)
  const moved = Object.values(shift).some(Boolean)
  useEffect(() => () => clearTimeout(timer.current), [])

  /** Periksa draf ke backend (#39) sesudah geser berhenti 300 ms; jawaban lama diabaikan. */
  const recheck = (next: Record<string, number>) => {
    clearTimeout(timer.current)
    const n = ++seq.current
    if (!Object.values(next).some(Boolean)) {
      setFound(null)
      setChecking(false)
      return
    }
    setChecking(true)
    timer.current = setTimeout(async () => {
      try {
        const { data } = await api.POST('/api/schedules/check', { body: { dasar_id: s.id, kampanye: draftOf(s, next) } })
        if (n === seq.current) setFound(data ? data.pelanggaran : null)
      } catch {
        if (n === seq.current) setFound(null)
      } finally {
        if (n === seq.current) setChecking(false)
      }
    }, 300)
  }

  const width = (to - from) * PX_PER_HOUR
  const x = (min: number) => (min / 60 - from) * PX_PER_HOUR
  const ticks = Array.from({ length: Math.floor((to - from) / 6) + 1 }, (_, i) => from + i * 6)
  const startOf = (c: Campaign) => c.mulai_menit + (shift[c.kode] ?? 0)
  const nudge = (kode: string, min: number) => {
    const next = { ...shift, [kode]: (shift[kode] ?? 0) + min }
    setShift(next)
    setPicked(kode)
    recheck(next)
  }
  const down = (e: PointerEvent<HTMLButtonElement>, c: Campaign) => {
    if (e.button !== 0) return
    e.currentTarget.setPointerCapture(e.pointerId)
    setDrag({ kode: c.kode, pointer: e.pointerId, x0: e.clientX, dx: 0 })
  }
  const move = (e: PointerEvent) => drag && e.pointerId === drag.pointer && setDrag({ ...drag, dx: e.clientX - drag.x0 })
  const up = (c: Campaign) => {
    if (!drag) return
    const min = Math.round((drag.dx / PX_PER_HOUR) * 4) * SNAP
    setDrag(null)
    if (Math.abs(drag.dx) < 5) return setPicked(picked === c.kode ? null : c.kode)
    if (min) nudge(c.kode, min)
  }
  const key = (e: KeyboardEvent, c: Campaign) => {
    const step = { ArrowLeft: -SNAP, ArrowRight: SNAP }[e.key]
    if (!step) return
    e.preventDefault()
    nudge(c.kode, step)
  }
  const propose = async () => {
    setSaving(true)
    try {
      const { data, error } = await api.POST('/api/schedules/draft', { body: { dasar_id: s.id, kampanye: draftOf(s, shift) } })
      if (!data) return push(`Belum bisa diusulkan: ${errorText(error)}`, 'danger')
      onSaved()
      await revalidator.revalidate()
      push(`Draf manual jadi usulan V${data.id}. Jadwal berlaku belum berubah sampai disetujui.`)
    } catch {
      push(`Belum bisa diusulkan: ${errorText(null)}`, 'danger')
    } finally {
      setSaving(false)
    }
  }
  const sel = s.kampanye.find((c) => c.kode === picked)
  const bad = new Set((found ?? []).map((v) => v.aset))

  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center gap-2">
        <span className="flex items-start gap-1.5 text-[11px] font-bold text-muted">
          <Hand className="mt-px size-3.5 shrink-0 text-brand" aria-hidden />
          Seret kampanye ke kiri/kanan, atau pilih lalu tekan panah ← → (15 menit).
        </span>
        <span className="ml-auto flex flex-wrap items-center gap-1.5">
          {checking && (
            <Pill tone="idle" icon={LoaderCircle}>
              Memeriksa aturan…
            </Pill>
          )}
          {!checking && found && (found.length ? <Pill tone="danger">{found.length} pelanggaran</Pill> : <Pill tone="ok">Lolos semua aturan</Pill>)}
          <Button
            size="sm"
            variant="ghost"
            icon={RotateCcw}
            disabled={!moved}
            onClick={() => {
              setShift({})
              recheck({})
            }}
          >
            Kembalikan semua
          </Button>
          <Button size="sm" icon={Sparkles} disabled={!moved || checking || saving || !found || found.length > 0} onClick={propose}>
            {saving ? 'Menyimpan…' : 'Jadikan usulan'}
          </Button>
        </span>
      </div>

      <div className="overflow-x-auto rounded-2xl ring-1 ring-line">
        <div className="grid grid-cols-[var(--lw)_1fr] select-none [--lw:104px] sm:[--lw:150px]" style={{ width: `calc(var(--lw) + ${width}px)` }}>
          <div className="sticky left-0 z-20 border-b border-line bg-white" />
          <div className="relative h-8 border-b border-line bg-white">
            {ticks.map((h) => (
              <span
                key={h}
                className="absolute top-2 -translate-x-1/2 text-[11px] font-semibold whitespace-nowrap text-muted first:translate-x-0 last:-translate-x-full"
                style={{ left: (h - from) * PX_PER_HOUR }}
              >
                {clockAt(s, h)}
              </span>
            ))}
          </div>
          {s.jalur.map((p) => (
            <div key={p.path_id} className="contents">
              <div
                className={cn('sticky left-0 z-20 flex items-center gap-2 border-b border-line bg-white px-3', bad.has(p.path_id) && 'text-danger')}
                style={{ height: ROW_H }}
              >
                <MachineImg file="sterilizer.png" alt="" className="hidden h-8 w-10 shrink-0 sm:block" />
                <div className="min-w-0">
                  <div className="text-xs font-extrabold whitespace-nowrap">{p.path_id}</div>
                  <div className="text-[10px] leading-tight font-semibold text-muted">{p.fillers.join(' · ')}</div>
                </div>
              </div>
              <div className="relative border-b border-line bg-bg" style={{ height: ROW_H }}>
                {s.kampanye
                  .filter((c) => c.path_id === p.path_id)
                  .map((c) => {
                    const start = startOf(c)
                    const dur = c.selesai_menit - c.mulai_menit
                    const isDrag = drag?.kode === c.kode
                    const off = shift[c.kode] ?? 0
                    if (x(start + dur + p.gap_min) < 0 || x(start) > width) return null
                    return (
                      <div key={c.kode} className="contents">
                        {off !== 0 && (
                          <span
                            className="absolute top-2 bottom-2 rounded-lg border-2 border-dashed border-slate-300"
                            style={{ left: x(c.mulai_menit), width: (dur / 60) * PX_PER_HOUR }}
                            aria-hidden
                          />
                        )}
                        <span
                          className="absolute top-3 bottom-3 rounded-md opacity-70"
                          style={{
                            left: x(start + dur),
                            width: (p.gap_min / 60) * PX_PER_HOUR,
                            background: CIP_COLOR,
                            transform: isDrag ? `translateX(${drag.dx}px)` : undefined,
                          }}
                          title={`CIP ${p.gap_min} menit`}
                        />
                        <button
                          type="button"
                          onPointerDown={(e) => down(e, c)}
                          onPointerMove={move}
                          onPointerUp={() => up(c)}
                          onPointerCancel={() => setDrag(null)}
                          onKeyDown={(e) => key(e, c)}
                          aria-label={`${c.kode} ${s.nama_cairan[c.cairan] ?? c.cairan}, ${clockAt(s, start / 60, true)} selama ${Math.round(dur / 60)} jam. Seret atau pakai panah untuk menggeser.`}
                          className={cn(
                            'absolute top-2 bottom-2 flex cursor-grab touch-none flex-col justify-center overflow-hidden rounded-lg px-1.5 text-left text-white shadow-sm outline-none focus-visible:ring-4 focus-visible:ring-brand/40 active:cursor-grabbing',
                            isDrag && 'z-30 shadow-pop ring-2 ring-white',
                            picked === c.kode && !isDrag && 'ring-2 ring-ink ring-offset-1',
                          )}
                          style={{
                            left: x(start),
                            width: (dur / 60) * PX_PER_HOUR,
                            background: liquidColor(c.cairan),
                            transform: isDrag ? `translateX(${drag.dx}px)` : undefined,
                          }}
                        >
                          <span className="text-[10px] leading-tight font-extrabold whitespace-nowrap">{c.kode.split('-')[1]}</span>
                          {off !== 0 && (
                            <span className="text-[9px] font-bold whitespace-nowrap text-white/85">
                              {off > 0 ? '+' : ''}
                              {off} mnt
                            </span>
                          )}
                        </button>
                      </div>
                    )
                  })}
              </div>
            </div>
          ))}
        </div>
      </div>

      {sel ? (
        <div className="flex flex-col gap-1 rounded-2xl bg-bg px-4 py-3 text-[13px]">
          <span className="flex flex-wrap items-center gap-2">
            <span className="size-3 rounded-full" style={{ background: liquidColor(sel.cairan) }} />
            <b>
              {sel.kode} · {s.nama_cairan[sel.cairan] ?? sel.cairan}
            </b>
            <span>
              {clockAt(s, startOf(sel) / 60, true)} – {clockAt(s, (startOf(sel) + sel.selesai_menit - sel.mulai_menit) / 60, true)}
            </span>
            <span className="text-muted">
              {num(sel.packs)} pack · susu {num(sel.susu_l)} L
            </span>
          </span>
          <span className="text-xs text-muted">{sel.runs.map((r) => `${r.filler} ${r.sku_id} ${r.menit} mnt`).join(' · ')}</span>
        </div>
      ) : (
        <p className="text-xs text-muted">Klik kampanye untuk melihat isinya. Kotak abu-abu sesudah kampanye = CIP. Garis putus-putus = posisi semula.</p>
      )}

      {found && found.length > 0 && (
        <ul className="flex flex-col gap-1.5">
          {found.slice(0, 6).map((v, i) => (
            <li key={i} className="flex items-start gap-2 rounded-xl bg-danger-soft px-3 py-2 text-[13px] text-danger">
              <TriangleAlert className="mt-0.5 size-4 shrink-0" aria-hidden />
              <span>
                {v.pesan}
                {v.jam && <span className="font-bold"> · {jamWib(v.jam)}</span>}
              </span>
            </li>
          ))}
          {found.length > 6 && <li className="text-xs text-muted">+{found.length - 6} pelanggaran lain</li>}
        </ul>
      )}
      {found && found.length === 0 && (
        <p className="flex items-center gap-1.5 text-xs font-bold text-ok">
          <CircleCheck className="size-4" aria-hidden /> Draf lolos pemeriksa aturan. Jadikan usulan untuk dibandingkan dan disetujui.
        </p>
      )}
    </div>
  )
}
