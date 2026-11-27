import { useEffect } from 'react'
import { useLocation } from 'react-router'
import { ArrowRight, TriangleAlert, X } from 'lucide-react'
import { Banner, ButtonLink } from '@/components/ui/primitives'
import { liter, pack } from '@/lib/format'
import { useClock } from '@/stores/clock'
import { alertVisible, useMilkAlert } from '@/stores/milkAlert'

const share = (p: number) => `${(p * 100).toLocaleString('id-ID', { maximumFractionDigits: 1 })}%`

/** Peringatan global: susu minggu berjalan tidak cukup. Satu banner per minggu. */
export function MilkAlertBanner() {
  const iso = useClock((s) => s.iso)
  const cek = useMilkAlert((s) => s.cek)
  const visible = useMilkAlert(alertVisible)
  const dismiss = useMilkAlert((s) => s.dismiss)
  const { pathname, search } = useLocation()
  useEffect(() => {
    void useMilkAlert.getState().refresh()
  }, [iso])
  if (!visible || !cek) return null
  const to = `/rencana/kecukupan-susu?minggu=${cek.minggu}`
  if (pathname === '/rencana/kecukupan-susu' && (search === '' || search === `?minggu=${cek.minggu}`)) return null
  const short = -cek.selisih_l
  const worst = cek.penyebab.find((p) => p.liter < 0)
  return (
    <Banner
      tone="danger"
      icon={TriangleAlert}
      title={`Susu minggu ${cek.minggu} kurang ±${liter(short)}`}
      className="mb-5"
      actions={
        <>
          <ButtonLink to={to} variant="danger" size="sm" icon={ArrowRight}>
            Lihat & atasi
          </ButtonLink>
          <button
            type="button"
            onClick={dismiss}
            aria-label="Tutup peringatan sampai ada kejadian baru"
            className="grid size-9 cursor-pointer place-items-center rounded-full bg-white text-muted ring-1 ring-line hover:text-ink"
          >
            <X className="size-4" aria-hidden />
          </button>
        </>
      }
    >
      {worst ? `Penyebab terbesar: ${worst.label} (${worst.truk.length ? `${worst.truk.length} truk, ` : ''}−${liter(-worst.liter)}). ` : ''}
      Setara {pack(cek.kurang_pack)} ({share(short / cek.kebutuhan_susu_l)} dari kebutuhan minggu ini).
    </Banner>
  )
}
