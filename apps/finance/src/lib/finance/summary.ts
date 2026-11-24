/**
 * Reading the server's totals.
 *
 * Dashboard summary (`GET /finance/schools/:s/dashboard/summary`), with
 * `academicYear` the year's name:
 * - `totalInvoiced` / `totalCollected`: the year's invoices issued, partly
 *   paid, paid or overdue, net of credits, and what has been paid on them so
 *   far. Not money received in a period.
 * - `invoicesByStatus` counts a past-due partly paid invoice under both
 *   `overdue` and `partially_paid`; `pastDuePartiallyPaid` is that overlap.
 * - `byFeeType`: billed per line item's fee type; paid is each invoice's
 *   payments split across its fees in proportion.
 *
 * Payments summary (`GET /finance/schools/:s/payments/summary`): payments by
 * the school-calendar day they came in, net of completed refunds; voided,
 * pending and failed payments hold no money.
 */
import type { DashboardSummary, FeeType, PaymentsSummary } from '@edforge/types'
import { roundMoney } from '../../utils/amount'
import { monthFirstDay, monthLastDay } from './bill'
import type { CalendarKind, CalendarMonth } from './calendar'
import { feeGroupOf, type CatalogGroup } from './fee-catalog'

export interface SummaryPeriod {
  from: string
  to: string
}

/** The AD days from the first of the first month to the last of the last month. */
export function monthsPeriod(months: readonly CalendarMonth[], kind: CalendarKind): SummaryPeriod | undefined {
  const first = months[0]
  const last = months[months.length - 1]
  return first && last ? { from: monthFirstDay(first, kind), to: monthLastDay(last, kind) } : undefined
}

export interface YearBilled {
  billed: number
  paid: number
  invoices: number
}

/** Invoices issued and not cancelled, each counted once, with what they bill and what has been paid on them. */
export function yearBilledOf(s: Pick<DashboardSummary, 'totalInvoiced' | 'totalCollected' | 'invoicesByStatus' | 'pastDuePartiallyPaid'>): YearBilled {
  const n = s.invoicesByStatus
  const counted = (n.issued ?? 0) + (n.partially_paid ?? 0) + (n.paid ?? 0) + (n.overdue ?? 0)
  return { billed: roundMoney(s.totalInvoiced), paid: roundMoney(s.totalCollected), invoices: Math.max(0, counted - s.pastDuePartiallyPaid.count) }
}

export interface FeeGroupFigures {
  group: CatalogGroup
  billed: number
  paid: number
}

/** Billed and paid by the fee catalog's groups, most billed first. */
export function feeGroupsOf(s: Pick<DashboardSummary, 'byFeeType'>): FeeGroupFigures[] {
  const acc = new Map<CatalogGroup, { billed: number; paid: number }>()
  for (const f of s.byFeeType) {
    const group = feeGroupOf({ feeType: f.feeType as FeeType })
    const hit = acc.get(group) ?? { billed: 0, paid: 0 }
    hit.billed += f.totalAmount
    hit.paid += f.collectedAmount
    acc.set(group, hit)
  }
  return [...acc]
    .map(([group, v]) => ({ group, billed: roundMoney(v.billed), paid: roundMoney(v.paid) }))
    .filter((g) => g.billed > 0)
    .sort((a, b) => b.billed - a.billed)
}

/** Money kept and the payments that brought it, refunded ones included, as Payments counts them. */
export function receivedOf(s: Pick<PaymentsSummary, 'netCollected' | 'completed' | 'partiallyRefunded' | 'refunded'>): { net: number; count: number } {
  return { net: roundMoney(s.netCollected), count: s.completed.count + s.partiallyRefunded.count + s.refunded.count }
}
