import { useMemo } from 'react'
import { useProduction } from '@/stores/production'

/** Kumpulan id mesin di jalur kampanye yang sedang dilacak, atau null kalau "Semua kampanye". */
export function useRouteSet() {
  const orderFilter = useProduction((s) => s.orderFilter)
  const running = useProduction((s) => s.running)
  return useMemo(() => {
    if (!orderFilter) return null
    return new Set(running.find((r) => r.kode === orderFilter)?.machines ?? [])
  }, [orderFilter, running])
}
