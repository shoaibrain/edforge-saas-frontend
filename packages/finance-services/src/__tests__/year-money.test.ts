import { describe, expect, it } from 'vitest'
import { yearMoneyOf } from '../utils/year-money'

describe('yearMoneyOf (L-01: the one selector Finance and Today share)', () => {
  it('reads billed and collected, and what is owed by age, never a percentage', () => {
    const money = yearMoneyOf({
      totalInvoiced: 2150000.004,
      totalCollected: 570000,
      agingReport: [
        { label: 'Current', minDays: 0, maxDays: 0, count: 120, amount: 480000 },
        { label: '1-30 days', minDays: 1, maxDays: 30, count: 30, amount: 90000 },
        { label: '61-90 days', minDays: 61, maxDays: 90, count: 25, amount: 50000 },
        { label: '90+ days', minDays: 91, maxDays: null, count: 16, amount: 30000 },
      ],
    })
    expect(money).toEqual({ billed: 2150000, collected: 570000, notDue: 480000, overdue: 170000 })
    expect(Object.keys(money)).not.toContain('collectionRate')
  })

  it('says collected is by payment date when the server counts its payments (edforge#1766)', () => {
    const base = { totalInvoiced: 100, totalCollected: 40, agingReport: [] }
    expect(yearMoneyOf({ ...base, collectedPaymentCount: 3 }).byPayment).toBe(true)
    expect(yearMoneyOf(base)).not.toHaveProperty('byPayment')
  })

  it('has nothing owed when the server sent no ageing', () => {
    expect(yearMoneyOf({ totalInvoiced: 0, totalCollected: 0, agingReport: undefined as never })).toEqual({ billed: 0, collected: 0, notDue: 0, overdue: 0 })
  })
})
