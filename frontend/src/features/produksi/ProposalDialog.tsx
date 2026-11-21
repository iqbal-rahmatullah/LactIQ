import { useState } from 'react'
import { ArrowRight, CircleCheck, Clock3, Droplets, Power, Sparkles, TriangleAlert, X } from 'lucide-react'
import { Gantt } from '@/components/charts/Gantt'
import { Button, Card, CardTitle, Kpi, MachineImg, Pill } from '@/components/ui/primitives'
import { Dialog } from '@/components/ui/Dialog'
import { tankFile } from '@/lib/machines'
import { jam } from '@/lib/format'
import { ORDER_BY_ID } from '@/mocks/orders'
import { PIPES } from '@/mocks/plant'
import { useProduction, type Proposal } from '@/stores/production'
import { useReceiving } from '@/stores/receiving'
import { useToast } from '@/stores/toast'
import { AiSummary } from '@/features/assistant/AiSummary'
import { LabFailBody, LateTruckBody } from './ReceivingBodies'
import { labOptions, lateImpact, type LabOption } from './receivingPlan'
import type { GanttRow } from '@/types/domain'

const toH = (hhmm: string) => {
  const [h, m] = hhmm.split('.').map(Number)
  return h + m / 60
}

/** Cari pasangan filler (satu aseptic tank, produk sama) yang sedang jalan. */
type DownProposal = Extract<Proposal, { kind: 'berhenti' }>

function planFor(p: DownProposal) {
  const pipe = PIPES.find((x) => x.id === p.targetId)
  const filler = p.targetId.startsWith('FL-') ? p.targetId : undefined
  const at = filler ? PIPES.find((x) => x.to === filler)?.from : pipe?.to.startsWith('ST') ? pipe.to.replace('ST', 'AT') : undefined
  const pair = filler && at ? PIPES.find((x) => x.from === at && x.to !== filler && x.flowing)?.to : undefined
  const orderId = filler
    ? `ORD-${{ 'FL-01': '04', 'FL-02': '04', 'FL-03': '10', 'FL-04': '10', 'FL-05': '06', 'FL-06': '06', 'FL-07': '03', 'FL-09': '07', 'FL-10': '07' }[filler] ?? '06'}`
    : 'ORD-06'
  return { filler, at, pair, order: ORDER_BY_ID[orderId] ?? ORDER_BY_ID['ORD-06'] }
}

function DowntimeBody({ p }: { p: DownProposal }) {
  const { filler, at, pair, order } = planFor(p)
  const a = toH(p.start)
  const b = toH(p.estimate)
  const dur = Math.round((b - a) * 60)
  const strategy = pair ? 'pindah' : 'geser'
  const oldEnd = toH(order.end)
  const newEnd = strategy === 'pindah' ? oldEnd + (b - a) / 2 : oldEnd + (b - a)

  const rows: GanttRow[] = [
    {
      id: filler ?? p.targetId,
      label: filler ?? p.targetId.split('>')[1] ?? p.targetId,
      img: 'filler.png',
      muted: true,
      blocks: [
        { start: 8, end: a, color: order.color, label: order.id },
        { start: a, end: b, color: '#E5484D', label: 'berhenti', variant: 'down' },
        ...(strategy === 'geser' ? [{ start: b, end: newEnd, color: order.color, label: `${order.id} lanjut`, variant: 'new' as const }] : []),
        { start: a, end: oldEnd, color: '', label: '', variant: 'ghost' as const },
      ],
    },
    ...(pair
      ? [
          {
            id: pair,
            label: pair,
            img: 'filler.png',
            blocks: [
              { start: 8, end: a, color: order.color, label: order.id },
              { start: a, end: newEnd, color: order.color, label: `${order.id} + sisa`, variant: 'new' as const },
            ],
          },
        ]
      : []),
  ]
  const late = newEnd > toH(order.due.split(' ')[1] ?? '23.59')

  const who = filler ?? p.targetId
  return (
    <div className="flex flex-col gap-5">
      <AiSummary
        text={`${who} berhenti ${p.start}–${p.estimate} (${dur} menit) karena ${p.reason.toLowerCase()}. ${pair ? `Sisa ${order.id} dipindah ke ${pair} yang mengambil dari ${at}, jadi` : `${order.id} digeser, jadi`} ${order.id} selesai ${jam(newEnd)} (sebelumnya ${order.end})${late ? `, lewat batas ${order.due}.` : `, masih sebelum batas ${order.due}.`} Tidak ada CIP tambahan karena produknya sama.`}
        advice={late ? 'setujui lalu bawa sisa ke blok berikutnya, atau tambah jam kerja.' : `setujui; buang usulan kalau ${who} pulih lebih cepat.`}
      />
      <div className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
        <Kpi
          icon={late ? TriangleAlert : CircleCheck}
          label="Order tepat waktu"
          value={late ? '6 / 7' : '7 / 7'}
          sub={`${order.id} selesai ${jam(newEnd)}, batas ${order.due}`}
          tone={late ? 'danger' : 'ok'}
          emphasize={late}
        />
        <Kpi
          icon={ArrowRight}
          label={strategy === 'pindah' ? 'Dipindah ke pasangan' : 'Order digeser'}
          value={strategy === 'pindah' ? (pair ?? '-') : '1'}
          sub={strategy === 'pindah' ? `Satu aseptic tank (${at})` : `${order.id} mundur ${dur} menit`}
        />
        <Kpi icon={Power} label="Perkiraan berhenti" value={`${dur} menit`} sub={`${p.start}–${p.estimate}, dari riwayat`} tone="danger" />
        <Kpi icon={Droplets} label="CIP tambahan" value="0" sub="Produk sama, tidak perlu ganti rasa" />
      </div>

      <div className="grid gap-5 lg:grid-cols-[1fr_380px]">
        <Card className="min-w-0">
          <CardTitle icon={Clock3} title="Dampak di lantai produksi" sub="Kotak bergaris tebal = berubah di usulan · kotak putus-putus = rencana lama" />
          <div className="mb-5 flex flex-wrap items-center justify-center gap-3 rounded-2xl bg-bg p-4">
            {at && (
              <div className="flex flex-col items-center gap-1 rounded-2xl bg-white p-3 ring-1 ring-line">
                <MachineImg file={tankFile('aseptic', 0.65)} alt="" className="h-16 w-11" />
                <span className="text-sm font-extrabold">{at}</span>
              </div>
            )}
            <span className="h-2 w-10 rounded-full bg-casing" />
            <div className="flex flex-col items-center gap-1 rounded-2xl bg-danger-soft p-3 ring-2 ring-danger">
              <MachineImg file={filler ? 'filler.png' : 'sterilizer.png'} alt="" className="h-14 w-24" />
              <span className="text-sm font-extrabold text-danger">{filler ?? p.targetId}</span>
              <Pill tone="danger" solid>
                Berhenti {p.start}–{p.estimate}
              </Pill>
            </div>
            {pair && (
              <>
                <span className="flex flex-col items-center text-[11px] font-bold text-muted">
                  sisa {order.id}
                  <span className="mt-1 h-2 w-12 rounded-full bg-brand" />
                </span>
                <div className="flex flex-col items-center gap-1 rounded-2xl bg-ok-soft p-3 ring-2 ring-ok">
                  <MachineImg file="filler.png" alt="" className="h-14 w-24" />
                  <span className="text-sm font-extrabold text-ok">{pair}</span>
                  <Pill tone="ok" solid>
                    Mengerjakan sisa
                  </Pill>
                </div>
              </>
            )}
          </div>
          <Gantt rows={rows} start={8} end={18} step={2} now={a} minWidth={620} />
        </Card>

        <Card className="flex flex-col gap-4">
          <CardTitle icon={Sparkles} title="Penjelasan perubahan" className="mb-0" />
          <section>
            <h3 className="mb-1.5 text-[11px] font-extrabold tracking-wide text-muted uppercase">Yang berubah</h3>
            <ul className="flex flex-col gap-1.5 text-[13px]">
              <li className="flex flex-wrap items-center gap-2 rounded-xl bg-bg px-3 py-2">
                <b>{order.id}</b>
                <span className="text-muted">selesai {order.end}</span>
                <ArrowRight className="size-3.5 text-brand" aria-hidden />
                <b>selesai {jam(newEnd)}</b>
              </li>
              <li className="flex flex-wrap items-center gap-2 rounded-xl bg-bg px-3 py-2">
                <b>{filler ?? p.targetId}</b>
                <span className="text-muted">jalan</span>
                <ArrowRight className="size-3.5 text-brand" aria-hidden />
                <b>berhenti sampai {p.estimate}</b>
              </li>
            </ul>
          </section>
          <section>
            <h3 className="mb-1.5 text-[11px] font-extrabold tracking-wide text-muted uppercase">Kenapa begini</h3>
            <ul className="list-disc space-y-1 pl-5 text-[13px] leading-relaxed">
              {pair ? (
                <>
                  <li>
                    {pair} mengambil dari aseptic tank yang sama ({at}) dan boleh mengisi produk yang sama.
                  </li>
                  <li>
                    Menunggu {filler} pulih membuat {order.id} selesai lebih lama.
                  </li>
                </>
              ) : (
                <>
                  <li>Tidak ada mesin pengganti yang boleh mengerjakan produk ini.</li>
                  <li>Order digeser sepanjang waktu berhenti; order lain tidak terganggu.</li>
                </>
              )}
            </ul>
          </section>
          <div className={`flex items-start gap-2 rounded-2xl p-3.5 text-[13px] font-semibold ${late ? 'bg-warn-soft text-warn' : 'bg-ok-soft text-ok'}`}>
            {late ? <TriangleAlert className="size-4 shrink-0" /> : <CircleCheck className="size-4 shrink-0" />}
            {late
              ? 'Order lewat batas. Setujui dan bawa sisa ke blok berikutnya, atau tambah jam kerja.'
              : 'Aman disetujui. Kalau mesin pulih lebih cepat, buang usulan ini.'}
          </div>
        </Card>
      </div>
    </div>
  )
}

/** Usulan jadwal setelah mesin/pipa ditandai berhenti. Terbuka otomatis saat "Simpan & susun ulang". */
export function ProposalDialog() {
  const proposal = useProduction((s) => s.proposal)
  const open = useProduction((s) => s.proposalOpen)
  const openProposal = useProduction((s) => s.openProposal)
  const approve = useProduction((s) => s.approveProposal)
  const discard = useProduction((s) => s.discardProposal)
  const push = useToast((s) => s.push)
  const trucks = useReceiving((s) => s.trucks)
  const addTrucks = useReceiving((s) => s.addTrucks)
  const [choice, setChoice] = useState<LabOption['id'] | null>(null)
  if (!proposal) return null
  const truck = proposal.kind !== 'berhenti' ? trucks.find((t) => t.id === proposal.truckId) : undefined

  const approveNow = () => {
    if (proposal.kind === 'lab-gagal' && truck) {
      const lab = labOptions(truck)
      const o = lab.options.find((x) => x.id === (choice ?? lab.recommended))!
      addTrucks(o.trucks)
      push(
        o.trucks.length
          ? `Opsi ${o.id} disetujui. ${o.trucks.map((t) => t.id).join(' dan ')} dijadwalkan, lihat di Penerimaan.`
          : `Opsi ${o.id} disetujui. ${lab.order.id} jadi ${o.packs.toLocaleString('id-ID')} pack.`,
      )
    } else if (proposal.kind === 'truk-telat' && truck) {
      push(`Jadwal V4 disetujui. ${lateImpact(truck, proposal.lateMin).order.id} disesuaikan dengan kedatangan ${truck.id}.`)
    } else push('Jadwal V4 disetujui dan dikirim ke lini yang berubah.')
    approve()
    setChoice(null)
  }

  return (
    <Dialog
      open={open}
      onClose={() => openProposal(false)}
      size="xl"
      icon={Sparkles}
      title={`Usulan jadwal V4 · ${proposal.title}`}
      sub={`Alasan: ${proposal.reason}. Hanya bagian yang belum berjalan yang diubah. Jadwal V3 tetap berlaku sampai disetujui.`}
      footer={
        <>
          <span className="mr-auto text-xs text-muted">Tutup dulu kalau ingin memutuskan nanti; usulan tetap tersimpan.</span>
          <Button
            variant="secondary"
            icon={X}
            onClick={() => {
              discard()
              setChoice(null)
              push('Usulan dibuang. Jadwal V3 tetap berlaku.', 'info')
            }}
          >
            Buang usulan
          </Button>
          <Button icon={CircleCheck} onClick={approveNow}>
            {proposal.kind === 'lab-gagal' ? 'Setujui opsi' : 'Setujui jadwal'}
          </Button>
        </>
      }
    >
      {proposal.kind === 'berhenti' ? (
        <DowntimeBody p={proposal} />
      ) : proposal.kind === 'truk-telat' ? (
        <LateTruckBody p={proposal} />
      ) : (
        <LabFailBody p={proposal} choice={choice} onChoice={setChoice} />
      )}
    </Dialog>
  )
}
