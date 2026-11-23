/**
 * The Finance Overview's figures for a period (the whole academic year, a
 * school month, or today), read from the server's dashboard summary of that
 * period (`lib/finance/summary`):
 *
 * - Money in: completed payments received in the period, by the day paid,
 *   split by method as a number of payments. Today's comes from today's
 *   payments themselves, so it nets today's refunds and splits by money.
 * - Billed: invoices issued in the period, net of credits, and the share of
 *   those invoices paid so far.
 *
 * Money received is never divided by money billed.
 */
import type { DashboardSummary } from '@edforge/types'
import { billedInvoiceCount, monthKey, monthOf, paymentCountByMethod, percentPaid, receivedIn, type CalendarKind, type CalendarMonth, type CounterDay, type PaymentMethod } from '../../lib/finance'
import { roundMoney } from '../../utils/amount'

export type OverviewPeriod = { kind: 'year' } | { kind: 'month'; key: string } | { kind: 'today' }

export interface StripMonth {
  key: string
  month: CalendarMonth
  billed: number
  paid: number
  percent: number
}

export interface MoneyIn {
  amount: number
  payments: number
  refunds: number
  byMethod: Record<PaymentMethod, number>
  /** What `byMethod` holds: money, or a number of payments. */
  basis: 'amount' | 'count'
}

export interface BilledFigures {
  billed: number
  paid: number
  percent: number
  invoices: number
}

export interface OverviewFigures {
  currentKey: string
  strip: StripMonth[]
  year: BilledFigures
  moneyIn: MoneyIn
  billed: BilledFigures
}

export function billedOf(s: DashboardSummary | undefined): BilledFigures {
  if (!s) return { billed: 0, paid: 0, percent: 0, invoices: 0 }
  const billed = roundMoney(s.totalInvoiced ?? 0)
  const paid = roundMoney(s.totalCollected ?? 0)
  return { billed, paid, percent: percentPaid(paid, billed), invoices: billedInvoiceCount(s) }
}

export function moneyInOf(s: DashboardSummary | undefined): MoneyIn {
  const received = s ? receivedIn(s) : { amount: 0, payments: 0 }
  return { ...received, refunds: 0, byMethod: s ? paymentCountByMethod(s) : { cash: 0, bank_transfer: 0, cheque: 0, online: 0 }, basis: 'count' }
}

export function buildOverview(input: {
  months: readonly CalendarMonth[]
  /** One summary per month of `months`, in order; undefined while loading or for a month still to come. */
  monthSummaries: readonly (DashboardSummary | undefined)[]
  year: DashboardSummary | undefined
  /** Today's summary, read only while the period is today. */
  todaySummary: DashboardSummary | undefined
  counter: CounterDay
  period: OverviewPeriod
  today: string
  kind: CalendarKind
}): OverviewFigures {
  const { months, monthSummaries, period, today, kind } = input
  const strip = months.map((month, i) => {
    const b = billedOf(monthSummaries[i])
    return { key: monthKey(month), month, billed: b.billed, paid: b.paid, percent: b.percent }
  })
  const year = billedOf(input.year)

  let moneyIn: MoneyIn
  let billed: BilledFigures
  if (period.kind === 'today') {
    const c = input.counter
    moneyIn = { amount: c.net, payments: c.payments, refunds: c.refunds, byMethod: c.byMethod, basis: 'amount' }
    billed = billedOf(input.todaySummary)
  } else if (period.kind === 'month') {
    const s = monthSummaries[strip.findIndex((m) => m.key === period.key)]
    moneyIn = moneyInOf(s)
    billed = billedOf(s)
  } else {
    moneyIn = moneyInOf(input.year)
    billed = year
  }
  return { currentKey: monthKey(monthOf(today, kind)), strip, year, moneyIn, billed }
}
