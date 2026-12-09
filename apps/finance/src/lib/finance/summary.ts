/**
 * Reading the server's totals.
 *
 * Dashboard summary (`GET /finance/schools/:s/dashboard/summary`), with
 * `academicYear` the year's name:
 * - `totalInvoiced` / `totalCollected`: the year's invoices issued, partly
 *   paid, paid or overdue, net of credits, and what has been paid on them so
 *   far. Not money received in a period.
 *
 * Payments summary (`GET /finance/schools/:s/payments/summary`): payments by
 * the school-calendar day they came in, net of completed refunds; voided,
 * pending and failed payments hold no money.
 */
import type { DashboardSummary, PaymentsSummary } from '@edforge/types'
import { roundMoney } from '../../utils/amount'
import { monthFirstDay, monthLastDay } from './bill'
import type { CalendarKind, CalendarMonth } from './calendar'

export interface SummaryPeriod {
  from: string
  to: string
}

/**
 * The one rule for a `from`/`to` range: the AD days from the first of the
 * first month to the last of the last month, both ends included as the
 * server reads them, kept inside the academic year when one is given. The
 * year's last month can run past the year's own last day.
 */
export function monthsPeriod(
  months: readonly CalendarMonth[],
  kind: CalendarKind,
  year?: { startDate?: string | null; endDate?: string | null },
): SummaryPeriod | undefined {
  const first = months[0]
  const last = months[months.length - 1]
  if (!first || !last) return undefined
  const start = year?.startDate?.slice(0, 10)
  const end = year?.endDate?.slice(0, 10)
  const from = monthFirstDay(first, kind)
  const to = monthLastDay(last, kind)
  return { from: start && start > from ? start : from, to: end && end < to ? end : to }
}

/** Money kept and the payments that brought it, refunded ones included, as Payments counts them. */
export function receivedOf(s: Pick<PaymentsSummary, 'netCollected' | 'completed' | 'partiallyRefunded' | 'refunded'>): { net: number; count: number } {
  return { net: roundMoney(s.netCollected), count: s.completed.count + s.partiallyRefunded.count + s.refunded.count }
}

export interface PreviousDues {
  amount: number
  /** Students who still owe a previous balance; undefined when the server does not say. */
  accounts?: number
}

/**
 * FIN-2 (#752): previous dues (opening balances) still owed, from the
 * dashboard summary. They are shown next to the invoiced outstanding figure,
 * never added into it. Null when the server sends none (an older server) or
 * nothing is owed.
 */
export function previousDuesOf(s: Pick<DashboardSummary, 'previousBalanceOutstanding' | 'previousBalanceAccounts'> | null | undefined): PreviousDues | null {
  const amount = s?.previousBalanceOutstanding
  if (typeof amount !== 'number' || roundMoney(amount) <= 0) return null
  return { amount: roundMoney(amount), ...(typeof s?.previousBalanceAccounts === 'number' ? { accounts: s.previousBalanceAccounts } : {}) }
}
