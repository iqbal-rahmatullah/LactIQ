import { lazy, type ComponentType } from 'react'
import { createBrowserRouter, Navigate } from 'react-router'
import { AppShell } from './AppShell'
import { NotFound } from './NotFound'
import { RouteError } from './RouteError'
import { Loading } from './Loading'
import { rootLoader } from './settings'
import { jadwalTrukLoader, penerimaanLoader } from '@/features/penerimaan/loaders'
import { jadwalLoader, kecukupanLoader, planLoader } from '@/features/rencana/loaders'
import { aturanLoader, mesinPipaLoader, trukLoader } from '@/features/pengaturan/loaders'
import { produksiLoader, tangkiLoader } from '@/features/produksi/loaders'
import { neracaLoader, telusurLoader } from '@/features/laporan/loaders'
import { berandaLoader } from '@/features/beranda/loaders'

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
    id: 'root',
    loader: rootLoader,
    hydrateFallbackElement: <Loading />,
    element: <AppShell />,
    errorElement: <RouteError />,
    children: [
      { path: '/', element: <Beranda />, loader: berandaLoader },
      { path: '/rencana', element: <Blok />, loader: jadwalLoader },
      { path: '/rencana/plan', element: <PlanMingguan />, loader: planLoader },
      { path: '/rencana/kecukupan-susu', element: <KecukupanSusu />, loader: kecukupanLoader },
      { path: '/penerimaan', element: <Penerimaan />, loader: penerimaanLoader },
      { path: '/penerimaan/jadwal-truk', element: <JadwalTruk />, loader: jadwalTrukLoader },
      { path: '/produksi', element: <Produksi />, loader: produksiLoader },
      { path: '/produksi/usulan', element: <Navigate to="/produksi" replace /> },
      { path: '/produksi/tangki', element: <Tangki />, loader: tangkiLoader },
      { path: '/laporan', element: <Neraca />, loader: neracaLoader },
      { path: '/laporan/telusur', element: <Telusur />, loader: telusurLoader },
      { path: '/laporan/penarikan', element: <Navigate to="/laporan/telusur" replace /> },
      { path: '/pengaturan', element: <DataPabrik />, loader: mesinPipaLoader },
      { path: '/pengaturan/aturan', element: <Aturan />, loader: aturanLoader },
      { path: '/pengaturan/truk', element: <Truk />, loader: trukLoader },
      { path: '/data-pabrik', element: <Navigate to="/pengaturan" replace /> },
      { path: '*', element: <NotFound /> },
    ],
  },
])
