import { Suspense } from 'react'
import { Link, NavLink, Outlet, useLocation, useRevalidator } from 'react-router'
import { Bell, Clock3, FastForward, Milk, Settings } from 'lucide-react'
import { LoadingBarContainer } from 'react-top-loading-bar'
import { cn } from '@/lib/cn'
import { clockLabel, useClock } from '@/stores/clock'
import { Toaster } from '@/components/ui/Toaster'
import { ProposalDialog } from '@/features/produksi/ProposalDialog'
import { MilkAlertBanner } from '@/features/rencana/MilkAlertBanner'
import { SensorDialog } from '@/features/produksi/SensorDialog'
import { NAV, SETTINGS, type NavItem } from './nav'
import { PageFallback, RouteProgress } from './TopLoader'

const isActive = (item: NavItem, path: string) => (item.to === '/' ? path === '/' : path.startsWith(item.to))

function Logo() {
  return (
    <Link to="/" className="flex items-center gap-2.5" aria-label="LactIQ, ke Beranda">
      <span className="grid size-10 place-items-center rounded-2xl bg-brand text-white shadow-[0_8px_20px_-8px_rgb(20_100_250/0.7)]">
        <Milk className="size-5" aria-hidden />
      </span>
      <span className="text-lg font-extrabold tracking-tight">LactIQ</span>
    </Link>
  )
}

/** Jam demo: tombol hari H mencatat jam ini. Maju 15 menit lalu data halaman dimuat ulang. */
function DemoClock() {
  const iso = useClock((s) => s.iso)
  const advance = useClock((s) => s.advance)
  const { revalidate } = useRevalidator()
  return (
    <span className="hidden items-center gap-1.5 rounded-full bg-white py-1 pr-1 pl-3 text-xs font-bold ring-1 ring-line md:flex">
      <Clock3 className="size-4 text-brand" aria-hidden />
      {clockLabel(iso)}
      <button
        type="button"
        onClick={() => {
          advance(15)
          void revalidate()
        }}
        className="ml-1 flex cursor-pointer items-center gap-1 rounded-full bg-brand-soft px-2 py-1 text-brand hover:bg-brand hover:text-white"
        aria-label="Majukan jam demo 15 menit"
      >
        <FastForward className="size-3.5" aria-hidden />
        15 mnt
      </button>
    </span>
  )
}

function SubNav({ item }: { item: NavItem }) {
  const { pathname } = useLocation()
  if (!item.tabs) return null
  return (
    <nav aria-label={`Sub-menu ${item.label}`} className="-mx-1 mb-5 flex gap-1 overflow-x-auto px-1">
      {item.tabs.map((t) => {
        const active = pathname === t.to
        return (
          <Link
            key={t.to}
            to={t.to}
            aria-current={active ? 'page' : undefined}
            className={cn(
              'rounded-full px-4 py-2 text-[13px] font-bold whitespace-nowrap transition',
              active ? 'bg-ink text-white' : 'bg-white text-muted ring-1 ring-line hover:text-ink',
            )}
          >
            {t.label}
          </Link>
        )
      })}
    </nav>
  )
}

export function AppShell() {
  const { pathname } = useLocation()
  const current = [...NAV, SETTINGS].find((n) => isActive(n, pathname))

  return (
    <LoadingBarContainer props={{ color: '#1464FA', height: 3, shadow: true, waitingTime: 250 }}>
      <RouteProgress />
      <div className="min-h-dvh">
        <header className="sticky top-0 z-30 border-b border-line/70 bg-bg/85 backdrop-blur-md">
          <div className="mx-auto flex h-16 max-w-[1600px] items-center gap-4 px-4 sm:px-6 lg:h-[72px] lg:px-8">
            <Logo />
            <nav aria-label="Menu utama" className="mx-auto hidden items-center gap-1 rounded-full bg-white p-1.5 shadow-card ring-1 ring-line/70 lg:flex">
              {NAV.map((item) => {
                const Icon = item.icon
                return (
                  <NavLink
                    key={item.to}
                    to={item.to}
                    end={item.to === '/'}
                    className={({ isActive: a }) =>
                      cn(
                        'flex items-center gap-2 rounded-full px-4 py-2 text-sm font-bold transition',
                        a || isActive(item, pathname) ? 'bg-brand-soft text-brand' : 'text-muted hover:text-ink',
                      )
                    }
                  >
                    <Icon className="size-4" aria-hidden />
                    {item.label}
                  </NavLink>
                )
              })}
            </nav>
            <div className="ml-auto flex items-center gap-2 lg:ml-0">
              <DemoClock />
              <button
                type="button"
                className="relative grid size-10 cursor-pointer place-items-center rounded-full bg-white ring-1 ring-line hover:text-brand"
                aria-label="Notifikasi, 3 baru"
              >
                <Bell className="size-[18px]" />
                <span className="absolute top-1.5 right-1.5 size-2.5 rounded-full bg-danger ring-2 ring-white" />
              </button>
              <NavLink
                to={SETTINGS.to}
                className={({ isActive: a }) =>
                  cn('grid size-10 place-items-center rounded-full ring-1 ring-line transition', a ? 'bg-brand text-white' : 'bg-white hover:text-brand')
                }
                aria-label="Pengaturan"
                title="Pengaturan"
              >
                <Settings className="size-[18px]" />
              </NavLink>
              <span className="hidden items-center gap-2 rounded-full bg-white py-1 pr-3 pl-1 ring-1 ring-line sm:flex">
                <span className="grid size-8 place-items-center rounded-full bg-brand-soft text-xs font-extrabold text-brand">PP</span>
                <span className="text-xs leading-tight font-bold">
                  PPIC
                  <span className="block font-medium text-muted">Shift 1</span>
                </span>
              </span>
            </div>
          </div>
        </header>

        <main className="mx-auto max-w-[1600px] px-4 pt-5 pb-28 sm:px-6 lg:px-8 lg:pt-7 lg:pb-12">
          {current && <SubNav item={current} />}
          <MilkAlertBanner />
          <Suspense fallback={<PageFallback />}>
            <Outlet />
          </Suspense>
        </main>

        <nav
          aria-label="Menu utama"
          className="fixed inset-x-0 bottom-0 z-30 border-t border-line bg-white/95 pb-[env(safe-area-inset-bottom)] backdrop-blur-md lg:hidden"
        >
          <div className="mx-auto grid max-w-xl grid-cols-5">
            {NAV.map((item) => {
              const Icon = item.icon
              const active = isActive(item, pathname)
              return (
                <Link
                  key={item.to}
                  to={item.to}
                  aria-current={active ? 'page' : undefined}
                  className={cn('flex flex-col items-center gap-1 py-2.5 text-[11px] font-bold', active ? 'text-brand' : 'text-muted')}
                >
                  <span className={cn('grid h-7 w-12 place-items-center rounded-full transition', active && 'bg-brand-soft')}>
                    <Icon className="size-5" aria-hidden />
                  </span>
                  {item.short}
                </Link>
              )
            })}
          </div>
        </nav>
        <ProposalDialog />
        <SensorDialog />
        <Toaster />
      </div>
    </LoadingBarContainer>
  )
}
