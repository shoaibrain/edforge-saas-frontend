/**
 * The Invoices band's months and the month filter's days, from the server's
 * invoice totals (S4-08 #872, S8-04 #909).
 */
import { describe, it, expect } from 'vitest'
import { bsRange } from '@edforge/date-utils'
import type { InvoiceTotals } from '@edforge/finance-services'
import { monthRange, wholeTotals } from '../invoice-view'

const fig = (count: number, billed: number, collected: number, owed: number) => ({ count, billed, collected, owed })
const totals = (o: Partial<InvoiceTotals> = {}): InvoiceTotals => ({
  schoolId: 's',
  asOf: '2026-11-20',
  calendarSystem: 'gregorian',
  monthBy: 'due',
  ...fig(3, 3000, 1000, 2000),
  byStatus: [],
  open: fig(2, 2000, 0, 2000),
  late: fig(1, 1000, 0, 1000),
  byMonth: [{ month: '2026-11', startDate: '2026-11-01', endDate: '2026-11-30', ...fig(3, 3000, 1000, 2000) }],
  byPeriod: [],
  truncated: false,
  ...o,
})

describe('wholeTotals', () => {
  it('passes whole totals and refuses partial or shapeless ones', () => {
    expect(wholeTotals(totals())).not.toBeNull()
    expect(wholeTotals(totals({ truncated: true }))).toBeNull()
    expect(wholeTotals({ items: [] } as unknown as InvoiceTotals)).toBeNull()
    expect(wholeTotals(undefined)).toBeNull()
  })
})

describe('monthRange', () => {
  it("takes the totals' own days for a month they list", () => {
    expect(monthRange('2026-11', 'ad', totals().byMonth)).toEqual({ from: '2026-11-01', to: '2026-11-30' })
  })

  it("works out a month's days in the school's calendar when the totals do not list it", () => {
    expect(monthRange('2027-02', 'ad')).toEqual({ from: '2027-02-01', to: '2027-02-28' })
    const bs = bsRange(2083, 8)!
    expect(monthRange('2083-08', 'bs')).toEqual({ from: bs.start, to: bs.end })
  })

  it('gives no days for the whole year or a bad key', () => {
    expect(monthRange(undefined, 'ad')).toBeNull()
    expect(monthRange('all', 'ad')).toBeNull()
    expect(monthRange('2083-13', 'bs')).toBeNull()
  })
})

