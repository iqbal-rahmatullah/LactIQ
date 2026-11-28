import { render, screen, within } from '@testing-library/react'
import { createMemoryRouter, RouterProvider } from 'react-router'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { api, type AssetBody, type RawTank, type RawTanks } from '@/lib/api'
import { useClock } from '@/stores/clock'
import { tangkiLoader } from './loaders'
import { TangkiPage } from './TangkiPage'

const asset = (asset_id: string, asset_type: string, capacity_l: number, hours: number): AssetBody => ({
  asset_id,
  asset_type,
  asset_name: asset_id,
  compatible_product_family: [],
  capacity_l,
  holding_time_limit_hours: hours,
  cip_duration_minutes: 75,
})
const ASSETS = [
  asset('RMT-01', 'Raw Milk Tank', 80_000, 12),
  asset('RMT-02', 'Raw Milk Tank', 70_000, 12),
  asset('RMT-03', 'Raw Milk Tank', 60_000, 10),
  asset('SFP-01', 'SFP Storage Tank', 30_000, 18),
  asset('AT-01', 'Aseptic Tank', 20_000, 8),
]
const tank = (p: Partial<RawTank> & { tank_id: string }): RawTank => ({
  nama: `Raw Milk Tank ${p.tank_id.slice(-1)}`,
  degasser: ['DG-01'],
  kapasitas_l: 80_000,
  batas_diam_jam: 12,
  isi_l: 0,
  persen: 0,
  masuk_l: 0,
  keluar_l: 0,
  umur_tertua_jam: null,
  truk: [],
  peringatan: [],
  ...p,
})
/** Jam demo Rab 11 Nov 10.30: RMT-01 berisi 2 truk, RMT-02 kepenuhan & terlalu lama, RMT-03 kosong. */
const RAW: RawTanks = {
  sekarang: '2026-11-11T03:30:00Z',
  jadwal_id: 7,
  catatan: [],
  tangki: [
    tank({
      tank_id: 'RMT-01',
      isi_l: 45_000,
      persen: 0.5625,
      masuk_l: 57_500,
      keluar_l: 12_500,
      umur_tertua_jam: 4.2,
      truk: [
        { delivery_id: 'FUT-RDLV-00101', farm_id: 'FARM-01', masuk: '2026-11-11T00:00:00Z', volume_l: 27_500, sisa_l: 15_000 },
        { delivery_id: 'FUT-RDLV-00104', farm_id: 'FARM-02', masuk: '2026-11-11T03:00:00Z', volume_l: 30_000, sisa_l: 30_000 },
      ],
    }),
    tank({
      tank_id: 'RMT-02',
      kapasitas_l: 70_000,
      isi_l: 72_000,
      persen: 72_000 / 70_000,
      masuk_l: 72_000,
      umur_tertua_jam: 13,
      truk: [{ delivery_id: 'FUT-RDLV-00090', farm_id: 'FARM-03', masuk: '2026-11-10T14:30:00Z', volume_l: 72_000, sisa_l: 72_000 }],
      peringatan: ['Isi ≈ 72.000 L melebihi kapasitas 70.000 L.', 'Susu tertua sudah 13 jam di tangki, lewat batas diam 12 jam.'],
    }),
    tank({ tank_id: 'RMT-03', kapasitas_l: 60_000, batas_diam_jam: 10 }),
  ],
}
const reply = (data: unknown, status = 200) =>
  ({ data: status < 400 ? data : undefined, error: status < 400 ? undefined : data, response: new Response(null, { status }) }) as never

function mockApi(raw: RawTanks | null) {
  return vi
    .spyOn(api, 'GET')
    .mockImplementation(((url: string) =>
      Promise.resolve(
        url === '/api/tanks/raw'
          ? raw
            ? reply(raw)
            : reply({ detail: 'Server sibuk' }, 500)
          : url === '/api/plant-config'
            ? reply({ assets: ASSETS, connections: [] })
            : url === '/api/truck-trips'
              ? reply([])
              : reply({ berlaku: null, usulan: null }),
      )) as never)
}

function renderPage() {
  const router = createMemoryRouter([{ path: '/produksi/tangki', element: <TangkiPage />, loader: tangkiLoader }], {
    initialEntries: ['/produksi/tangki'],
  })
  render(<RouterProvider router={router} />)
}

afterEach(() => vi.restoreAllMocks())

describe('Halaman Tangki: isi tangki susu mentah', () => {
  it('kartu per RMT: isi, persen, umur susu tertua vs batas, truk di dalamnya, dan peringatan', async () => {
    const get = mockApi(RAW)
    renderPage()
    expect(await screen.findByText('Isi tangki susu mentah: masuk tercatat, keluar perkiraan')).toBeInTheDocument()
    expect(screen.queryByText('Isi per tangki belum tercatat')).toBeNull()
    expect(get).toHaveBeenCalledWith('/api/tanks/raw', { params: { query: { sekarang: useClock.getState().iso } } })

    const rmt1 = within(screen.getByRole('article', { name: 'Tangki RMT-01' }))
    expect(rmt1.getByText('≈ 45.000 L')).toBeInTheDocument()
    expect(rmt1.getByText('dari 80.000 L')).toBeInTheDocument()
    expect(rmt1.getByText('56%')).toBeInTheDocument()
    expect(rmt1.getByText('Masuk tercatat 57.500 L − keluar perkiraan 12.500 L')).toBeInTheDocument()
    expect(rmt1.getByText('Susu tertua 4,2 jam · batas diam 12 jam')).toBeInTheDocument()
    expect(rmt1.getByText('FUT-RDLV-00101')).toBeInTheDocument()
    expect(rmt1.getByText('sisa ≈ 15.000 L')).toBeInTheDocument()
    expect(rmt1.queryByRole('list', { name: 'Peringatan RMT-01' })).toBeNull()

    const rmt2 = within(screen.getByRole('article', { name: 'Tangki RMT-02' }))
    const warn = within(rmt2.getByRole('list', { name: 'Peringatan RMT-02' }))
    expect(warn.getByText('Isi ≈ 72.000 L melebihi kapasitas 70.000 L.')).toBeInTheDocument()
    expect(warn.getByText('Susu tertua sudah 13 jam di tangki, lewat batas diam 12 jam.')).toBeInTheDocument()

    const rmt3 = within(screen.getByRole('article', { name: 'Tangki RMT-03' }))
    expect(rmt3.getByText('Kosong: belum ada susu tercatat di tangki ini.')).toBeInTheDocument()

    // grup tangki lain tetap dari master
    expect(screen.getByText('Tangki simpan (SFP) · 1')).toBeInTheDocument()
    expect(screen.getByText('SFP-01')).toBeInTheDocument()
  })

  it('catatan dari server tampil (mis. belum ada jadwal berlaku)', async () => {
    const note = 'Belum ada jadwal produksi berlaku minggu ini, jadi susu keluar belum diperkirakan: isi = semua susu yang tercatat masuk sejak Minggu 06.00.'
    mockApi({ ...RAW, jadwal_id: null, catatan: [note] })
    renderPage()
    expect(await screen.findByText(note)).toBeInTheDocument()
  })

  it('isi tangki gagal dimuat: kartu RMT kembali ke data master dan error tampil', async () => {
    mockApi(null)
    renderPage()
    expect(await screen.findByText('Sebagian data belum termuat dari server')).toBeInTheDocument()
    expect(screen.getByText('Server sibuk')).toBeInTheDocument()
    expect(screen.queryByRole('article', { name: 'Tangki RMT-01' })).toBeNull()
    expect(screen.getByText('Tangki susu mentah · 3')).toBeInTheDocument()
    expect(screen.getByText('RMT-01')).toBeInTheDocument()
  })
})
