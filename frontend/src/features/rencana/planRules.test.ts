import { describe, expect, it } from 'vitest'
import { PLAN_ERR, PLAN_OK } from '@/mocks/plan'
import { fillersFor, problemOf, suggestSku } from './planRules'

describe('aturan plan mingguan', () => {
  it('file sesuai template: semua baris benar', () => {
    expect(PLAN_OK.map(problemOf).filter(Boolean)).toEqual([])
  })

  it('file bermasalah: tiga baris ditandai', () => {
    expect(PLAN_ERR.map(problemOf).filter(Boolean)).toHaveLength(3)
  })

  it('filler diturunkan dari dedikasi lini', () => {
    expect(fillersFor('UHT Cokelat', '200 ml')).toEqual(['FL-08', 'FL-09', 'FL-10'])
    expect(fillersFor('UHT Skim', '200 ml')).toEqual([])
  })

  it('menebak SKU yang salah ketik', () => {
    expect(suggestSku('UHT Coklat Kurma')).toBe('UHT Cokelat')
  })
})
