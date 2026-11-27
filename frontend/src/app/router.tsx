import { lazy, type ComponentType } from 'react'
import { createBrowserRouter, Navigate } from 'react-router'
import { AppShell } from './AppShell'
import { NotFound } from './NotFound'
import { RouteError } from './RouteError'
import { jadwalTrukLoader, penerimaanLoader } from '@/features/penerimaan/loaders'
import { kecukupanLoader, planLoader } from '@/features/rencana/loaders'
import { trukLoader } from '@/features/pengaturan/loaders'

const page = <K extends string>(load: () => Promise<Record<K, ComponentType>>, name: K) => lazy(() => load().then((m) => ({ default: m[name] })))

const Beranda = page(() => import('@/features/beranda/BerandaPage'), 'BerandaPage')
const Blok = page(() => import('@/features/rencana/BlokPage'), 'BlokPage')
const PlanMingguan = page(() => import('@/features/rencana/PlanMingguanPage'), 'PlanMingguanPage')
const KecukupanSusu = page(() => import('@/features/rencana/KecukupanSusuPage'), 'KecukupanSusuPage')
const Penerimaan = page(() => import('@/features/penerimaan/PenerimaanPage'), 'PenerimaanPage')
const JadwalTruk = page(() => import('@/features/penerimaan/JadwalTrukPage'), 'JadwalTrukPage')
const Produksi = page(() => import('@/features/produksi/ProduksiPage'), 'ProduksiPage')
const Tangki = page(() => import('@/features/produksi/TangkiPage'), 'TangkiPage')
const Neraca = page(() => import('@/features/laporan/NeracaPage'), 'NeracaPage')
const Telusur = page(() => import('@/features/laporan/TelusurPage'), 'TelusurPage')
const DataPabrik = page(() => import('@/features/data-pabrik/DataPabrikPage'), 'DataPabrikPage')
const Aturan = page(() => import('@/features/pengaturan/AturanPage'), 'AturanPage')
const Truk = page(() => import('@/features/pengaturan/TrukPage'), 'TrukPage')

export const router = createBrowserRouter([
  {
    element: <AppShell />,
    errorElement: <RouteError />,
    children: [
      { path: '/', element: <Beranda /> },
      { path: '/rencana', element: <Blok /> },
      { path: '/rencana/plan', element: <PlanMingguan />, loader: planLoader },
      { path: '/rencana/kecukupan-susu', element: <KecukupanSusu />, loader: kecukupanLoader },
      { path: '/penerimaan', element: <Penerimaan />, loader: penerimaanLoader },
      { path: '/penerimaan/jadwal-truk', element: <JadwalTruk />, loader: jadwalTrukLoader },
      { path: '/produksi', element: <Produksi /> },
      { path: '/produksi/usulan', element: <Navigate to="/produksi" replace /> },
      { path: '/produksi/sensor', element: <Navigate to="/produksi" replace /> },
      { path: '/produksi/tangki', element: <Tangki /> },
      { path: '/laporan', element: <Neraca /> },
      { path: '/laporan/telusur', element: <Telusur /> },
      { path: '/laporan/penarikan', element: <Navigate to="/laporan/telusur" replace /> },
      { path: '/pengaturan', element: <DataPabrik /> },
      { path: '/pengaturan/aturan', element: <Aturan /> },
      { path: '/pengaturan/truk', element: <Truk />, loader: trukLoader },
      { path: '/data-pabrik', element: <Navigate to="/pengaturan" replace /> },
      { path: '*', element: <NotFound /> },
    ],
  },
])
