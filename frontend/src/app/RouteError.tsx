import { isRouteErrorResponse, useRouteError } from 'react-router'
import { TriangleAlert } from 'lucide-react'

export function RouteError() {
  const error = useRouteError()
  const message = isRouteErrorResponse(error) ? `${error.status} ${error.statusText}` : error instanceof Error ? error.message : 'Terjadi kesalahan.'
  return (
    <div className="grid min-h-dvh place-items-center bg-bg p-6">
      <div className="flex max-w-md flex-col items-center gap-3 rounded-card bg-white p-8 text-center shadow-card">
        <TriangleAlert className="size-10 text-danger" aria-hidden />
        <h1 className="text-xl font-extrabold">Halaman gagal dimuat</h1>
        <p className="text-sm text-muted">{message}</p>
        <a href="/" className="rounded-full bg-brand px-5 py-2.5 text-sm font-bold text-white">
          Kembali ke Beranda
        </a>
      </div>
    </div>
  )
}
