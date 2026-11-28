import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { createMemoryRouter, RouterProvider } from 'react-router'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { api, type Target } from '@/lib/api'
import { weekOf } from '@/lib/weeks'
import { useClock } from '@/stores/clock'
import { planLoader } from './loaders'
import { PlanMingguanPage } from './PlanMingguanPage'

const target = (p: Partial<Target> = {}): Target => ({
  proposal_id: 'WPP-0090',
  sku_id: 'ESL-FC-1000-EXP',
  product_name: 'ESL Full Cream',
  pack_size_ml: 1000,
  market: 'EXP',
  target_packs: 10_000,
  final_packs: 10_000,
  susu_l: 10_000,
  mundur_packs: 0,
  mundur_dari_minggu: null,
  ...p,
})

const reply = (data: unknown, status = 200) =>
  ({ data: status < 400 ? data : undefined, error: status < 400 ? undefined : data, response: new Response(null, { status }) }) as never

function renderAt(url: string) {
  const router = createMemoryRouter(
    [
      { path: '/rencana/plan', element: <PlanMingguanPage />, loader: planLoader },
      { path: '/rencana', element: <p>Jadwal blok</p> },
    ],
    { initialEntries: [url] },
  )
  render(<RouterProvider router={router} />)
  return router
}

afterEach(() => vi.restoreAllMocks())

describe('Plan mingguan', () => {
  it('tanpa ?minggu= membuka minggu jam demo, sama seperti Jadwal blok dan Kecukupan susu', async () => {
    const minggu = weekOf(useClock.getState().iso)
    const get = vi.spyOn(api, 'GET').mockResolvedValue(reply({ detail: 'Target belum di-upload' }, 404))
    renderAt('/rencana/plan')
    expect(await screen.findByText(new RegExp(`Belum ada target untuk minggu ${minggu}`))).toBeInTheDocument()
    expect(get).toHaveBeenCalledWith('/api/weekly-targets/{week}', { params: { path: { week: minggu } } })
  })

  it('Pecah ke blok 3 hari membuka Jadwal blok minggu yang sedang dilihat', async () => {
    vi.spyOn(api, 'GET').mockImplementation((async (path: string) =>
      path === '/api/weekly-targets/{week}' ? reply([target()]) : reply({ detail: 'cek susu gagal' }, 500)) as never)
    const router = renderAt('/rencana/plan?minggu=3')
    await userEvent.click(await screen.findByRole('button', { name: /Pecah ke blok 3 hari/ }))
    expect(await screen.findByText('Jadwal blok')).toBeInTheDocument()
    expect(router.state.location.pathname + router.state.location.search).toBe('/rencana?minggu=3')
  })
})
