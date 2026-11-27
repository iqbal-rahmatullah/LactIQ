import { fireEvent, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { api, type BayPlan, type BayShift } from '@/lib/api'
import { useToast } from '@/stores/toast'
import { BayPlanDialog } from './BayPlanDialog'

/** Truk 5 dan 6 (1 Nov) diusulkan mundur supaya tidak antre bay. */
const geser = (id: string, lama: string, baru: string, antre: number): BayShift => ({
  delivery_id: id,
  farm_id: 'FARM-01',
  planned_volume_l: 27405,
  berangkat_lama: lama,
  berangkat_baru: baru,
  geser_mnt: (new Date(baru).getTime() - new Date(lama).getTime()) / 60_000,
  eta_baru: '2026-10-31T23:41:00Z',
  antre_lama_mnt: antre,
  bay_id: 'UB-01',
  masuk_bay: '2026-11-01T01:50:00Z',
  susu_siap_lama: '2026-11-01T02:31:00Z',
  susu_siap_baru: '2026-11-01T02:31:00Z',
})
const plan = (p: Partial<BayPlan> = {}): BayPlan => ({
  mulai: '2026-11-01',
  sampai: '2026-11-01',
  truk: 8,
  bentrok: 2,
  antre_mnt: 54,
  sisa_bentrok: 0,
  sisa_antre_mnt: 0,
  susu_siap_geser_mnt: 0,
  tidak_bisa_digeser: [],
  geser: [
    geser('FUT-RDLV-00005', '2026-10-31T21:38:00Z', '2026-10-31T22:11:00Z', 29), // 04.38 → 05.11 WIB
    geser('FUT-RDLV-00006', '2026-10-31T21:40:00Z', '2026-10-31T22:05:00Z', 25), // 04.40 → 05.05 WIB
  ],
  ...p,
})
const ok = (jumlah: number) => ({ data: { jumlah }, response: new Response() }) as never
const timeInput = (id: string) => screen.getByLabelText<HTMLInputElement>(`Jam berangkat baru ${id} (WIB)`)

afterEach(() => vi.restoreAllMocks())

describe('Dialog atur jam berangkat', () => {
  it('menampilkan bentrok sekarang, hasil usulan, dan jam lama → baru tiap truk', () => {
    render(<BayPlanDialog plan={plan()} onClose={() => {}} onApplied={() => {}} />)
    expect(screen.getByText('2 truk antre bay')).toBeInTheDocument()
    expect(screen.getByText('Tidak ada yang antre')).toBeInTheDocument()
    expect(screen.getByText('Tetap')).toBeInTheDocument() // susu siap tidak berubah
    expect(screen.getByText('Antre bay 29 mnt')).toBeInTheDocument()
    expect(screen.getByText('Mundur 33 mnt')).toBeInTheDocument()
    expect(timeInput('FUT-RDLV-00005').value).toBe('2026-11-01T05:11')
    expect(screen.getByRole('button', { name: /Terapkan 2 jam baru/ })).toBeEnabled()
  })

  it('mengirim hanya truk yang dicentang, dengan jam ubahan PPIC dalam WIB', async () => {
    const post = vi.spyOn(api, 'POST').mockResolvedValue(ok(1))
    const onApplied = vi.fn()
    render(<BayPlanDialog plan={plan()} onClose={() => {}} onApplied={onApplied} />)
    await userEvent.click(screen.getByLabelText('Geser FUT-RDLV-00006'))
    fireEvent.change(timeInput('FUT-RDLV-00005'), { target: { value: '2026-11-01T05:30' } })
    expect(screen.getByText('Mundur 52 mnt')).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: /Terapkan 1 jam baru/ }))
    expect(post).toHaveBeenCalledWith('/api/truck-schedule/bay-plan/apply', {
      body: { perubahan: [{ delivery_id: 'FUT-RDLV-00005', planned_departure_time: '2026-11-01T05:30:00+07:00' }] },
    })
    expect(onApplied).toHaveBeenCalledOnce()
    expect(useToast.getState().toasts.at(-1)?.text).toMatch(/^1 truk berangkat lebih lambat/)
  })

  it('menampilkan alasan dari server dan tidak menutup dialog kalau ditolak', async () => {
    const detail = 'FUT-RDLV-00005: jam berangkat hanya boleh mundur dari 01/11 04.38 WIB'
    vi.spyOn(api, 'POST').mockResolvedValue({ error: { detail }, response: new Response(null, { status: 422 }) } as never)
    const onApplied = vi.fn()
    render(<BayPlanDialog plan={plan()} onClose={() => {}} onApplied={onApplied} />)
    await userEvent.click(screen.getByRole('button', { name: /Terapkan 2 jam baru/ }))
    expect(await screen.findByText(detail)).toBeInTheDocument()
    expect(onApplied).not.toHaveBeenCalled()
  })

  it('jam lebih awal dari jadwal sekarang ditandai', () => {
    render(<BayPlanDialog plan={plan()} onClose={() => {}} onApplied={() => {}} />)
    fireEvent.change(timeInput('FUT-RDLV-00005'), { target: { value: '2026-11-01T04:30' } })
    expect(screen.getByText('Lebih awal 8 mnt')).toBeInTheDocument()
  })

  it('mengosongkan isian jam kembali ke usulan LactIQ', () => {
    render(<BayPlanDialog plan={plan()} onClose={() => {}} onApplied={() => {}} />)
    fireEvent.change(timeInput('FUT-RDLV-00005'), { target: { value: '2026-11-01T05:30' } })
    fireEvent.change(timeInput('FUT-RDLV-00005'), { target: { value: '' } })
    expect(timeInput('FUT-RDLV-00005').value).toBe('2026-11-01T05:11')
    expect(screen.getByText('Mundur 33 mnt')).toBeInTheDocument()
  })

  it('"Pilih semua" mencentang dan menghapus centang semua truk', async () => {
    render(<BayPlanDialog plan={plan()} onClose={() => {}} onApplied={() => {}} />)
    await userEvent.click(screen.getByLabelText('Pilih semua truk'))
    expect(screen.getByRole('button', { name: /Terapkan 0 jam baru/ })).toBeDisabled()
    await userEvent.click(screen.getByLabelText('Pilih semua truk'))
    expect(screen.getByRole('button', { name: /Terapkan 2 jam baru/ })).toBeEnabled()
  })

  it('kalau semua truk yang antre sudah berangkat, hanya ada penjelasan dan tombol Tutup', () => {
    render(
      <BayPlanDialog plan={plan({ bentrok: 1, sisa_bentrok: 1, geser: [], tidak_bisa_digeser: ['FUT-RDLV-00005'] })} onClose={() => {}} onApplied={() => {}} />,
    )
    expect(screen.getByText(/1 truk tetap antre karena sudah berangkat: FUT-RDLV-00005/)).toBeInTheDocument()
    expect(screen.getByText('Tutup', { selector: 'footer button' })).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /Terapkan/ })).not.toBeInTheDocument()
  })
})
