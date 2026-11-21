import { Link } from 'react-router'
import { Compass } from 'lucide-react'
import { Card } from '@/components/ui/primitives'

export function NotFound() {
  return (
    <Card className="mx-auto mt-10 flex max-w-lg flex-col items-center gap-3 text-center">
      <Compass className="size-10 text-brand" aria-hidden />
      <h1 className="text-xl font-extrabold">Halaman tidak ditemukan</h1>
      <p className="text-sm text-muted">Alamat ini tidak ada di LactIQ.</p>
      <Link to="/" className="rounded-full bg-brand px-5 py-2.5 text-sm font-bold text-white">
        Kembali ke Beranda
      </Link>
    </Card>
  )
}
