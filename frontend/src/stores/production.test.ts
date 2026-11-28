import { beforeEach, describe, expect, it } from 'vitest'
import { pipeState, useProduction } from './production'

const initial = useProduction.getState()

describe('store produksi', () => {
  beforeEach(() => useProduction.setState(initial, true))

  it('menandai mesin berhenti mengubah status; usulan dari engine dibuka lewat propose', () => {
    useProduction.getState().markDown('FL-05', { start: '10.30', estimate: '12.20', reason: 'Lem drop', apiId: 7 })
    let s = useProduction.getState()
    expect(s.machines['FL-05'].status).toBe('berhenti')
    expect(s.downtimes['FL-05'].apiId).toBe(7)
    expect(s.proposalOpen).toBe(false)
    const data = { run_id: 3, minggu: 1, status: 'usulan', alasan: 'mesin_berhenti', dibuat: '', ringkasan: 'x', perubahan: [], kpi_lama: {}, kpi_baru: {} }
    useProduction.getState().propose({ kind: 'jadwal', title: 'FL-05 berhenti', reason: 'Lem drop', data })
    s = useProduction.getState()
    expect(s.proposal).toMatchObject({ kind: 'jadwal', data: { run_id: 3 } })
    expect(s.proposalOpen).toBe(true)
    // pipa yang menuju mesin berhenti ikut diam
    expect(pipeState(s, 'AT-03>FL-05')).toBe('diam')
  })

  it('menandai jalan lagi mengembalikan status dan menghapus catatan berhenti', () => {
    const { markDown, markUp } = useProduction.getState()
    markDown('FL-05', { start: '10.30', estimate: '12.20', reason: 'Macet' })
    markUp('FL-05')
    const s = useProduction.getState()
    expect(s.machines['FL-05'].status).toBe('jalan')
    expect(s.downtimes['FL-05']).toBeUndefined()
  })

  it('pipa bisa ditandai berhenti sendiri', () => {
    useProduction.getState().markDown('SFP>ST-03', { start: '14.10', estimate: '15.10', reason: 'Bocor' })
    expect(pipeState(useProduction.getState(), 'SFP>ST-03')).toBe('berhenti')
  })
})
