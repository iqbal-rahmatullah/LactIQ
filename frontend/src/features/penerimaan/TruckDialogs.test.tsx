import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { api, type RawTank, type RawTanks, type Trip } from '@/lib/api'
import { useClock } from '@/stores/clock'
import { useToast } from '@/stores/toast'
import { TruckDialog } from './TruckDialogs'

const at = (jam: string | null, asli = false) => ({ jam, asli })
/** Truk sudah mulai degassing di UB-01 (DG-01); langkah berikutnya Selesai degassing. */
const trip = (p: Partial<Trip> = {}): Trip => ({
  delivery_id: 'FUT-RDLV-00007',
  delivery_note_no: 'SJ-01-20261111-F00007',
  farm_id: 'FARM-01',
  origin: 'impor',
  planned_departure_time: '2026-11-10T23:00:00Z',
  berangkat_awal: null,
  planned_volume_l: 27_405,
  eta_delivery_note: '2026-11-11T00:30:00Z',
  status: 'bongkar',
  berangkat: at('2026-11-10T23:00:00Z', true),
  tiba: at('2026-11-11T00:40:00Z', true),
  timbang_masuk: at('2026-11-11T00:45:00Z', true),
  sampel_mulai: at('2026-11-11T00:50:00Z', true),
  sampel_selesai: at('2026-11-11T01:00:00Z', true),
  lab_lolos: at('2026-11-11T01:35:00Z', true),
  masuk_bay: at('2026-11-11T01:40:00Z', true),
  degassing_mulai: at('2026-11-11T01:48:00Z', true),
  susu_siap: at('2026-11-11T02:25:00Z'),
  timbang_keluar: at('2026-11-11T02:37:00Z'),
  bay_id: 'UB-01',
  bay_pesanan: 'UB-01',
  degassing_id: 'DG-01',
  tank_id: null,
  tiba_rentang: null,
  susu_siap_rentang: null,
  lab_result: 'lolos',
  gross_weight_kg: 40_000,
  tare_weight_kg: null,
  received_volume_l: null,
  lebih_awal_mnt: null,
  dimajukan: false,
  ...p,
})
const tank = (id: string, isi: number, kapasitas: number): RawTank => ({
  tank_id: id,
  nama: `Raw Milk Tank ${id.slice(-1)}`,
  degasser: ['DG-01'],
  kapasitas_l: kapasitas,
  batas_diam_jam: 12,
  isi_l: isi,
  persen: isi / kapasitas,
  masuk_l: isi,
  keluar_l: 0,
  umur_tertua_jam: isi ? 2.5 : null,
  truk: [],
  peringatan: [],
})
const raw: RawTanks = {
  sekarang: '2026-11-11T03:30:00Z',
  jadwal_id: 7,
  tangki: [tank('RMT-01', 45_000, 80_000), tank('RMT-02', 60_000, 70_000), tank('RMT-03', 0, 60_000)],
  catatan: [],
}
const reply = (data: unknown, status = 200) =>
  ({ data: status < 400 ? data : undefined, error: status < 400 ? undefined : data, response: new Response(null, { status }) }) as never

/** GET isi tangki → `raw`; cek dampak jadwal sesudah simpan → 404 (tanpa jadwal berlaku). */
function mockApi(saved: Trip) {
  const get = vi
    .spyOn(api, 'GET')
    .mockImplementation(((url: string) =>
      Promise.resolve(url === '/api/tanks/raw' ? reply(raw) : reply({ detail: 'Jadwal minggu 2 belum dibuat' }, 404))) as never)
  const post = vi.spyOn(api, 'POST').mockResolvedValue(reply(saved))
  return { get, post }
}

const open = (t: Trip) => render(<TruckDialog truck={t} kind="susu_siap" busyBays={{}} onClose={() => {}} onDone={() => {}} />)

afterEach(() => vi.restoreAllMocks())

describe('Selesai degassing: tangki tujuan', () => {
  it('truk DG-01 memilih tangki susu mentah dengan isi terkini, lalu tank_id ikut dikirim', async () => {
    const { get, post } = mockApi(trip({ tank_id: 'RMT-03', susu_siap: at('2026-11-11T02:25:00Z', true) }))
    open(trip())
    const group = await screen.findByRole('radiogroup', { name: 'Pilih tangki tujuan' })
    expect(get).toHaveBeenCalledWith('/api/tanks/raw', { params: { query: { sekarang: useClock.getState().iso } } })
    expect(within(group).getAllByRole('radio')).toHaveLength(3)
    expect(within(group).getByText('Isi 45.000 / 80.000 L (56%)')).toBeInTheDocument()
    expect(within(group).getByText('Muat 35.000 L lagi')).toBeInTheDocument()
    expect(within(group).getByText('Sisa ruang 10.000 L, tidak muat')).toBeInTheDocument() // RMT-02, truk 27.405 L
    const save = screen.getByRole('button', { name: /^Simpan: selesai degassing/ })
    expect(save).toBeDisabled()
    await userEvent.click(within(group).getByRole('radio', { name: /RMT-03/ }))
    expect(save).toBeEnabled()
    await userEvent.click(save)
    expect(post).toHaveBeenCalledWith('/api/truck-trips/{delivery_id}/events', {
      params: { path: { delivery_id: 'FUT-RDLV-00007' }, query: { sekarang: useClock.getState().iso } },
      body: { jenis: 'degassing_selesai', bay_id: undefined, gross_weight_kg: undefined, tare_weight_kg: undefined, tank_id: 'RMT-03' },
    })
    expect(useToast.getState().toasts.at(-1)?.text).toMatch(/susu masuk RMT-03/)
  })

  it('truk DG-02 langsung ke thermizer tanpa pilihan tangki', async () => {
    const dg02 = trip({ bay_id: 'UB-03', bay_pesanan: 'UB-03', degassing_id: 'DG-02' })
    const { post } = mockApi({ ...dg02, susu_siap: at('2026-11-11T02:25:00Z', true) })
    open(dg02)
    expect(await screen.findByText('Langsung ke thermizer (DG-02)')).toBeInTheDocument()
    expect(screen.queryByRole('radiogroup', { name: 'Pilih tangki tujuan' })).toBeNull()
    await userEvent.click(screen.getByRole('button', { name: /^Simpan: selesai degassing/ }))
    expect(post).toHaveBeenCalledOnce()
    expect(post.mock.calls[0][1]).toMatchObject({ body: { jenis: 'degassing_selesai', tank_id: undefined } })
    expect(useToast.getState().toasts.at(-1)?.text).toMatch(/langsung ke thermizer/)
  })

  it('isi tangki gagal dimuat: alasan tampil dan tombol simpan terkunci', async () => {
    vi.spyOn(api, 'GET').mockResolvedValue(reply({ detail: 'Server sibuk' }, 500))
    open(trip())
    expect(await screen.findByText('Isi tangki belum termuat: Server sibuk')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /^Simpan: selesai degassing/ })).toBeDisabled()
  })
})
