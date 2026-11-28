import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { createMemoryRouter, RouterProvider } from 'react-router'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { api } from '@/lib/api'
import { useProduction } from '@/stores/production'
import { useToast } from '@/stores/toast'
import { DownControl } from './DownControl'
import { loadDowntimes } from './loaders'

const reply = (data: unknown, status = 200) =>
  ({ data: status < 400 ? data : undefined, error: status < 400 ? undefined : data, response: new Response(null, { status }) }) as never

/** Catatan downtime dari `/api/schedule/weeks/{week}/downtime` (jam UTC; 03.30Z = 10.30 WIB). */
const downtime = (p: Record<string, unknown>) => ({
  id: 1,
  minggu: 2,
  aset: 'FL-03',
  jenis: 'Filling Machine',
  alasan: 'Sealing bermasalah',
  mulai: '2026-11-11T03:30:00Z',
  perkiraan_selesai: '2026-11-11T04:20:00Z',
  selesai: null,
  sumber_perkiraan: 'riwayat',
  catatan: '',
  usulan_id: null,
  dijadwalkan: true,
  ...p,
})

const initial = useProduction.getState()
beforeEach(() => useProduction.setState(initial, true))
afterEach(() => vi.restoreAllMocks())

describe('status berhenti dari backend', () => {
  it('muat ulang halaman: mesin & pipa yang masih berhenti tetap berhenti, yang sudah jalan tidak', async () => {
    vi.spyOn(api, 'GET').mockResolvedValue(
      reply([
        downtime({ id: 7 }),
        downtime({ id: 8, aset: 'TH-01', alasan: 'Bocor', catatan: 'Pipa DG-02>TH-01' }),
        downtime({ id: 9, aset: 'FL-05', selesai: '2026-11-11T03:00:00Z' }),
      ]),
    )
    await loadDowntimes()
    const s = useProduction.getState()
    expect(s.downtimes['FL-03']).toEqual({ start: '10.30', estimate: '11.20', reason: 'Sealing bermasalah', apiId: 7 })
    expect(s.machines['FL-03'].status).toBe('berhenti')
    expect(s.pipeDown['DG-02>TH-01']).toMatchObject({ reason: 'Bocor', apiId: 8 })
    expect(s.downtimes['TH-01']).toBeUndefined()
    expect(s.downtimes['FL-05']).toBeUndefined()
  })

  it('downtime yang sudah ditutup di tempat lain hilang dari peta', async () => {
    useProduction.getState().markDown('FL-03', { start: '10.30', estimate: '11.20', reason: 'Sealing bermasalah', apiId: 7 })
    vi.spyOn(api, 'GET').mockResolvedValue(reply([downtime({ id: 7, selesai: '2026-11-11T04:00:00Z' })]))
    await loadDowntimes()
    expect(useProduction.getState().downtimes['FL-03']).toBeUndefined()
    expect(useProduction.getState().machines['FL-03'].status).toBe('jalan')
  })

  it('server tidak terjangkau: status yang ada tidak dihapus', async () => {
    useProduction.getState().markDown('FL-03', { start: '10.30', estimate: '11.20', reason: 'Sealing bermasalah', apiId: 7 })
    vi.spyOn(api, 'GET').mockRejectedValue(new TypeError('fetch failed'))
    await loadDowntimes()
    expect(useProduction.getState().downtimes['FL-03']?.apiId).toBe(7)
  })

  it('pipa berhenti menyimpan id pipanya di catatan supaya bisa dikenali lagi', async () => {
    const post = vi.spyOn(api, 'POST').mockResolvedValue(reply({ downtime: downtime({ id: 8, aset: 'TH-01', catatan: 'Pipa DG-02>TH-01' }), usulan: null }))
    const router = createMemoryRouter([{ path: '/', element: <DownControl id="DG-02>TH-01" isPipe /> }])
    render(<RouterProvider router={router} />)
    await userEvent.click(await screen.findByRole('radio', { name: /Tandai berhenti/ }))
    await userEvent.click(screen.getByRole('button', { name: /Simpan & susun ulang/ }))
    expect(post).toHaveBeenCalledWith(
      '/api/schedule/weeks/{week}/downtime',
      expect.objectContaining({ body: expect.objectContaining({ aset: 'TH-01', catatan: 'Pipa DG-02>TH-01' }) }),
    )
    expect(useProduction.getState().pipeDown['DG-02>TH-01']?.apiId).toBe(8)
  })

  async function stop(id: string, isPipe: boolean) {
    const router = createMemoryRouter([{ path: '/', element: <DownControl id={id} isPipe={isPipe} /> }])
    render(<RouterProvider router={router} />)
    await userEvent.click(await screen.findByRole('radio', { name: /Tandai berhenti/ }))
    const other = screen.queryByRole('textbox', { name: 'Alasan berhenti: lainnya' })
    if (other) await userEvent.type(other, 'Pompa vakum mati') // degasser belum punya riwayat alasan
    await userEvent.click(screen.getByRole('button', { name: /Simpan & susun ulang/ }))
  }

  it('mesin di luar jadwal produksi: tercatat berhenti, pesannya bukan "belum ada jadwal"', async () => {
    vi.spyOn(api, 'POST').mockResolvedValue(reply({ downtime: downtime({ id: 11, aset: 'DG-01', jenis: 'Degassing', dijadwalkan: false }), usulan: null }))
    await stop('DG-01', false)
    expect(useProduction.getState().downtimes['DG-01']?.apiId).toBe(11)
    expect(useToast.getState().toasts.at(-1)?.text).toBe('DG-01 ditandai berhenti. Mesin ini di luar jadwal produksi, jadi jadwal tidak disusun ulang.')
  })

  it('pipa baru dari editor (id dengan akhiran #) memblokir aset hilirnya', async () => {
    const post = vi.spyOn(api, 'POST').mockResolvedValue(reply({ downtime: downtime({ id: 12, aset: 'ST-02' }), usulan: null }))
    await stop('SFP>ST-02#1732', true)
    expect(post).toHaveBeenCalledWith('/api/schedule/weeks/{week}/downtime', expect.objectContaining({ body: expect.objectContaining({ aset: 'ST-02' }) }))
  })
})
