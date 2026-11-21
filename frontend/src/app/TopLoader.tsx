import { useEffect } from 'react'
import { useLocation } from 'react-router'
import { useLoadingBar } from 'react-top-loading-bar'

let pending = 0 // halaman lazy yang masih dimuat; bar baru selesai saat semuanya siap

export function RouteProgress() {
  const { pathname } = useLocation()
  const { start, complete } = useLoadingBar()
  useEffect(() => {
    start('continuous', 25)
    const t = setTimeout(() => pending === 0 && complete(), 280)
    return () => clearTimeout(t)
  }, [pathname, start, complete])
  return null
}

/** Fallback Suspense: bar tetap berjalan sampai kode halaman selesai dimuat. */
export function PageFallback() {
  const { start, complete } = useLoadingBar()
  useEffect(() => {
    pending++
    start('continuous', 25)
    return () => {
      if (--pending === 0) complete()
    }
  }, [start, complete])
  return <div className="grid h-64 place-items-center text-sm font-semibold text-muted">Memuat…</div>
}
