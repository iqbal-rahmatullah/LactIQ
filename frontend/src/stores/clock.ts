import { create } from 'zustand'
import { createJSONStorage, persist } from 'zustand/middleware'
import { jamWib } from '@/lib/format'
import { NOW_ISO } from '@/mocks/plant'

const WIB_MS = 7 * 3_600_000

/** ISO WIB (+07:00) `min` menit setelah `iso`. */
export function addMinutesWib(iso: string, min: number) {
  const wib = new Date(new Date(iso).getTime() + min * 60_000 + WIB_MS)
  return `${wib.toISOString().slice(0, 16)}:00+07:00`
}

const dayFmt = new Intl.DateTimeFormat('id-ID', { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric', timeZone: 'Asia/Jakarta' })
export const clockLabel = (iso: string) => `${dayFmt.format(new Date(iso))} · ${jamWib(iso)}`

/** Jam demo (November belum terjadi). Tombol hari H mencatat jam ini sebagai jam klik. Disimpan per
 * tab (sessionStorage): muat ulang halaman tidak memundurkan jam ke bawah langkah yang sudah tercatat. */
interface ClockState {
  iso: string
  advance: (min: number) => void
}

export const useClock = create<ClockState>()(
  persist(
    (set) => ({
      iso: NOW_ISO,
      advance: (min) => set((s) => ({ iso: addMinutesWib(s.iso, min) })),
    }),
    { name: 'lactiq-jam-demo', storage: createJSONStorage(() => sessionStorage), partialize: (s) => ({ iso: s.iso }) },
  ),
)
