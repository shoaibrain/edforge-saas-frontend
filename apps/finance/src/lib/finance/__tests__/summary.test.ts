import { describe, it, expect } from 'vitest'
import { bsToGregorian, getBsMonthDays } from '@aibrains/shared-types'
import { monthsPeriod, previousDuesOf, receivedOf } from '../summary'
import { paymentsSummaryOf } from './summary-fixture'

describe('monthsPeriod', () => {
  it('is a BS month as the AD days it covers', () => {
    expect(monthsPeriod([{ year: 2083, month: 8 }], 'bs')).toEqual({ from: bsToGregorian(2083, 8, 1), to: bsToGregorian(2083, 8, getBsMonthDays(2083, 8)) })
  })

  it('runs from the first day of the first month to the last day of the last', () => {
    expect(monthsPeriod([{ year: 2026, month: 12 }, { year: 2027, month: 1 }, { year: 2027, month: 2 }], 'ad')).toEqual({ from: '2026-12-01', to: '2027-02-28' })
  })

  it('is nothing without months', () => {
    expect(monthsPeriod([], 'bs')).toBeUndefined()
  })

  it("ends a year's range on the year's last day, as the server's `to` is inclusive", () => {
    const year = { startDate: '2026-04-14', endDate: '2027-04-13' }
    const months = Array.from({ length: 12 }, (_, i) => ({ year: 2083, month: i + 1 }))
    expect(monthsPeriod(months, 'bs')?.to).toBe('2027-04-13')
    expect(monthsPeriod(months, 'bs', year)).toEqual({ from: '2026-04-14', to: '2027-04-13' })
  })

  it('keeps a month inside the year and leaves a month within it alone', () => {
    const year = { startDate: '2026-04-14', endDate: '2027-04-13' }
    expect(monthsPeriod([{ year: 2083, month: 12 }], 'bs', year)).toEqual({ from: bsToGregorian(2083, 12, 1), to: '2027-04-13' })
    expect(monthsPeriod([{ year: 2083, month: 8 }], 'bs', year)).toEqual(monthsPeriod([{ year: 2083, month: 8 }], 'bs'))
    expect(monthsPeriod([{ year: 2083, month: 12 }], 'bs', { ...year, endDate: '2027-04-10' })?.to).toBe('2027-04-10')
  })
})

describe('receivedOf', () => {
  it('keeps the money after refunds and counts every payment that came in, refunded ones too', () => {
    const s = paymentsSummaryOf({
      completed: { count: 4, amount: 8000 },
      partiallyRefunded: { count: 1, amount: 3000, refundedAmount: 1000, netAmount: 2000 },
      refunded: { count: 1, amount: 500 },
      voided: { count: 2, amount: 700 },
      pending: { count: 1, amount: 100 },
      netCollected: 10000,
    })
    expect(receivedOf(s)).toEqual({ net: 10000, count: 6 })
  })
})

describe('previousDuesOf (FIN-2)', () => {
  it('reads the previous dues and how many students owe them, apart from the invoiced outstanding', () => {
    expect(previousDuesOf({ previousBalanceOutstanding: 12500.004, previousBalanceAccounts: 7 })).toEqual({ amount: 12500, accounts: 7 })
    expect(previousDuesOf({ previousBalanceOutstanding: 800 })).toEqual({ amount: 800 })
  })

  it('is null for an older server, nothing owed, or no summary', () => {
    expect(previousDuesOf({})).toBeNull()
    expect(previousDuesOf({ previousBalanceOutstanding: 0, previousBalanceAccounts: 0 })).toBeNull()
    expect(previousDuesOf(undefined)).toBeNull()
  })
})
