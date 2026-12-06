import type { DashboardSummary } from '@edforge/types'
import { isLate, isNotDue, lateAgeOf } from './owed'

export interface YearMoney {
  billed: number
  collected: number
  notDue: number
  overdue: number
  over60: { count: number; amount: number }
}

const round = (n: number) => Math.round(n * 100) / 100

/**
 * One school's year from its dashboard summary read with `academicYear`:
 * billed and collected on the year's invoices, and what is still owed on
 * them by age, with the buckets `owedSummary` reads. Finance and Today both
 * show these, so they agree. Paid so far as a share lives in `owedSummary`.
 */
export function yearMoneyOf(s: Pick<DashboardSummary, 'totalInvoiced' | 'totalCollected' | 'agingReport'>): YearMoney {
  const aging = s.agingReport ?? []
  const sum = (rows: typeof aging) => round(rows.reduce((n, b) => n + b.amount, 0))
  const over60 = aging.filter((b) => isLate(b) && lateAgeOf(b) === '60+')
  return {
    billed: round(s.totalInvoiced ?? 0),
    collected: round(s.totalCollected ?? 0),
    notDue: sum(aging.filter(isNotDue)),
    overdue: sum(aging.filter(isLate)),
    over60: { count: over60.reduce((n, b) => n + b.count, 0), amount: sum(over60) },
  }
}
