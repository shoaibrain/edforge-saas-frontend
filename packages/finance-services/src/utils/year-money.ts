import type { DashboardSummary } from '@edforge/types'
import { agingItems, lateOf, owedAges } from './owed'

export interface YearMoney {
  billed: number
  collected: number
  notDue: number
  overdue: number
}

const round = (n: number) => Math.round(n * 100) / 100

/**
 * One school's year from its dashboard summary read with `academicYear`:
 * billed and collected on the year's invoices, and what is still owed on
 * them, not due and late, by the one age rule (`owedAges`, S3-09). Finance
 * and Today both show these, so they agree. Paid so far as a share, and late
 * by age, live in `owedSummary`.
 */
export function yearMoneyOf(s: Pick<DashboardSummary, 'totalInvoiced' | 'totalCollected' | 'agingReport'>): YearMoney {
  const ages = owedAges(agingItems(s.agingReport))
  return {
    billed: round(s.totalInvoiced ?? 0),
    collected: round(s.totalCollected ?? 0),
    notDue: ages.notDue.amount,
    overdue: lateOf(ages).amount,
  }
}
