import { describe, expect, it } from 'vitest'
import { schoolMonthCollections } from '../monthly-collections'

describe('schoolMonthCollections', () => {
  it('keeps school-month entries, in order, labelled by their first day', () => {
    const rows = [
      { month: '2083-02', collected: 200, invoiced: 400, paymentCount: 3, startDate: '2026-05-15', endDate: '2026-06-14' },
      { month: '2083-01', collected: 100, invoiced: 300, paymentCount: 2, startDate: '2026-04-14', endDate: '2026-05-14' },
    ]
    const ad = schoolMonthCollections(rows, 'ad')
    expect(ad.map((m) => m.month)).toEqual([{ year: 2026, month: 4 }, { year: 2026, month: 5 }])
    expect(ad[0]).toMatchObject({ collected: 100, invoiced: 300, payments: 2 })
    const bs = schoolMonthCollections(rows, 'bs')
    expect(bs.map((m) => m.month.month)).toEqual([1, 2])
  })

  it('gives nothing for an older server counting by UTC month, never a re-bucketed guess', () => {
    expect(schoolMonthCollections([{ month: '2026-04', collected: 1, invoiced: 2, paymentCount: 1 }], 'ad')).toEqual([])
    expect(schoolMonthCollections(undefined, 'ad')).toEqual([])
  })

  it('leaves out an entry without its figures', () => {
    const bad = [{ month: '2083-01', collected: Number.NaN, invoiced: 2, paymentCount: 1, startDate: '2026-04-14', endDate: '2026-05-14' }]
    expect(schoolMonthCollections(bad, 'ad')).toEqual([])
  })
})
