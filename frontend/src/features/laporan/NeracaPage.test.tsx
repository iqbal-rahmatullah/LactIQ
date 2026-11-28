import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { createMemoryRouter, RouterProvider } from 'react-router'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { api, type NeracaDay, type NeracaPlan, type NeracaPlanDay } from '@/lib/api'
import { useClock } from '@/stores/clock'
import { neracaLoader } from './loaders'
import { NeracaPage } from './NeracaPage'

/** Satu hari log: 1 juta L diterima, 537.000 L setara susu masuk tangki simpan. */
const logDay = (p: Partial<NeracaDay> = {}): NeracaDay => ({
  day: '2026-10-30',
  trucks: 50,
  received_l: 1_000_000,
  sfp_in_l: 560_000,
  sfp_milk_l: 537_000,
  sterilized_l: 558_000,
  filled_l: 556_000,
  good_l: 550_000,
  reject_l: 5_000,
  sample_l: 1_000,
  good_packs: 600_000,
  complete: true,
  ...p,
})

const planDay = (day: string, p: Partial<NeracaPlanDay> = {}): NeracaPlanDay => ({
  day,
  trucks: 30,
  received_l: 822_000,
  thermizer_l: 800_000,
  sfp_in_l: 850_000,
  filled_l: 840_000,
  packs: 900_000,
  surplus_l: 22_000,
  raw_start_l: 150_000,
  raw_end_l: 172_000,
  raw_min_l: 120_000,
  raw_max_l: 200_000,
  raw_over_h: 0,
  ...p,
})

/** Minggu 2 (8–14 Nov); jam demo Rab 11 Nov melewati kapasitas tangki mentah. */
const plan = (): NeracaPlan => ({
  week: 2,
  run_id: 7,
  created_at: '2026-11-07T23:00:00Z',
  stock_l: 150_000,
  raw_capacity_l: 210_000,
  days: ['08', '09', '10', '11', '12', '13', '14'].map((d) =>
    planDay(`2026-11-${d}`, d === '11' ? { trucks: 33, received_l: 900_000, raw_max_l: 236_000, raw_over_h: 3.5 } : {}),
  ),
})

const reply = (data: unknown, status = 200) =>
  ({ data: status < 400 ? data : undefined, error: status < 400 ? undefined : data, response: new Response(null, { status }) }) as never

function renderAt(url: string) {
  const router = createMemoryRouter([{ path: '/laporan', element: <NeracaPage />, loader: neracaLoader }], { initialEntries: [url] })
  render(<RouterProvider router={router} />)
}

afterEach(() => vi.restoreAllMocks())

describe('Neraca volume: realisasi (log pabrik)', () => {
  it('memecah selisih truk → tangki simpan jadi susu masuk proses dan tidak masuk proses', async () => {
    const get = vi.spyOn(api, 'GET').mockResolvedValue(reply([logDay()]))
    renderAt('/laporan')
    expect(await screen.findByText('Masuk proses')).toBeInTheDocument()
    expect(get).toHaveBeenCalledWith('/api/neraca')
    expect(screen.getByText('537.000 L')).toBeInTheDocument()
    expect(screen.getByText('53,7% dari susu diterima')).toBeInTheDocument()
    expect(screen.getByText('Tidak masuk proses')).toBeInTheDocument()
    expect(screen.getByText('463.000 L')).toBeInTheDocument()
    expect(screen.getByText('46,3% dari susu diterima')).toBeInTheDocument()
    expect(screen.getByText('Tujuan belum tercatat')).toBeInTheDocument()
    expect(screen.queryByText('Belum terjelaskan')).not.toBeInTheDocument()
  })

  it('log lama tanpa setara susu memakai liter tangki simpan', async () => {
    vi.spyOn(api, 'GET').mockResolvedValue(reply([logDay({ sfp_milk_l: null })]))
    renderAt('/laporan')
    expect(await screen.findByText('44,0% dari susu diterima')).toBeInTheDocument()
  })

  it('server mati: pesan error, bukan halaman kosong', async () => {
    vi.spyOn(api, 'GET').mockRejectedValue(new TypeError('fetch failed'))
    renderAt('/laporan')
    expect(await screen.findByText('Neraca belum termuat dari server')).toBeInTheDocument()
    expect(screen.getByText('Server LactIQ tidak bisa dihubungi')).toBeInTheDocument()
  })
})

describe('Neraca volume: rencana (jadwal produksi)', () => {
  it('pilihan Rencana memuat neraca minggu jam demo, hari ini terpilih, dan peringatan lewat kapasitas', async () => {
    const get = vi
      .spyOn(api, 'GET')
      .mockImplementation(((path: string) => Promise.resolve(path === '/api/neraca' ? reply([logDay()]) : reply(plan()))) as never)
    renderAt('/laporan')
    await userEvent.click(await screen.findByRole('radio', { name: /Rencana \(jadwal produksi\)/ }))
    expect(await screen.findByText('Tangki susu mentah melewati kapasitas 210.000 L')).toBeInTheDocument()
    expect(get).toHaveBeenLastCalledWith('/api/neraca/rencana', { params: { query: { minggu: 2 } } })
    expect(screen.getByText(/Rab 11 ±3,5 jam/)).toBeInTheDocument()
    expect(screen.getByText(/puncak 236\.000 L/)).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Rab 11' })).toHaveAttribute('aria-pressed', 'true')
    expect(screen.getByText('33 truk · jam susu siap')).toBeInTheDocument() // aliran hari terpilih
    expect(screen.getByRole('radio', { name: /Rencana/ })).toHaveAttribute('aria-checked', 'true')
  })

  it('belum ada jadwal: tombol Susun jadwal produksi menyusun usulan, lalu menunggu persetujuan di Jadwal blok', async () => {
    let usulan: unknown = null
    const get = vi
      .spyOn(api, 'GET')
      .mockImplementation(((path: string) =>
        Promise.resolve(
          path === '/api/schedule/bundle' ? reply({ berlaku: null, usulan }) : reply({ detail: 'Jadwal produksi minggu 2 belum disusun' }, 404),
        )) as never)
    let done: (v: unknown) => void = () => {}
    const post = vi.spyOn(api, 'POST').mockReturnValue(new Promise((r) => (done = r)) as never)
    renderAt('/laporan?tampilan=rencana')
    expect(await screen.findByText('Jadwal produksi minggu 2 belum disusun')).toBeInTheDocument()
    expect(get).toHaveBeenCalledWith('/api/schedule/bundle', { params: { query: { minggu: 2 } } })
    await userEvent.click(screen.getByRole('button', { name: 'Susun jadwal produksi' }))
    expect(screen.getByRole('button', { name: /Menghitung/ })).toBeDisabled()
    expect(screen.getByText(/±1 menit/)).toBeInTheDocument()
    const sekarang = useClock.getState().iso
    // jadwal berlaku tidak berubah sampai PPIC menyetujui usulan (aturan inti #4)
    expect(post).toHaveBeenCalledWith('/api/schedule/weeks/{week}/generate', { params: { path: { week: 2 }, query: { usulan: true, sekarang } } })
    usulan = { id: 7, status: 'usulan' }
    done(reply({ run_id: 7 }))
    expect(await screen.findByText('Usulan jadwal V7 menunggu persetujuan')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: /Periksa & setujui di Jadwal blok/ })).toHaveAttribute('href', '/rencana')
    expect(screen.queryByRole('button', { name: 'Susun jadwal produksi' })).not.toBeInTheDocument()
  })

  it('usulan yang sudah ada langsung diarahkan ke Jadwal blok, tanpa menyusun ulang', async () => {
    vi.spyOn(api, 'GET').mockImplementation(((path: string) =>
      Promise.resolve(
        path === '/api/schedule/bundle'
          ? reply({ berlaku: null, usulan: { id: 4, status: 'usulan' } })
          : reply({ detail: 'Jadwal produksi minggu 2 belum disusun' }, 404),
      )) as never)
    renderAt('/laporan?tampilan=rencana')
    expect(await screen.findByText('Usulan jadwal V4 menunggu persetujuan')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Susun jadwal produksi' })).not.toBeInTheDocument()
  })

  it('error server selain 404 ditampilkan sebagai error', async () => {
    vi.spyOn(api, 'GET').mockResolvedValue(reply({ detail: 'Database sedang sibuk' }, 500))
    renderAt('/laporan?tampilan=rencana')
    expect(await screen.findByText('Neraca rencana belum termuat dari server')).toBeInTheDocument()
    expect(screen.getByText('Database sedang sibuk')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Susun jadwal produksi' })).not.toBeInTheDocument()
  })
})
