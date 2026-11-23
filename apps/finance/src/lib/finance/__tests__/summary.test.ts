import { describe, it, expect } from 'vitest'
import { bsToGregorian, getBsMonthDays } from '@aibrains/shared-types'
import { agingOf, billedInvoiceCount, feeGroupsOf, lateInvoicesOf, monthPeriod, owedByGrade, paymentCountByMethod, percentPaid, receivedIn } from '../summary'
import { summaryOf } from './summary-fixture'

describe('monthPeriod', () => {
  it('is a BS month as the AD days it covers', () => {
    expect(monthPeriod({ year: 2083, month: 8 }, 'bs')).toEqual({ from: bsToGregorian(2083, 8, 1), to: bsToGregorian(2083, 8, getBsMonthDays(2083, 8)) })
  })

  it('is a Gregorian month from its first to its last day', () => {
    expect(monthPeriod({ year: 2027, month: 2 }, 'ad')).toEqual({ from: '2027-02-01', to: '2027-02-28' })
  })
})

describe('reading a dashboard summary', () => {
  it('counts each billed invoice once, taking the past-due partial overlap out', () => {
    const s = summaryOf({ invoicesByStatus: { draft: 4, issued: 5, partially_paid: 3, paid: 7, overdue: 2, cancelled: 1 }, pastDuePartiallyPaid: { count: 1, amount: 500 } })
    expect(billedInvoiceCount(s)).toBe(16)
  })

  it('reads money received as the completed payments of the period, not what was paid on its invoices', () => {
    const s = summaryOf({
      totalCollected: 1000,
      monthlyCollections: [
        { month: '2026-11', collected: 2500.5, invoiced: 6000, paymentCount: 3 },
        { month: '2026-12', collected: 1000, invoiced: 0, paymentCount: 1 },
      ],
    })
    expect(receivedIn(s)).toEqual({ amount: 3500.5, payments: 4 })
  })

  it('reads payments by gateway as a number of payments per method', () => {
    expect(paymentCountByMethod(summaryOf({ paymentsByGateway: { cash: 4, cheque: 1, esewa: 2, khalti: 1 } }))).toEqual({ cash: 4, bank_transfer: 0, cheque: 1, online: 3 })
  })

  it('ages open invoices into not due, 1–30, 31–60 and over 60', () => {
    const s = summaryOf({
      agingReport: [
        { label: 'Current', minDays: 0, maxDays: 0, count: 2, amount: 4000 },
        { label: '1-30 days', minDays: 1, maxDays: 30, count: 1, amount: 1000 },
        { label: '31-60 days', minDays: 31, maxDays: 60, count: 1, amount: 700 },
        { label: '61-90 days', minDays: 61, maxDays: 90, count: 1, amount: 300 },
        { label: '90+ days', minDays: 91, maxDays: null, count: 2, amount: 2000 },
      ],
      pastDuePartiallyPaid: { count: 2, amount: 900 },
    })
    expect(agingOf(s)).toEqual({ notDue: 4000, d1_30: 1000, d31_60: 700, d60plus: 2300, total: 8000 })
    expect(lateInvoicesOf(s)).toEqual({ count: 5, amount: 4000, over60: 3, partPaid: 2 })
  })

  it('groups fees the way the fee catalog does', () => {
    const s = summaryOf({
      byFeeType: [
        { feeType: 'tuition', invoiceCount: 3, totalAmount: 8400, collectedAmount: 4200 },
        { feeType: 'transport', invoiceCount: 1, totalAmount: 1500, collectedAmount: 0 },
        { feeType: 'hostel', invoiceCount: 1, totalAmount: 900, collectedAmount: 900 },
        { feeType: 'uniform', invoiceCount: 1, totalAmount: 700, collectedAmount: 300 },
      ],
    })
    expect(feeGroupsOf(s)).toEqual([
      { group: 'tuition', billed: 8400, paid: 4200 },
      { group: 'other', billed: 1600, paid: 1200 },
      { group: 'transport', billed: 1500, paid: 0 },
    ])
  })

  it('keeps the grades still owing, most first', () => {
    const s = summaryOf({
      byGradeLevel: [
        { gradeLevel: '1', invoiceCount: 2, totalInvoiced: 5000, totalCollected: 5000, outstanding: 0 },
        { gradeLevel: '2', invoiceCount: 2, totalInvoiced: 5000, totalCollected: 1000, outstanding: 4000 },
        { gradeLevel: 'NUR', invoiceCount: 1, totalInvoiced: 9000, totalCollected: 0, outstanding: 9000 },
        { gradeLevel: '3', invoiceCount: 1, totalInvoiced: 2000, totalCollected: 1000, outstanding: 1000 },
      ],
    })
    expect(owedByGrade(s, 2)).toEqual({ rows: [{ grade: 'NUR', owed: 9000 }, { grade: '2', owed: 4000 }], more: 1 })
  })

  it('reads 0% when nothing was billed', () => {
    expect(percentPaid(0, 0)).toBe(0)
    expect(percentPaid(1000, 6000)).toBe(17)
  })
})
