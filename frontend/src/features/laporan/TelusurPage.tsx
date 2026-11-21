import { useEffect, useRef, useState } from 'react'
import { Box, Container, Download, GitBranch, Lock, Milk, Scale, Search, ShieldAlert, Timer } from 'lucide-react'
import { Banner, Button, Card, CardTitle, Kpi, Pill, ReasonChips } from '@/components/ui/primitives'
import { Dialog } from '@/components/ui/Dialog'
import { PageHeader } from '@/components/ui/PageHeader'
import { cn } from '@/lib/cn'
import { num } from '@/lib/format'
import { TRACE, TRACE_FORWARD, TRACE_ORDERS } from '@/mocks/reports'
import { useToast } from '@/stores/toast'
import { Composition } from './Composition'
import { TraceFlow } from './TraceFlow'

interface Suspect {
  key: string
  reason: string
}

const REASONS = ['Antibiotik positif', 'TPC tinggi', 'Pemalsuan / air', 'Lainnya']
const orderById = Object.fromEntries(TRACE_ORDERS.map((o) => [o.id, o]))

function MarkDialog({ sourceKey, onClose, onMark }: { sourceKey: string | null; onClose: () => void; onMark: (s: Suspect) => void }) {
  const [reason, setReason] = useState(REASONS[0])
  const [other, setOther] = useState('')
  const finalReason = reason === 'Lainnya' ? other.trim() : reason
  const f = sourceKey ? TRACE_FORWARD[sourceKey] : null
  return (
    <Dialog
      open={!!f}
      onClose={onClose}
      tone="danger"
      icon={ShieldAlert}
      title={f ? `Tandai susu ${f.truck} (${f.farm}) bermasalah` : ''}
      sub={f ? `Tiba ${f.arrived} · ${num(f.liters)} L. Jalurnya dimatikan, lalu sistem menelusuri produk dan tangki yang mengandung susu ini.` : ''}
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            Batal
          </Button>
          <Button
            variant="danger"
            icon={Search}
            disabled={!finalReason}
            onClick={() => {
              if (sourceKey) onMark({ key: sourceKey, reason: finalReason })
              onClose()
            }}
          >
            Matikan jalur & telusuri
          </Button>
        </>
      }
    >
      <div className="mb-2 text-[11px] font-extrabold tracking-wide text-muted uppercase">Alasan</div>
      <ReasonChips label="Alasan bermasalah" options={REASONS} value={reason} onChange={setReason} other={other} onOtherChange={setOther} />
    </Dialog>
  )
}

/** Cara sekarang menarik satu tanggal produksi utuh (R2 0:47:51); silsilah susu cukup order yang mengandungnya. */
function RecallScope({ affected }: { affected: string[] }) {
  const all = TRACE_ORDERS.reduce((a, o) => a + o.packs, 0)
  const hit = affected.reduce((a, id) => a + (orderById[id]?.packs ?? 0), 0)
  const rows = [
    { label: 'Cara sekarang · semua produksi 7 Nov', orders: TRACE_ORDERS.length, packs: all, tone: 'bg-slate-400' },
    { label: 'Berdasarkan silsilah susu', orders: affected.length, packs: hit, tone: 'bg-danger' },
  ]
  return (
    <div className="flex flex-col gap-3">
      {rows.map((r) => (
        <div key={r.label}>
          <div className="mb-1 flex flex-wrap items-baseline justify-between gap-x-3 text-[13px]">
            <span className="font-bold">{r.label}</span>
            <span className="font-extrabold">
              {r.orders} order · {num(r.packs)} pack
            </span>
          </div>
          <div className="h-3 overflow-hidden rounded-full bg-bg">
            <span className={cn('block h-full rounded-full', r.tone)} style={{ width: `${(r.packs / all) * 100}%` }} />
          </div>
        </div>
      ))}
      <p className="rounded-2xl bg-ok-soft p-3 text-[13px] font-semibold text-ok">
        {num(all - hit)} pack ({TRACE_ORDERS.length - affected.length} order) tidak perlu ikut ditahan karena tidak mengandung susu ini.
      </p>
    </div>
  )
}

function downloadReport(s: Suspect, at: string) {
  const f = TRACE_FORWARD[s.key]
  const lines = [
    'LAPORAN PENELUSURAN SUSU BERMASALAH',
    `Waktu penelusuran : ${at}`,
    `Bahan dicurigai   : Susu truk ${f.truck} · ${f.farm} · ${num(f.liters)} L (tiba ${f.arrived})`,
    `Alasan            : ${s.reason}`,
    '',
    'Produk terdampak (tahan di gudang):',
    ...f.orders.map((o) => `- ${o.id} · ${orderById[o.id]?.sku} · ${num(orderById[o.id]?.packs ?? 0)} pack · porsi ${f.truck} ${o.pct}%`),
    '',
    'Stok tangki (kunci):',
    ...(f.tanks.length ? f.tanks.map((t) => `- ${t.id} · ${num(t.liters)} L`) : ['- Tidak ada']),
    '',
    `Cakupan per tanggal produksi : ${TRACE_ORDERS.length} order`,
    `Cakupan per silsilah susu    : ${f.orders.length} order`,
  ]
  const url = URL.createObjectURL(new Blob([lines.join('\n')], { type: 'text/plain;charset=utf-8' }))
  const a = document.createElement('a')
  a.href = url
  a.download = `penelusuran-${f.truck}.txt`
  a.click()
  URL.revokeObjectURL(url)
}

export function TelusurPage() {
  const [sel, setSel] = useState('ORD-07')
  const [dialogKey, setDialogKey] = useState<string | null>(null)
  const [suspect, setSuspect] = useState<Suspect | null>(null)
  const impactRef = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (suspect) impactRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' })
  }, [suspect])
  const [held, setHeld] = useState<Record<string, boolean>>({})
  const push = useToast((s) => s.push)
  const fwd = suspect ? TRACE_FORWARD[suspect.key] : null
  const affected = fwd?.orders.map((o) => o.id) ?? []
  const main = fwd?.orders.find((o) => o.id === 'ORD-07')
  const holdItems = fwd
    ? [
        ...fwd.orders.map((o) => ({
          id: o.id,
          icon: Box,
          title: `${o.id} · ${orderById[o.id]?.sku} · ${num(orderById[o.id]?.packs ?? 0)} pack`,
          sub: `Produksi ${orderById[o.id]?.time} · porsi ${fwd.truck} ${o.pct}%`,
          act: 'Tahan di gudang',
        })),
        ...fwd.tanks.map((t) => ({ id: t.id, icon: Container, title: `${t.id} · susu ${num(t.liters)} L`, sub: `Sisa ${fwd.truck}`, act: 'Kunci tangki' })),
      ]
    : []

  return (
    <div className="flex flex-col gap-5">
      <PageHeader
        title="Telusur asal susu"
        sub="Telusur mundur dari produk ke farm. Pilih farm di aliran mesin untuk menandai susunya bermasalah dan mematikan jalurnya."
      />

      <div className="grid gap-5 xl:grid-cols-[320px_1fr]">
        <Card>
          <CardTitle icon={Search} title="Order selesai" sub="7 Nov 2026" />
          <ul className="flex flex-col gap-2">
            {TRACE_ORDERS.map((o) => {
              const hit = affected.includes(o.id)
              return (
                <li key={o.id}>
                  <button
                    type="button"
                    onClick={() => setSel(o.id)}
                    className={cn(
                      'w-full cursor-pointer rounded-2xl p-3 text-left ring-1 transition',
                      sel === o.id ? 'bg-brand-soft ring-brand' : 'bg-bg ring-transparent hover:ring-line',
                    )}
                  >
                    <div className="flex items-center gap-2 text-sm font-extrabold">
                      {o.id} · {o.sku}
                      {hit && (
                        <Pill tone="danger" className="ml-auto">
                          Terdampak
                        </Pill>
                      )}
                    </div>
                    <div className="text-xs text-muted">
                      {o.time} · {num(o.packs)} pack
                    </div>
                  </button>
                </li>
              )
            })}
          </ul>
        </Card>
        <Card className="min-w-0">
          <CardTitle
            icon={Milk}
            title={`${TRACE.orderId} · ${TRACE.sku}`}
            sub={`${num(TRACE.qtyPack)} pack · cairan ${num(TRACE.liquidL)} L · ${TRACE.produced}`}
            right={sel !== 'ORD-07' ? <Pill tone="idle">Contoh: data ORD-07</Pill> : undefined}
          />
          <h3 className="mb-3 text-[11px] font-extrabold tracking-wide text-muted uppercase">Komposisi asal susu · 3 farm + perisa</h3>
          <Composition suspectKey={suspect?.key} />
        </Card>
      </div>

      <Card>
        <CardTitle
          icon={GitBranch}
          title={`Aliran mesin ${TRACE.orderId} · dari truk sampai pack`}
          sub="Setiap perpindahan susu tercatat: sumber, tujuan, tangki, waktu, volume. Pilih farm untuk menyorot jalurnya."
        />
        <TraceFlow
          key={suspect?.key ?? 'semua'}
          suspect={suspect}
          onMark={setDialogKey}
          onUnmark={() => {
            setSuspect(null)
            setHeld({})
          }}
        />
      </Card>
      {suspect && fwd && (
        <div ref={impactRef} className="flex scroll-mt-24 flex-col gap-5">
          <Banner
            tone="danger"
            icon={ShieldAlert}
            title={`Susu ${fwd.truck} (${fwd.farm}) ditandai bermasalah · ${suspect.reason}`}
            actions={
              <Button
                icon={Download}
                onClick={() => {
                  downloadReport(suspect, 'Rab, 11 Nov 2026 · 10.30')
                  push('Laporan penelusuran diunduh.')
                }}
              >
                Unduh laporan
              </Button>
            }
          >
            Sistem menelusuri ke mana saja susunya pergi, dari catatan transfer antar tangki.
          </Banner>

          <div className="grid grid-cols-2 gap-3 sm:gap-4 xl:grid-cols-4">
            <Kpi icon={Timer} label="Waktu telusur" value="< 1 menit" sub="Dari catatan transfer otomatis" />
            <Kpi icon={Box} label="Produk terdampak" value={`${fwd.orders.length} order`} sub={fwd.orders.map((o) => o.id).join(', ')} tone="danger" />
            <Kpi
              icon={ShieldAlert}
              label={`Porsi ${fwd.truck} di ORD-07`}
              value={main ? `${main.pct}%` : '0%'}
              sub="Order yang sedang ditelusuri"
              tone="warn"
            />
            <Kpi
              icon={Container}
              label="Masih di tangki"
              value={fwd.tanks.length ? `${num(fwd.tanks.reduce((a, t) => a + t.liters, 0))} L` : '0 L'}
              sub={fwd.tanks.map((t) => t.id).join(', ') || 'Tidak ada'}
              tone="idle"
            />
          </div>

          <div className="grid gap-5 xl:grid-cols-[1.2fr_1fr]">
            <Card>
              <CardTitle icon={Lock} title="Yang harus ditahan" sub={`Produk jadi dan stok yang mengandung susu ${fwd.truck}. Centang setelah dilakukan.`} />
              <ul className="flex flex-col gap-2.5">
                {holdItems.map((it) => (
                  <li key={it.id}>
                    <label className={cn('flex cursor-pointer items-center gap-3 rounded-2xl p-3.5 transition', held[it.id] ? 'bg-ok-soft' : 'bg-danger-soft')}>
                      <input
                        type="checkbox"
                        checked={!!held[it.id]}
                        onChange={(e) => setHeld({ ...held, [it.id]: e.target.checked })}
                        className="size-5 shrink-0 accent-[#1464FA]"
                      />
                      <it.icon className={cn('size-5 shrink-0', held[it.id] ? 'text-ok' : 'text-danger')} aria-hidden />
                      <span className="min-w-0 flex-1">
                        <span className="block text-sm font-extrabold">{it.title}</span>
                        <span className="block text-xs text-muted">{it.sub}</span>
                      </span>
                      <Pill tone={held[it.id] ? 'ok' : 'danger'} icon={Lock}>
                        {held[it.id] ? 'Sudah' : it.act}
                      </Pill>
                    </label>
                  </li>
                ))}
              </ul>
            </Card>
            <Card>
              <CardTitle
                icon={Scale}
                title="Cakupan penarikan"
                sub="Sekarang satu tanggal produksi ditarik semua. Dengan silsilah susu, cukup yang benar-benar terdampak."
              />
              <RecallScope affected={affected} />
            </Card>
          </div>
        </div>
      )}

      <MarkDialog
        sourceKey={dialogKey}
        onClose={() => setDialogKey(null)}
        onMark={(s) => {
          setSuspect(s)
          setHeld({})
          push(`Jalur susu ${TRACE_FORWARD[s.key].truck} dimatikan. ${TRACE_FORWARD[s.key].orders.length} order terdampak.`, 'info')
        }}
      />
    </div>
  )
}
