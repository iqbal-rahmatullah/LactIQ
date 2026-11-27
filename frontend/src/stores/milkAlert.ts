import { create } from 'zustand'
import { api, type MilkCheck } from '@/lib/api'
import { liter } from '@/lib/format'
import { weekOf } from '@/lib/weeks'
import { useClock } from './clock'
import { useToast } from './toast'

/** Satu banner untuk minggu berjalan (jam demo). Dihitung ulang setiap tombol truk / keputusan. */
interface MilkAlertState {
  cek: MilkCheck | null
  /** Kekurangan (L) saat banner ditutup: muncul lagi hanya kalau kekurangan bertambah. */
  hiddenAt: number | null
  apply: (next: MilkCheck) => void
  dismiss: () => void
  refresh: () => Promise<void>
}

export const alertVisible = (s: Pick<MilkAlertState, 'cek' | 'hiddenAt'>) => s.cek?.status === 'tidak_cukup' && s.hiddenAt === null

export const useMilkAlert = create<MilkAlertState>()((set, get) => ({
  cek: null,
  hiddenAt: null,
  apply: (next) => {
    const prev = get().cek
    const same = prev?.minggu === next.minggu
    let hiddenAt = same ? get().hiddenAt : null
    if (next.status === 'cukup') {
      if (same && prev.status === 'tidak_cukup') useToast.getState().push(`Susu minggu ${next.minggu} kembali cukup, lebih ${liter(next.selisih_l)}.`, 'ok')
      hiddenAt = null
    } else if (hiddenAt !== null && -next.selisih_l > hiddenAt) hiddenAt = null
    set({ cek: next, hiddenAt })
  },
  dismiss: () => set((s) => ({ hiddenAt: s.cek ? -s.cek.selisih_l : null })),
  refresh: async () => {
    const sekarang = useClock.getState().iso
    const res = await api
      .GET('/api/weekly-targets/{week}/milk-check', { params: { path: { week: weekOf(sekarang) }, query: { sekarang } } })
      .catch(() => null)
    if (res?.data) get().apply(res.data)
    else if (res?.response.status === 404) set({ cek: null, hiddenAt: null })
  },
}))
