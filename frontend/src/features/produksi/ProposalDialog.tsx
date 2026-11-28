import { useState } from 'react'
import { useRevalidator } from 'react-router'
import { CircleCheck, Sparkles, X } from 'lucide-react'
import { Button } from '@/components/ui/primitives'
import { Dialog } from '@/components/ui/Dialog'
import { api, errorText } from '@/lib/api'
import { useProduction } from '@/stores/production'
import { useToast } from '@/stores/toast'
import { ScheduleProposalBody } from './ScheduleProposalBody'

/** Usulan jadwal dari engine (mesin/pipa berhenti, dampak susu dari tombol truk, susun dari Neraca). */
export function ProposalDialog() {
  const proposal = useProduction((s) => s.proposal)
  const open = useProduction((s) => s.proposalOpen)
  const openProposal = useProduction((s) => s.openProposal)
  const approve = useProduction((s) => s.approveProposal)
  const discard = useProduction((s) => s.discardProposal)
  const push = useToast((s) => s.push)
  const [busy, setBusy] = useState(false)
  const revalidator = useRevalidator()
  if (!proposal) return null
  const engine = proposal.data

  /** Setujui/tolak di backend lalu muat ulang halaman (jadwal berlaku berganti). */
  const decide = async (ok: boolean) => {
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

  return (
    <Dialog
      open={open}
      onClose={() => openProposal(false)}
      size="xl"
      icon={Sparkles}
      title={`Usulan jadwal V${engine.run_id} · ${proposal.title}`}
      sub={`Alasan: ${proposal.reason}. Hanya bagian yang belum berjalan yang diubah. Jadwal yang berlaku tetap sampai usulan disetujui.`}
      footer={
        <>
          <span className="mr-auto text-xs text-muted">Tutup dulu kalau ingin memutuskan nanti; usulan tetap tersimpan.</span>
          <Button variant="secondary" icon={X} disabled={busy} onClick={() => void decide(false)}>
            Tolak usulan
          </Button>
          <Button icon={CircleCheck} disabled={busy} onClick={() => void decide(true)}>
            Setujui jadwal
          </Button>
        </>
      }
    >
      <ScheduleProposalBody p={proposal.data} />
    </Dialog>
  )
}
