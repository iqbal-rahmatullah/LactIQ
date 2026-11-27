import { CalendarRange, Factory, FileBarChart2, LayoutDashboard, Settings, Truck, type LucideIcon } from 'lucide-react'

export interface NavItem {
  to: string
  label: string
  short: string
  icon: LucideIcon
  tabs?: { to: string; label: string }[]
}

export const NAV: NavItem[] = [
  { to: '/', label: 'Beranda', short: 'Beranda', icon: LayoutDashboard },
  {
    to: '/rencana',
    label: 'Rencana',
    short: 'Rencana',
    icon: CalendarRange,
    tabs: [
      { to: '/rencana', label: 'Jadwal blok 3 hari' },
      { to: '/rencana/plan', label: 'Plan mingguan' },
      { to: '/rencana/kecukupan-susu', label: 'Kecukupan susu' },
    ],
  },
  {
    to: '/penerimaan',
    label: 'Penerimaan',
    short: 'Truk',
    icon: Truck,
    tabs: [
      { to: '/penerimaan', label: 'Hari ini' },
      { to: '/penerimaan/jadwal-truk', label: 'Jadwal truk' },
    ],
  },
  {
    to: '/produksi',
    label: 'Produksi',
    short: 'Produksi',
    icon: Factory,
    tabs: [
      { to: '/produksi', label: 'Peta aliran' },
      { to: '/produksi/tangki', label: 'Tangki' },
    ],
  },
  {
    to: '/laporan',
    label: 'Laporan',
    short: 'Laporan',
    icon: FileBarChart2,
    tabs: [
      { to: '/laporan', label: 'Neraca volume' },
      { to: '/laporan/telusur', label: 'Telusur asal susu' },
    ],
  },
]

export const SETTINGS: NavItem = {
  to: '/pengaturan',
  label: 'Pengaturan',
  short: 'Atur',
  icon: Settings,
  tabs: [
    { to: '/pengaturan', label: 'Mesin & pipa' },
    { to: '/pengaturan/aturan', label: 'Aturan & batas' },
    { to: '/pengaturan/truk', label: 'Truk' },
  ],
}
