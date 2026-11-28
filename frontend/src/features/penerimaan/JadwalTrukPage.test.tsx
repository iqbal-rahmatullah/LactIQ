import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { createMemoryRouter, RouterProvider } from 'react-router'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { api, type BayPlan, type Trip } from '@/lib/api'
import { useClock } from '@/stores/clock'
import { useToast } from '@/stores/toast'
import { JadwalTrukPage } from './JadwalTrukPage'

const at = (jam: string | null) => ({ jam, asli: false })
/** Truk 1 Nov (ETA surat jalan 06.05 WIB); default: lolos lab 08.01 dan langsung masuk bay. */
const trip = (id: string, p: Partial<Trip> = {}): Trip =>
  ({
    delivery_id: id,
    farm_id: 'FARM-01',
    planned_volume_l: 27405,
    planned_departure_time: '2026-10-31T21:38:00Z',
    berangkat_awal: null,
    eta_delivery_note: '2026-10-31T23:05:00Z',
    tiba: at('2026-11-01T00:07:00Z'),
    tiba_rentang: null,
    susu_siap: at('2026-11-01T01:43:00Z'),
    lab_lolos: at('2026-11-01T01:01:00Z'),
    masuk_bay: at('2026-11-01T01:01:00Z'),
    ...p,
  }) as Trip

const plan = (p: Partial<BayPlan> = {}): BayPlan => ({
  mulai: '2026-11-01',
  sampai: '2026-11-30',
  truk: 8,
  bentrok: 0,
  antre_mnt: 0,
  sisa_bentrok: 0,
  sisa_antre_mnt: 0,
  susu_siap_geser_mnt: 0,
  tidak_bisa_digeser: [],
  batas_maju_mnt: 60,
  geser: [],
  ...p,
})

function renderPage(trips: Trip[]) {
  const router = createMemoryRouter([{ path: '/', element: <JadwalTrukPage />, loader: () => ({ trips, mulai: '2026-11-01' }) }])
  render(<RouterProvider router={router} />)
}

async function uploadFile() {
  const input = document.querySelector<HTMLInputElement>('input[type=file]')!
  await userEvent.upload(input, new File(['x'], 'jadwal_truk_november_padat.xlsx'))
}

afterEach(() => vi.restoreAllMocks())

describe('Jadwal truk: antre bay', () => {
  it('banner kuning menghitung truk yang diperkirakan antre bay minggu ini', async () => {
    renderPage([trip('FUT-RDLV-00001'), trip('FUT-RDLV-00005', { masuk_bay: at('2026-11-01T01:26:00Z') })])
    expect(await screen.findByText('1 truk diperkirakan antre bay minggu ini')).toBeInTheDocument()
    expect(screen.getByText(/Total 25 mnt menunggu bay di pabrik/)).toBeInTheDocument()
    expect(screen.getByText('Antre bay ≈ 25 mnt')).toBeInTheDocument()
  })

  it('truk yang dimajukan ke bay kosong diberi tanda maju', async () => {
    renderPage([
      trip('FUT-RDLV-00001', { planned_departure_time: '2026-10-31T21:18:00Z', berangkat_awal: '2026-10-31T21:38:00Z' }),
      trip('FUT-RDLV-00005', { planned_departure_time: '2026-10-31T22:11:00Z', berangkat_awal: '2026-10-31T21:38:00Z' }),
    ])
    expect(await screen.findByText('1 truk berangkat lebih awal dan 1 truk lebih lambat dari jadwal awal supaya bay tidak bentrok.')).toBeInTheDocument()
    expect(screen.getByText('Berangkat 04.18 (maju 20 mnt)')).toBeInTheDocument()
  })

  it('banner hijau kalau tidak ada yang antre; truk yang dimundurkan diberi tanda', async () => {
    renderPage([trip('FUT-RDLV-00005', { planned_departure_time: '2026-10-31T22:11:00Z', berangkat_awal: '2026-10-31T21:38:00Z' })])
    expect(await screen.findByText('Tidak ada truk yang antre bay minggu ini')).toBeInTheDocument()
    expect(screen.getByText('1 truk berangkat lebih lambat dari jadwal awal supaya bay tidak bentrok.')).toBeInTheDocument()
    expect(screen.getByText('Berangkat 05.11 (mundur 33 mnt)')).toBeInTheDocument()
  })

  it('tombol Atur jam berangkat meminta usulan untuk minggu yang tampil, dengan jam demo sekarang', async () => {
    const get = vi.spyOn(api, 'GET').mockResolvedValue({ data: plan({ sampai: '2026-11-07', bentrok: 1, antre_mnt: 25 }), response: new Response() } as never)
    renderPage([trip('FUT-RDLV-00005', { masuk_bay: at('2026-11-01T01:26:00Z') })])
    await userEvent.click(await screen.findByRole('button', { name: /Atur jam berangkat/ }))
    const sekarang = useClock.getState().iso // truk yang jadwal berangkatnya sudah lewat tidak digeser
    expect(get).toHaveBeenCalledWith('/api/truck-schedule/bay-plan', { params: { query: { mulai: '2026-11-01', sampai: '2026-11-07', sekarang } } })
    expect(await screen.findByText('Atur jam berangkat supaya bay tidak bentrok')).toBeInTheDocument()
  })

  it('setelah upload, usulan untuk seluruh rentang file langsung tampil kalau ada yang bentrok', async () => {
    vi.spyOn(api, 'POST').mockResolvedValue({
      data: { jumlah: 8, hari_mulai: '2026-11-01', hari_selesai: '2026-11-30', diganti: 0 },
      response: new Response(),
    } as never)
    const get = vi.spyOn(api, 'GET').mockResolvedValue({ data: plan({ bentrok: 4, antre_mnt: 120 }), response: new Response() } as never)
    renderPage([])
    await screen.findByText(/Upload Excel jadwal truk sebulan/)
    await uploadFile()
    expect(await screen.findByText('Atur jam berangkat supaya bay tidak bentrok')).toBeInTheDocument()
    const sekarang = useClock.getState().iso
    expect(get).toHaveBeenCalledWith('/api/truck-schedule/bay-plan', { params: { query: { mulai: '2026-11-01', sampai: '2026-11-30', sekarang } } })
  })

  it('setelah upload, cukup pesan singkat kalau tidak ada yang bentrok', async () => {
    vi.spyOn(api, 'POST').mockResolvedValue({
      data: { jumlah: 8, hari_mulai: '2026-11-01', hari_selesai: '2026-11-30', diganti: 0 },
      response: new Response(),
    } as never)
    vi.spyOn(api, 'GET').mockResolvedValue({ data: plan(), response: new Response() } as never)
    renderPage([])
    await screen.findByText(/Upload Excel jadwal truk sebulan/)
    await uploadFile()
    await waitFor(() => expect(useToast.getState().toasts.at(-1)?.text).toBe('Tidak ada truk yang antre bay (8 truk dicek).'))
    expect(screen.queryByText('Atur jam berangkat supaya bay tidak bentrok')).not.toBeInTheDocument()
  })
})
