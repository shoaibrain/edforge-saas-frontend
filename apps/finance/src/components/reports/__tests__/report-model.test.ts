import { describe, expect, it } from 'vitest'
import { bsToGregorian } from '@aibrains/shared-types'
import type { SchoolHoliday } from '@edforge/finance-services'
import { lowestMonth, monthEvent, reportGrades, reportMethods, reportMonths, reportTotals, withoutCashInTen } from '../report-model'

const hol = (name: string, date: string, endDate?: string, affectsStudents = true): SchoolHoliday => ({ holidayId: name, name, date, endDate, holidayType: 'school', affectsStudents })

describe('monthEvent', () => {
  it('names the longest break students have off in the month', () => {
    const list = [hol('Dashain', '2026-10-10', '2026-10-20'), hol('Tihar', '2026-10-28', '2026-11-02')]
    expect(monthEvent(list, '2026-10-01', '2026-10-31')).toBe('Dashain')
    expect(monthEvent(list, '2026-11-01', '2026-11-30')).toBe('Tihar')
  })

  it('leaves out single days, staff-only days and months without a break', () => {
    expect(monthEvent([hol('Chhath', '2026-11-07')], '2026-11-01', '2026-11-30')).toBeNull()
    expect(monthEvent([hol('Staff training', '2026-11-03', '2026-11-05', false)], '2026-11-01', '2026-11-30')).toBeNull()
    expect(monthEvent(undefined, '2026-11-01', '2026-11-30')).toBeNull()
  })
})

describe('reportMonths', () => {
  it('keeps school months with their days, in order, and drops a month without them', () => {
    const bs = (m: number, d: number) => bsToGregorian(2083, m, d)
    const rows = [
      { month: '2083-08', startDate: bs(8, 1), endDate: bs(8, 29), collected: 400, invoiced: 600, paymentCount: 3 },
      { month: '2083-07', startDate: bs(7, 1), endDate: bs(7, 29), collected: 200, invoiced: 500, paymentCount: 2 },
      { month: '2026-12', collected: 9, invoiced: 9, paymentCount: 1 },
    ]
    const months = reportMonths({ monthlyCollections: rows }, 'bs', [hol('Tihar', bs(7, 15), bs(7, 20))])
    expect(months.map((m) => [m.month.month, m.billed, m.cameIn, m.event])).toEqual([
      [7, 500, 200, 'Tihar'],
      [8, 600, 400, null],
    ])
  })
})

describe('reportTotals', () => {
  it('reads what came in on the bills over what was billed', () => {
    expect(reportTotals({ totalInvoiced: 1000, totalCollected: 900, collectedOnBills: 680 })).toEqual({ billed: 1000, cameIn: 680, pct: 68 })
    expect(reportTotals({ totalInvoiced: 1000, totalCollected: 500 })).toEqual({ billed: 1000, cameIn: 500, pct: 50 })
  })
  it('is null when nothing was billed', () => {
    expect(reportTotals({ totalInvoiced: 0, totalCollected: 0 })).toBeNull()
    expect(reportTotals(undefined)).toBeNull()
  })
})

describe('lowestMonth', () => {
  const m = (month: number, billed: number, cameIn: number) => ({ month: { year: 2083, month }, startDate: '', endDate: '', billed, cameIn, event: null })
  it('picks the month that came in lowest once three months are billed', () => {
    expect(lowestMonth([m(5, 100, 90), m(6, 100, 50), m(7, 100, 80)])?.month.month).toBe(6)
    expect(lowestMonth([m(5, 100, 90), m(6, 100, 50)])).toBeNull()
  })
})

describe('methods', () => {
  it('lists methods by amount with their share, and counts what came in without cash', () => {
    const methods = reportMethods({ cash: 380, esewa: 240, fonepay: 170, khalti: 90, bank_transfer: 120, cheque: 0 })
    expect(methods.map((x) => [x.gateway, x.pct])).toEqual([['cash', 38], ['esewa', 24], ['fonepay', 17], ['bank_transfer', 12], ['khalti', 9]])
    expect(withoutCashInTen(methods)).toBe(6)
    expect(reportMethods({})).toEqual([])
    expect(withoutCashInTen([])).toBeNull()
  })
})

describe('reportGrades', () => {
  it('lists billed grades least paid first, from the server rows', () => {
    const grades = reportGrades([
      { gradeLevel: '9', invoiceCount: 3, totalInvoiced: 1000, totalCollected: 640, outstanding: 360 },
      { gradeLevel: '10', invoiceCount: 3, totalInvoiced: 1000, totalCollected: 610, outstanding: 390 },
      { gradeLevel: '3', invoiceCount: 0, totalInvoiced: 0, totalCollected: 0, outstanding: 0 },
    ])
    expect(grades.map((g) => [g.gradeLevel, g.pct, g.owed])).toEqual([['10', 61, 390], ['9', 64, 360]])
  })
})
