import { describe, it, expect } from 'vitest'
import { bsToGregorian, getBsMonthDays } from '@aibrains/shared-types'
import { feeGroupsOf, monthsPeriod, owedByAge, previousDuesOf, receivedOf, yearBilledOf } from '../summary'
import { paymentsSummaryOf, summaryOf } from './summary-fixture'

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

describe('yearBilledOf', () => {
  it('counts each billed invoice once, taking the past-due partly paid overlap out', () => {
    const s = summaryOf({
      totalInvoiced: 19000.004,
      totalCollected: 11000,
      invoicesByStatus: { draft: 4, issued: 5, partially_paid: 3, paid: 7, overdue: 2, cancelled: 1 },
      pastDuePartiallyPaid: { count: 1, amount: 500 },
    })
    expect(yearBilledOf(s)).toEqual({ billed: 19000, paid: 11000, invoices: 16 })
  })

  it('leaves the count out, instead of throwing or overcounting, when the summary has no past-due partly paid overlap', () => {
    const { pastDuePartiallyPaid: _omit, ...rest } = summaryOf({
      totalInvoiced: 19000,
      totalCollected: 11000,
      invoicesByStatus: { draft: 4, issued: 5, partially_paid: 3, paid: 7, overdue: 2, cancelled: 1 },
    })
    expect(() => yearBilledOf(rest)).not.toThrow()
    expect(yearBilledOf(rest)).toEqual({ billed: 19000, paid: 11000, invoices: null })
  })

  it('leaves the count out when the summary has no status counts', () => {
    const { invoicesByStatus: _omit, ...rest } = summaryOf({ totalInvoiced: 500, totalCollected: 0 })
    expect(yearBilledOf(rest)).toEqual({ billed: 500, paid: 0, invoices: null })
  })
})

describe('feeGroupsOf', () => {
  it('groups fee types the way the fee catalog does, most billed first', () => {
    const s = summaryOf({
      byFeeType: [
        { feeType: 'tuition', invoiceCount: 3, totalAmount: 8400, collectedAmount: 4200 },
        { feeType: 'transport', invoiceCount: 1, totalAmount: 1500, collectedAmount: 0 },
        { feeType: 'hostel', invoiceCount: 1, totalAmount: 900, collectedAmount: 900 },
        { feeType: 'uniform', invoiceCount: 1, totalAmount: 700, collectedAmount: 300 },
        { feeType: 'exam', invoiceCount: 1, totalAmount: 0, collectedAmount: 0 },
      ],
    })
    expect(feeGroupsOf(s)).toEqual([
      { group: 'tuition', billed: 8400, paid: 4200 },
      { group: 'other', billed: 1600, paid: 1200 },
      { group: 'transport', billed: 1500, paid: 0 },
    ])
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

describe('owedByAge', () => {
  const aging = [
    { label: 'Current', minDays: 0, maxDays: 0, count: 412, amount: 2240000 },
    { label: '1-30 days', minDays: 1, maxDays: 30, count: 30, amount: 90000.5 },
    { label: '31-60 days', minDays: 31, maxDays: 60, count: 10, amount: 40000 },
    { label: '90+ days', minDays: 91, maxDays: null, count: 6, amount: 30000 },
  ]

  it('splits not due, overdue and more than 30 days late, counting invoices as the server does', () => {
    expect(owedByAge({ agingReport: aging })).toEqual({
      notDue: { amount: 2240000, invoices: 412 },
      overdue: { amount: 160000.5, invoices: 46 },
      over30: { amount: 70000, invoices: 16 },
    })
  })

  it('counts accounts only where one bucket holds the invoices, since an account can sit in several buckets (edforge#1611)', () => {
    const withAccounts = aging.map((b, n) => ({ ...b, accountCount: [335, 25, 9, 5][n] }))
    const owed = owedByAge({ agingReport: withAccounts })
    expect(owed.notDue).toEqual({ amount: 2240000, invoices: 412, accounts: 335 })
    // Three overdue buckets hold invoices: 25 + 9 + 5 could count one account twice, so no account figure.
    expect(owed.overdue.accounts).toBeUndefined()
    expect(owed.over30.accounts).toBeUndefined()
    // One overdue bucket holding everything is exact; empty buckets beside it add nothing.
    const one = withAccounts.map((b) => (b.minDays > 1 ? { ...b, count: 0, amount: 0, accountCount: 0 } : b))
    expect(owedByAge({ agingReport: one }).overdue).toEqual({ amount: 90000.5, invoices: 30, accounts: 25 })
    expect(owedByAge({ agingReport: one }).over30).toEqual({ amount: 0, invoices: 0, accounts: 0 })
  })

  it('gives no account figure when the server sends none (an older server)', () => {
    const owed = owedByAge({ agingReport: aging })
    expect('accounts' in owed.notDue || 'accounts' in owed.overdue || 'accounts' in owed.over30).toBe(false)
  })

  it('reads an empty year as nothing owed, not as missing', () => {
    const none = { amount: 0, invoices: 0 }
    expect(owedByAge({ agingReport: [] })).toEqual({ notDue: none, overdue: none, over30: none })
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
