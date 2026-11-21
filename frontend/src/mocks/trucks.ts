import type { Truck } from '@/types/domain'

export const TRUCKS_TODAY: Truck[] = [
  {
    id: 'T-01',
    farm: 'Farm 1',
    volumeL: 30000,
    scheduledAt: '06.00',
    eta: '06.02',
    etaSpreadMin: 8,
    status: 'selesai',
    bay: 'UB-01',
    targetTank: 'RMT-01',
    arrivedAt: '06.02',
    labInAt: '06.10',
    labResult: 'lolos',
    doneAt: '07.25',
  },
  {
    id: 'T-02',
    farm: 'Farm 2',
    volumeL: 25000,
    scheduledAt: '08.30',
    eta: '08.35',
    etaSpreadMin: 10,
    status: 'lab',
    bay: 'UB-02',
    targetTank: 'SFP-08',
    arrivedAt: '08.41',
    labInAt: '08.52',
  },
  {
    id: 'T-04',
    farm: 'Farm 1',
    volumeL: 25000,
    scheduledAt: '09.30',
    eta: '09.33',
    etaSpreadMin: 8,
    status: 'perjalanan',
    targetTank: 'SFP-12',
    roadProgress: 0.85,
  },
  {
    id: 'T-03',
    farm: 'Farm 3',
    volumeL: 10000,
    scheduledAt: '14.30',
    eta: '14.42',
    etaSpreadMin: 15,
    status: 'terjadwal',
    targetTank: 'SFP-03',
  },
]

/** Riwayat telat per farm (median menit, rentang menit) untuk ETA. */
export const FARM_HISTORY: Record<string, { lateMin: number; spreadMin: number; trips: number }> = {
  'Farm 1': { lateMin: 3, spreadMin: 8, trips: 18 },
  'Farm 2': { lateMin: 5, spreadMin: 10, trips: 14 },
  'Farm 3': { lateMin: 12, spreadMin: 15, trips: 11 },
  'Farm 4': { lateMin: 0, spreadMin: 6, trips: 9 },
  'Farm 5': { lateMin: 8, spreadMin: 12, trips: 7 },
}

export interface CalendarTrip {
  id: string
  day: string
  time: string
  truck: string
  farm: string
  volumeL: number
  edited?: string
}

const DAYS = ['Sen 9', 'Sel 10', 'Rab 11', 'Kam 12', 'Jum 13', 'Sab 14', 'Min 15']
const plan: Record<string, [string, string, string, number][]> = {
  'Sen 9': [
    ['06.00', 'T-01', 'Farm 1', 30000],
    ['08.30', 'T-02', 'Farm 2', 25000],
    ['12.00', 'T-04', 'Farm 1', 25000],
    ['14.30', 'T-03', 'Farm 3', 10000],
  ],
  'Sel 10': [
    ['06.00', 'T-01', 'Farm 1', 30000],
    ['09.00', 'T-05', 'Farm 4', 20000],
    ['14.30', 'T-03', 'Farm 3', 10000],
  ],
  'Rab 11': [
    ['06.00', 'T-01', 'Farm 1', 30000],
    ['08.30', 'T-02', 'Farm 2', 25000],
    ['12.00', 'T-04', 'Farm 1', 25000],
    ['14.30', 'T-03', 'Farm 3', 10000],
  ],
  'Kam 12': [
    ['06.00', 'T-01', 'Farm 1', 30000],
    ['09.00', 'T-05', 'Farm 4', 20000],
    ['14.30', 'T-03', 'Farm 3', 10000],
  ],
  'Jum 13': [
    ['06.00', 'T-01', 'Farm 1', 30000],
    ['08.30', 'T-02', 'Farm 2', 25000],
    ['12.00', 'T-04', 'Farm 1', 25000],
    ['15.00', 'T-06', 'Farm 5', 18000],
  ],
  'Sab 14': [
    ['06.00', 'T-01', 'Farm 1', 30000],
    ['08.30', 'T-02', 'Farm 2', 25000],
  ],
  'Min 15': [['07.00', 'T-06', 'Farm 5', 18000]],
}

export const WEEK_DAYS = DAYS
export const CALENDAR: CalendarTrip[] = DAYS.flatMap((day) =>
  plan[day].map(([time, truck, farm, volumeL]) => ({ id: `${day}-${truck}`, day, time, truck, farm, volumeL })),
)
