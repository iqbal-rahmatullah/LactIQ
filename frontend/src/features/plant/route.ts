import { useMemo } from 'react'
import { ORDER_BY_ID } from '@/mocks/orders'
import { useProduction } from '@/stores/production'

/** Kumpulan id mesin di rute order yang sedang dilacak, atau null kalau "Semua order". */
export function useRouteSet() {
  const orderFilter = useProduction((s) => s.orderFilter)
  return useMemo(() => {
    if (!orderFilter) return null
    const route = ORDER_BY_ID[orderFilter]?.route ?? []
    const set = new Set(route)
    if (route.some((r) => r.startsWith('SFP-'))) set.add('SFP')
    return set
  }, [orderFilter])
}
