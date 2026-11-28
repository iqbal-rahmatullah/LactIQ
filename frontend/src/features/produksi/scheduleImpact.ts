import { api, type TruckEventKind } from '@/lib/api'
import { weekOf } from '@/lib/weeks'
import { useProduction } from '@/stores/production'
import { useToast } from '@/stores/toast'

/** Setelah tombol truk: cek dampak jam susu siap ke jadwal berlaku (cepat, tanpa solver). Kalau
 * ada potongan yang harus mundur atau bisa maju, engine menyusun usulan lalu dialog global terbuka
 * di halaman ini. Tanpa jadwal berlaku (404) tidak ada yang dilakukan. */
export async function proposeIfImpacted(sekarang: string, jenis: TruckEventKind, truk: string) {
  const week = weekOf(sekarang)
  const impact = await api.GET('/api/schedule/weeks/{week}/milk-impact', { params: { path: { week }, query: { sekarang } } }).catch(() => null)
  const d = impact?.data
  if (!d || d.status === 'aman') return
  const push = useToast.getState().push
  push(`${d.pesan} Menyusun usulan jadwal…`, 'info')
  const alasan = d.status === 'maju' ? 'susu_lebih_awal' : jenis === 'lab_gagal' || jenis === 'tidak_datang' ? 'susu_kurang' : 'susu_telat'
  const res = await api
    .POST('/api/schedule/weeks/{week}/proposals', {
      params: { path: { week }, query: { sekarang } },
      body: { alasan, catatan: `Dari truk ${truk}.` },
    })
    .catch(() => null)
  if (!res?.data) return push('Usulan jadwal belum tersusun. Coba lagi dari halaman Jadwal.', 'danger')
  const title = d.status === 'maju' ? `Susu ${truk} siap lebih awal` : `Susu kurang/terlambat (${truk})`
  useProduction.getState().propose({ kind: 'jadwal', title, reason: d.pesan, data: res.data })
}
