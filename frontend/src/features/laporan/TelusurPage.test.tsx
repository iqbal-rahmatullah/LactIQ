import { render, screen, within } from '@testing-library/react'
import { createMemoryRouter, RouterProvider } from 'react-router'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { api, type Campaign, type CampaignTrace, type TruckTrace } from '@/lib/api'
import { telusurLoader } from './loaders'
import { TelusurPage } from './TelusurPage'

/** Kampanye J1-03 jalan Rab 11 Nov 08.00–12.00 WIB (sudah mulai pada jam demo 10.30). */
const camp: Campaign = {
  kode: 'J1-03',
  path_id: 'J1',
  cairan: 'ESL-FC',
  mulai: '2026-11-11T01:00:00Z',
  selesai: '2026-11-11T05:00:00Z',
  cip_selesai: '2026-11-11T06:40:00Z',
  mulai_menit: 3480,
  selesai_menit: 3720,
  susu_l: 60_000,
  packs: 60_000,
  runs: [{ sku_id: 'ESL-FC-1000-EXP', filler: 'FL-01', menit: 240, packs: 60_000 }],
  slots: [],
}
const schedule = {
  id: 7,
  mulai: '2026-11-07T23:00:00Z',
  jalur: [{ path_id: 'J1', sterilizer: 'ST-01', aseptic_tank: 'AT-01', fillers: ['FL-01', 'FL-02'], gap_min: 100, hold_min: 480 }],
  kampanye: [camp],
  nama_cairan: { 'ESL-FC': 'ESL Full Cream' },
}
const share = (p: Partial<CampaignTrace['sumber'][number]>) => ({
  delivery_id: null,
  farm_id: null,
  siap: null,
  volume_l: 0,
  liter: 0,
  porsi: 0,
  tangki_id: null,
  langsung: false,
  tercatat: false,
  ...p,
})
const trace: CampaignTrace = {
  kampanye: camp,
  nama: 'ESL Full Cream',
  sumber: [
    share({ volume_l: 10_000, liter: 10_000, porsi: 1 / 6 }),
    share({
      delivery_id: 'FUT-RDLV-00101',
      farm_id: 'FARM-01',
      siap: '2026-11-11T00:00:00Z',
      volume_l: 27_500,
      liter: 22_500,
      porsi: 0.375,
      tangki_id: 'RMT-01',
      tercatat: true,
    }),
    share({
      delivery_id: 'FUT-RDLV-00103',
      farm_id: 'FARM-03',
      siap: '2026-11-11T01:30:00Z',
      volume_l: 27_500,
      liter: 20_000,
      porsi: 1 / 3,
      langsung: true,
      tercatat: true,
    }),
    share({ delivery_id: 'FUT-RDLV-00104', farm_id: 'FARM-02', siap: '2026-11-11T02:00:00Z', volume_l: 27_405, liter: 7_500, porsi: 0.125 }),
  ],
}
const truck: TruckTrace = {
  delivery_id: 'FUT-RDLV-00101',
  farm_id: 'FARM-01',
  volume_l: 27_500,
  siap: '2026-11-11T00:00:00Z',
  tangki_id: 'RMT-01',
  langsung: false,
  tercatat: true,
  dipakai: [{ kampanye: camp, nama: 'ESL Full Cream', liter: 22_500 }],
  dipakai_mulai: '2026-11-11T02:15:00Z',
  dipakai_selesai: '2026-11-11T03:00:00Z',
  sisa_l: 5_000,
  pack_ditahan: 60_000,
  pack_satu_hari: 150_000,
}
const reply = (data: unknown) => ({ data, response: new Response() }) as never

function renderAt(url: string, truk: TruckTrace = truck) {
  vi.spyOn(api, 'GET').mockImplementation(((path: string) =>
    Promise.resolve(
      path === '/api/schedule/bundle' ? reply({ berlaku: schedule, usulan: null }) : path === '/api/schedule/trace/truck' ? reply(truk) : reply(trace),
    )) as never)
  const router = createMemoryRouter([{ path: '/laporan/telusur', element: <TelusurPage />, loader: telusurLoader }], { initialEntries: [url] })
  render(<RouterProvider router={router} />)
}

afterEach(() => vi.restoreAllMocks())

describe('Telusur asal susu: yang tercatat dan yang perkiraan', () => {
  it('telusur mundur: tangki tiap truk dari catatan pompa, jam perkiraan bertanda ≈', async () => {
    renderAt('/laporan/telusur?kampanye=J1-03')
    expect(await screen.findByText('Yang tercatat dan yang perkiraan')).toBeInTheDocument()
    expect(screen.queryByText(/Selesai pompa belum ada/)).toBeNull()
    const table = screen.getByRole('table')
    const row = (id: string) => within(within(table).getByText(id).closest('tr')!)
    expect(row('FUT-RDLV-00101').getByText('RMT-01')).toBeInTheDocument()
    expect(row('FUT-RDLV-00101').getByText('Rab 07.00')).toBeInTheDocument() // jam selesai pompa asli
    expect(row('FUT-RDLV-00103').getByText('Langsung ke thermizer')).toBeInTheDocument()
    expect(row('FUT-RDLV-00104').getByText('belum tercatat')).toBeInTheDocument()
    expect(row('FUT-RDLV-00104').getByText('≈ Rab 09.00')).toBeInTheDocument() // perkiraan saat jadwal disusun
    expect(screen.getByText('RMT-01 tercatat · sebagian langsung ke thermizer · porsi diperkirakan')).toBeInTheDocument()
  })

  it('telusur maju: tangki & jam pompa tercatat, pemakaian tetap perkiraan', async () => {
    renderAt('/laporan/telusur?truk=FUT-RDLV-00101')
    expect(await screen.findByText('Jam pompa & tangki tercatat; pemakaian diperkirakan (paling lama siap dipakai dulu)')).toBeInTheDocument()
    expect(screen.getByText('Rab 07.00 (tercatat)')).toBeInTheDocument()
    expect(screen.getByText('Masih di RMT-01: 5.000 L (perkiraan).')).toBeInTheDocument()
  })

  it('telusur maju truk DG-02: susunya tidak pernah di tangki, jadi tertulis belum ditarik thermizer', async () => {
    const dg02 = { ...truck, delivery_id: 'FUT-RDLV-00103', farm_id: 'FARM-03', tangki_id: null, langsung: true, sisa_l: 27_500 }
    renderAt('/laporan/telusur?truk=FUT-RDLV-00103', dg02)
    expect(await screen.findByText('Belum ditarik thermizer: 27.500 L (perkiraan).')).toBeInTheDocument()
    expect(screen.queryByText(/Masih di tangki/)).toBeNull()
    expect(screen.getAllByText('Langsung ke thermizer').length).toBeGreaterThan(0)
  })
})
