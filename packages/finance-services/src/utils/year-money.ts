import type { DashboardSummary } from '@edforge/types'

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
 * them by age. Finance and Today both show these, so they agree. Collected
 * is never divided by billed (D1).
 */
export function yearMoneyOf(s: Pick<DashboardSummary, 'totalInvoiced' | 'totalCollected' | 'agingReport'>): YearMoney {
  const aging = s.agingReport ?? []
  const sum = (rows: typeof aging) => round(rows.reduce((n, b) => n + b.amount, 0))
  const over60 = aging.filter((b) => b.minDays > 60)
  return {
    billed: round(s.totalInvoiced ?? 0),
    collected: round(s.totalCollected ?? 0),
    notDue: sum(aging.filter((b) => b.maxDays === 0)),
    overdue: sum(aging.filter((b) => b.minDays >= 1)),
    over60: { count: over60.reduce((n, b) => n + b.count, 0), amount: sum(over60) },
  }
}
