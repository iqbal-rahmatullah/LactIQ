import { Fragment, useState } from 'react'
import { CalendarClock, CircleCheck, TriangleAlert } from 'lucide-react'
import { Dialog } from '@/components/ui/Dialog'
import { Button } from '@/components/ui/primitives'
import { api, errorText, type BayPlan } from '@/lib/api'
import { cn } from '@/lib/cn'
import { hariLabel, jamWib, num, wibInput, wibIso } from '@/lib/format'
import { useClock } from '@/stores/clock'
import { useToast } from '@/stores/toast'
import { changesToApply, durasi, minutesBetween, productionDay } from './bayPlan'

const tanggal = new Intl.DateTimeFormat('id-ID', { day: 'numeric', month: 'short', timeZone: 'Asia/Jakarta' })
const tgl = (day: string) => tanggal.format(new Date(`${day}T12:00:00+07:00`))

function Stat({ label, value, sub, tone }: { label: string; value: string; sub: string; tone: string }) {
  return (
    <div className={cn('flex flex-col gap-1 rounded-2xl p-3.5', tone)}>
      <span className="text-xs font-semibold text-muted">{label}</span>
      <span className="text-lg leading-tight font-extrabold">{value}</span>
      <span className="text-xs text-muted">{sub}</span>
    </div>
  )
}

/** Usulan LactIQ: truk yang belum berangkat dimajukan ke bay yang kosong atau dimundurkan dari jam ramai. */
export function BayPlanDialog({ plan, onClose, onApplied }: { plan: BayPlan; onClose: () => void; onApplied: () => void }) {
  const push = useToast((s) => s.push)
  // Urut jam tiba baru: digeser bisa menyalip truk lain dan pindah hari produksi (06.00).
  const rows = [...plan.geser].sort((a, b) => Date.parse(a.eta_baru) - Date.parse(b.eta_baru))
  const stuck = plan.tidak_bisa_digeser
  const [picked, setPicked] = useState(() => new Set(rows.map((g) => g.delivery_id)))
  const [edited, setEdited] = useState<Record<string, string>>({})
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const toggle = (id: string) =>
    setPicked((s) => {
      const next = new Set(s)
      if (next.has(id)) next.delete(id)
      else next.add(id)
      return next
    })

  async function save() {
    setSaving(true)
    setError(null)
    const r = await api
      .POST('/api/truck-schedule/bay-plan/apply', {
        params: { query: { sekarang: useClock.getState().iso } },
        body: { perubahan: changesToApply(rows, picked, edited) },
      })
      .catch(() => null)
    setSaving(false)
    if (!r?.data) return setError(errorText(r?.error))
    push(`Jam berangkat ${num(r.data.jumlah)} truk diperbarui. Perkiraan antre bay dihitung ulang.`, 'ok')
    onApplied()
  }

  const ready = plan.susu_siap_geser_mnt
  const maju = rows.filter((g) => g.geser_mnt < 0).length
  const mundur = rows.length - maju
  const range = plan.mulai === plan.sampai ? tgl(plan.mulai) : `${tgl(plan.mulai)} – ${tgl(plan.sampai)}`
  return (
    <Dialog
      open
      onClose={onClose}
      size="xl"
      icon={CalendarClock}
      tone={plan.sisa_bentrok ? 'warn' : 'brand'}
      title="Atur jam berangkat supaya bay tidak bentrok"
      sub={`${range}. Truk yang belum berangkat ${plan.batas_maju_mnt ? `dimajukan ke bay yang masih kosong (paling banyak ${plan.batas_maju_mnt} mnt) atau dimundurkan dari jam ramai` : 'dimundurkan'}, supaya tiba tepat saat bay kosong: menunggu di farm, bukan antre di pabrik.`}
      footer={
        rows.length ? (
          <>
            <span className="mr-auto text-[13px] text-muted">
              {num(picked.size)} dari {num(rows.length)} truk dipilih
            </span>
            <Button variant="secondary" onClick={onClose}>
              Batal
            </Button>
            <Button icon={CircleCheck} disabled={!picked.size || saving} onClick={save}>
              {saving ? 'Menyimpan…' : `Terapkan ${num(picked.size)} jam baru`}
            </Button>
          </>
        ) : (
          <Button variant="secondary" onClick={onClose}>
            Tutup
          </Button>
        )
      }
    >
      <div className="flex flex-col gap-4">
        <div className="grid gap-2.5 sm:grid-cols-3">
          <Stat
            label="Jadwal sekarang"
            value={`${num(plan.bentrok)} truk antre bay`}
            sub={`Total ${durasi(plan.antre_mnt)} menunggu bay di pabrik`}
            tone={plan.bentrok ? 'bg-warn-soft' : 'bg-bg'}
          />
          <Stat
            label="Sesudah usulan"
            value={plan.sisa_bentrok ? `${num(plan.sisa_bentrok)} truk antre` : 'Tidak ada yang antre'}
            sub={[maju && `${num(maju)} truk lebih awal`, mundur && `${num(mundur)} truk lebih lambat`].filter(Boolean).join(' · ') || 'Tidak ada yang digeser'}
            tone={plan.sisa_bentrok ? 'bg-warn-soft' : 'bg-ok-soft'}
          />
          <Stat
            label="Susu siap"
            value={Math.abs(ready) < 0.5 ? 'Tetap' : `${ready > 0 ? '+' : '−'}${Math.abs(ready).toFixed(1).replace('.', ',')} mnt`}
            sub="Rata-rata semua truk. Urutan masuk bay tidak berubah."
            tone="bg-bg"
          />
        </div>
        {stuck.length > 0 && (
          <p className="flex items-start gap-2 rounded-2xl bg-warn-soft p-3.5 text-[13px] font-semibold text-warn">
            <TriangleAlert className="mt-0.5 size-4 shrink-0" aria-hidden />
            {num(stuck.length)} truk tetap antre karena sudah berangkat atau jam berangkatnya sudah lewat: {stuck.slice(0, 5).join(', ')}
            {stuck.length > 5 && `, dan ${num(stuck.length - 5)} lainnya`}.
          </p>
        )}
        {rows.length > 0 && (
          <div className="overflow-x-auto rounded-2xl ring-1 ring-line">
            <table className="w-full min-w-[46rem] text-left text-[13px]">
              <thead className="bg-bg text-xs text-muted">
                <tr>
                  <th className="w-10 px-3 py-2.5">
                    <input
                      type="checkbox"
                      checked={picked.size === rows.length}
                      onChange={(e) => setPicked(new Set(e.target.checked ? rows.map((g) => g.delivery_id) : []))}
                      aria-label="Pilih semua truk"
                      className="size-4 cursor-pointer accent-brand"
                    />
                  </th>
                  <th className="px-3 py-2.5 font-bold">Truk</th>
                  <th className="px-3 py-2.5 font-bold">Jam berangkat (WIB)</th>
                  <th className="px-3 py-2.5 font-bold">Kalau tidak digeser</th>
                  <th className="px-3 py-2.5 font-bold">Sesudah digeser</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((g, i) => {
                  const day = productionDay(g.eta_baru)
                  const baru = edited[g.delivery_id] ? wibIso(edited[g.delivery_id]) : g.berangkat_baru
                  const geser = minutesBetween(g.berangkat_lama, baru)
                  const on = picked.has(g.delivery_id)
                  return (
                    <Fragment key={g.delivery_id}>
                      {(i === 0 || productionDay(rows[i - 1].eta_baru) !== day) && (
                        <tr className="bg-bg/60">
                          <th colSpan={5} className="px-3 py-2 text-xs font-extrabold">
                            {hariLabel(day)} {tgl(day).split(' ')[1]}
                          </th>
                        </tr>
                      )}
                      <tr className={cn('border-t border-line align-top', !on && 'opacity-50')}>
                        <td className="px-3 py-2.5">
                          <input
                            type="checkbox"
                            checked={on}
                            onChange={() => toggle(g.delivery_id)}
                            aria-label={`Geser ${g.delivery_id}`}
                            className="size-4 cursor-pointer accent-brand"
                          />
                        </td>
                        <td className="px-3 py-2.5">
                          <span className="block font-extrabold whitespace-nowrap">{g.delivery_id}</span>
                          <span className="text-xs text-muted">
                            {g.farm_id} · {num(g.planned_volume_l)} L
                          </span>
                        </td>
                        <td className="px-3 py-2.5">
                          <span className="flex flex-wrap items-center gap-1.5">
                            <span className="text-muted line-through">{jamWib(g.berangkat_lama)}</span>
                            <input
                              type="datetime-local"
                              value={edited[g.delivery_id] || wibInput(g.berangkat_baru)}
                              onChange={(e) => setEdited((x) => ({ ...x, [g.delivery_id]: e.target.value }))}
                              disabled={!on}
                              aria-label={`Jam berangkat baru ${g.delivery_id} (WIB)`}
                              className="h-8 rounded-lg bg-white px-2 text-[13px] font-semibold ring-1 ring-line outline-none focus:ring-2 focus:ring-brand"
                            />
                          </span>
                          <span className={cn('mt-1 block text-xs font-bold', geser < 0 ? 'text-ok' : 'text-violet')}>
                            {geser < 0 ? `Maju ${durasi(-geser)}` : geser > 0 ? `Mundur ${durasi(geser)}` : 'Tetap'}
                          </span>
                        </td>
                        <td className="px-3 py-2.5">
                          {g.antre_lama_mnt >= 1 ? (
                            <span className="font-bold text-warn">Antre bay {durasi(g.antre_lama_mnt)}</span>
                          ) : (
                            <span className="font-bold text-muted">Tidak antre</span>
                          )}
                        </td>
                        <td className="px-3 py-2.5">
                          <span className="block">
                            {g.bay_id ?? 'Bay'} · masuk ≈ {g.masuk_bay ? jamWib(g.masuk_bay) : '—'}
                          </span>
                          <span className="text-xs text-muted">Susu siap ≈ {g.susu_siap_baru ? jamWib(g.susu_siap_baru) : '—'}</span>
                        </td>
                      </tr>
                    </Fragment>
                  )
                })}
              </tbody>
            </table>
          </div>
        )}
        {!rows.length && (
          <p className="text-[13px] text-muted">
            {plan.bentrok
              ? 'Tidak ada truk yang bisa digeser: semua truk yang antre sudah berangkat atau jam berangkatnya sudah lewat.'
              : 'Tidak ada truk yang antre bay. Jadwal sudah aman.'}
          </p>
        )}
        {error && (
          <p className="flex items-start gap-2 rounded-2xl bg-danger-soft p-3.5 text-[13px] font-semibold text-danger">
            <TriangleAlert className="mt-0.5 size-4 shrink-0" aria-hidden />
            {error}
          </p>
        )}
      </div>
    </Dialog>
  )
}
