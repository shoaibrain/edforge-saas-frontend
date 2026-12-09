/**
 * Collections by school month (R4B-5, Finance chart 3). A server that counts
 * by school month sends each month's first and last AD day with it; an older
 * one sends the UTC Gregorian month alone, which is not re-bucketed here: with
 * no school-month entry there is no chart, never a guessed one.
 */
import type { DashboardSummary } from '@edforge/types'
import { monthOf, type CalendarKind, type CalendarMonth } from './calendar'

export interface SchoolMonthCollection {
  /** The month in the school's calendar, from its first AD day. */
  month: CalendarMonth
  collected: number
  invoiced: number
  payments: number
}

const ISO_DAY = /^\d{4}-\d{2}-\d{2}/
const isNum = (n: unknown): n is number => typeof n === 'number' && Number.isFinite(n)

/** The summary's school-month entries, in order; an entry without its dates or figures is left out. */
export function schoolMonthCollections(rows: DashboardSummary['monthlyCollections'] | null | undefined, kind: CalendarKind): SchoolMonthCollection[] {
  if (!Array.isArray(rows)) return []
  return rows
    .filter((r) => !!r && typeof r.startDate === 'string' && ISO_DAY.test(r.startDate) && typeof r.endDate === 'string' && ISO_DAY.test(r.endDate) && isNum(r.collected) && isNum(r.invoiced))
    .sort((a, b) => (a.startDate as string).localeCompare(b.startDate as string))
    .map((r) => ({ month: monthOf(r.startDate as string, kind), collected: r.collected, invoiced: r.invoiced, payments: isNum(r.paymentCount) ? r.paymentCount : 0 }))
}
