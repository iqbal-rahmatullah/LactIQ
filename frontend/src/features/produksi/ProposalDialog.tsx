import { useState } from 'react'
import { useRevalidator } from 'react-router'
import { CircleCheck, Sparkles, X } from 'lucide-react'
import { Button } from '@/components/ui/primitives'
import { Dialog } from '@/components/ui/Dialog'
import { api, errorText } from '@/lib/api'
import { useProduction } from '@/stores/production'
import { useReceiving } from '@/stores/receiving'
import { useToast } from '@/stores/toast'
import { LabFailBody, LateTruckBody } from './ReceivingBodies'
import { labOptions, lateImpact, type LabOption } from './receivingPlan'
import { ScheduleProposalBody } from './ScheduleProposalBody'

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
  const [busy, setBusy] = useState(false)
  const revalidator = useRevalidator()
  if (!proposal) return null
  const truck = proposal.kind !== 'jadwal' ? trucks.find((t) => t.id === proposal.truckId) : undefined
  const engine = proposal.kind === 'jadwal' ? proposal.data : null

  /** Usulan engine: setujui/tolak di backend lalu muat ulang halaman (jadwal berlaku berganti). */
  const decide = async (ok: boolean) => {
    if (!engine) return
    setBusy(true)
    try {
      const params = { params: { path: { run_id: engine.run_id } } }
      const res = ok ? await api.POST('/api/schedule/proposals/{run_id}/approve', params) : await api.POST('/api/schedule/proposals/{run_id}/reject', params)
      if (!res.data) return push(`${ok ? 'Belum disetujui' : 'Belum ditolak'}: ${errorText(res.error)}`, 'danger')
      if (ok) approve()
      else discard()
      push(
        ok ? `Jadwal V${engine.run_id} berlaku. Lini yang berubah sudah bisa dilihat di peta & jadwal.` : 'Usulan ditolak. Jadwal lama tetap berlaku.',
        ok ? 'ok' : 'info',
      )
      await revalidator.revalidate()
    } catch {
      push(errorText(null), 'danger')
    } finally {
      setBusy(false)
    }
  }

  const approveNow = () => {
    if (engine) return void decide(true)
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
      title={engine ? `Usulan jadwal V${engine.run_id} · ${proposal.title}` : `Usulan jadwal V4 · ${proposal.title}`}
      sub={`Alasan: ${proposal.reason}. Hanya bagian yang belum berjalan yang diubah. Jadwal yang berlaku tetap sampai usulan disetujui.`}
      footer={
        <>
          <span className="mr-auto text-xs text-muted">Tutup dulu kalau ingin memutuskan nanti; usulan tetap tersimpan.</span>
          <Button
            variant="secondary"
            icon={X}
            disabled={busy}
            onClick={() => {
              if (engine) return void decide(false)
              discard()
              setChoice(null)
              push('Usulan dibuang. Jadwal lama tetap berlaku.', 'info')
            }}
          >
            {engine ? 'Tolak usulan' : 'Buang usulan'}
          </Button>
          <Button icon={CircleCheck} disabled={busy} onClick={approveNow}>
            {proposal.kind === 'lab-gagal' ? 'Setujui opsi' : 'Setujui jadwal'}
          </Button>
        </>
      }
    >
      {proposal.kind === 'jadwal' ? (
        <ScheduleProposalBody p={proposal.data} />
      ) : proposal.kind === 'truk-telat' ? (
        <LateTruckBody p={proposal} />
      ) : (
        <LabFailBody p={proposal} choice={choice} onChoice={setChoice} />
      )}
    </Dialog>
  )
}
