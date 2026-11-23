/**
 * Reading the server's dashboard summary
 * (`GET /finance/schools/:s/dashboard/summary`) for the Finance overview.
 *
 * What each figure measures, from the finance service:
 * - `totalInvoiced` / `totalCollected`: invoices issued in the period (by the
 *   day they were issued), net of credits, and what has been paid on those
 *   invoices so far. Not money received in the period.
 * - `monthlyCollections[].collected` / `paymentCount`: completed payments
 *   received in the period, by `paidAt` read as a UTC instant. Their sum is
 *   the money received in the period.
 * - `paymentsByGateway`: the number of completed payments per gateway, not money.
 * - `agingReport`: open invoices by days past due; `Current` holds the ones
 *   not yet due.
 */
import type { DashboardSummary, FeeType } from '@edforge/types'
import { roundMoney } from '../../utils/amount'
import { monthFirstDay, monthLastDay } from './bill'
import type { CalendarKind, CalendarMonth } from './calendar'
import { feeGroupOf, type CatalogGroup } from './fee-catalog'
import { paymentMethod, type PaymentMethod } from './payments'

export interface SummaryPeriod {
  from: string
  to: string
}

/** A school month as the AD days the server filters on. */
export function monthPeriod(m: CalendarMonth, kind: CalendarKind): SummaryPeriod {
  return { from: monthFirstDay(m, kind), to: monthLastDay(m, kind) }
}

export function percentPaid(paid: number, billed: number): number {
  return billed > 0 ? Math.round((paid / billed) * 100) : 0
}

/** Invoices issued and not cancelled, each counted once. */
export function billedInvoiceCount(s: Pick<DashboardSummary, 'invoicesByStatus' | 'pastDuePartiallyPaid'>): number {
  const n = s.invoicesByStatus ?? {}
  const sum = (n.issued ?? 0) + (n.partially_paid ?? 0) + (n.paid ?? 0) + (n.overdue ?? 0)
  return Math.max(0, sum - (s.pastDuePartiallyPaid?.count ?? 0))
}

export function receivedIn(s: Pick<DashboardSummary, 'monthlyCollections'>): { amount: number; payments: number } {
  const months = s.monthlyCollections ?? []
  return {
    amount: roundMoney(months.reduce((n, m) => n + (m.collected ?? 0), 0)),
    payments: months.reduce((n, m) => n + (m.paymentCount ?? 0), 0),
  }
}

export function paymentCountByMethod(s: Pick<DashboardSummary, 'paymentsByGateway'>): Record<PaymentMethod, number> {
  const out: Record<PaymentMethod, number> = { cash: 0, bank_transfer: 0, cheque: 0, online: 0 }
  for (const [gateway, count] of Object.entries(s.paymentsByGateway ?? {})) out[paymentMethod(gateway)] += Number(count) || 0
  return out
}

export interface SummaryAging {
  notDue: number
  d1_30: number
  d31_60: number
  d60plus: number
  total: number
}

export function agingOf(s: Pick<DashboardSummary, 'agingReport'>): SummaryAging {
  const out: SummaryAging = { notDue: 0, d1_30: 0, d31_60: 0, d60plus: 0, total: 0 }
  for (const b of s.agingReport ?? []) {
    const slot = b.minDays <= 0 ? 'notDue' : b.minDays <= 30 ? 'd1_30' : b.minDays <= 60 ? 'd31_60' : 'd60plus'
    out[slot] += b.amount
    out.total += b.amount
  }
  return { notDue: roundMoney(out.notDue), d1_30: roundMoney(out.d1_30), d31_60: roundMoney(out.d31_60), d60plus: roundMoney(out.d60plus), total: roundMoney(out.total) }
}

/** Open invoices a day or more past due: how many, what they still owe, how many are over 60 days, how many are part paid. */
export function lateInvoicesOf(s: Pick<DashboardSummary, 'agingReport' | 'pastDuePartiallyPaid'>): { count: number; amount: number; over60: number; partPaid: number } {
  const late = (s.agingReport ?? []).filter((b) => b.minDays >= 1)
  return {
    count: late.reduce((n, b) => n + b.count, 0),
    amount: roundMoney(late.reduce((n, b) => n + b.amount, 0)),
    over60: late.filter((b) => b.minDays > 60).reduce((n, b) => n + b.count, 0),
    partPaid: s.pastDuePartiallyPaid?.count ?? 0,
  }
}

export interface FeeGroupFigures {
  group: CatalogGroup
  billed: number
  paid: number
}

/** Billed and paid by fee group; the server splits each invoice's payments across its fees in proportion. */
export function feeGroupsOf(s: Pick<DashboardSummary, 'byFeeType'>): FeeGroupFigures[] {
  const acc = new Map<CatalogGroup, { billed: number; paid: number }>()
  for (const f of s.byFeeType ?? []) {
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

/** What open invoices still owe per grade, most first; grades owing nothing are left out. */
export function owedByGrade(s: Pick<DashboardSummary, 'byGradeLevel'>, top = 5): { rows: { grade: string; owed: number }[]; more: number } {
  const rows = (s.byGradeLevel ?? [])
    .filter((g) => g.outstanding > 0)
    .map((g) => ({ grade: g.gradeLevel, owed: roundMoney(g.outstanding) }))
    .sort((a, b) => b.owed - a.owed)
  return { rows: rows.slice(0, top), more: Math.max(0, rows.length - top) }
}
