import { render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { truckSteps } from '@/features/penerimaan/truckSteps'
import { TRUCKS_TODAY } from '@/mocks/trucks'
import { Stepper } from './Stepper'

describe('Stepper truk', () => {
  it('menampilkan langkah Datang → Masuk lab → Hasil lab → Bongkar', () => {
    const t2 = TRUCKS_TODAY.find((t) => t.id === 'T-02')!
    render(<Stepper steps={truckSteps(t2)} />)
    for (const label of ['Datang', 'Masuk lab', 'Hasil lab', 'Bongkar']) {
      expect(screen.getByText(label)).toBeInTheDocument()
    }
    expect(screen.getByText('08.52')).toBeInTheDocument()
  })

  it('menandai hasil lab gagal untuk truk yang ditolak', () => {
    const t = { ...TRUCKS_TODAY[0], status: 'ditolak' as const }
    render(<Stepper steps={truckSteps(t)} />)
    expect(screen.getByText('Tidak lolos')).toBeInTheDocument()
  })
})
