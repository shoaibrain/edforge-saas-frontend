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
import { isLate, isNotDue } from '@edforge/finance-services'
import { roundMoney } from '../../utils/amount'
import { monthFirstDay, monthLastDay } from './bill'
import type { CalendarKind, CalendarMonth } from './calendar'
import { feeGroupOf, type CatalogGroup } from './fee-catalog'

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

export interface OwedBucket {
  amount: number
  /** Invoices: `agingReport` counts invoices per bucket. */
  invoices: number
  /**
   * Distinct student accounts, only where the server's per-bucket
   * `accountCount` gives them exactly: the figure's invoices sit in one
   * bucket (or none). An account can hold invoices in several buckets, so
   * the counts of two buckets never add up to accounts. Absent otherwise,
   * and from an older server.
   */
  accounts?: number
}

export interface OwedByAge {
  /** Not past its due date yet. */
  notDue: OwedBucket
  /** One day or more past due. */
  overdue: OwedBucket
  /** More than 30 days past due. */
  over30: OwedBucket
}

/**
 * What the year's invoices still owe, by age, from `agingReport`, with the
 * buckets `yearMoneyOf` reads (not due: `maxDays` 0; overdue: `minDays` 1
 * and up). The server counts invoices per bucket and, newer ones, distinct
 * accounts per bucket (edforge#1611); accounts are given only where they
 * stay exact (see `OwedBucket.accounts`).
 */
export function owedByAge(s: Pick<DashboardSummary, 'agingReport'>): OwedByAge {
  const aging = s.agingReport ?? []
  const bucket = (keep: (b: DashboardSummary['agingReport'][number]) => boolean): OwedBucket => {
    const rows = aging.filter(keep)
    const out: OwedBucket = { amount: roundMoney(rows.reduce((n, b) => n + b.amount, 0)), invoices: rows.reduce((n, b) => n + b.count, 0) }
    const holding = rows.filter((b) => b.count > 0)
    if (rows.length > 0 && rows.every((b) => b.accountCount !== undefined) && holding.length <= 1) out.accounts = holding[0]?.accountCount ?? 0
    return out
  }
  return {
    notDue: bucket(isNotDue),
    overdue: bucket(isLate),
    over30: bucket((b) => b.minDays > 30),
  }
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
