import { Milk } from 'lucide-react'

/** Tampil sekali saat aplikasi pertama dibuka, selama data awal dimuat dari server. */
export function Loading() {
  return (
    <div className="grid min-h-dvh place-items-center bg-bg" role="status">
      <span className="flex items-center gap-3 text-sm font-bold text-muted">
        <span className="grid size-10 animate-pulse place-items-center rounded-2xl bg-brand text-white">
          <Milk className="size-5" aria-hidden />
        </span>
        Memuat LactIQ…
      </span>
    </div>
  )
}
