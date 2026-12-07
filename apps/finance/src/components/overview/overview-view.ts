/**
 * The Finance Overview's figures for a period (the whole academic year, a
 * school month, or today), from the server's summaries only (S4-06):
 *
 * - Money in: the payments summary of the period (`receivedOf`), as Payments
 *   reads it for the same days. Split by method only for today, from the
 *   dashboard summary's `cashToday`; no summary splits a month or a year.
 * - Billed: invoices issued in the period and what has been paid on them
 *   (`yearBilledOf`): the year's dashboard summary for the year, the same
 *   summary narrowed to the month's or today's days otherwise.
 *
 * The month strip has no per-month figures: no summary counts a school
 * month's invoices (edforge B1–B3), so a month shows its figure once it is
 * picked and its summary is in. Money received is never divided by money
 * billed.
 */
import type { DashboardSummary } from '@edforge/types'
import { monthKey, monthOf, paymentMethod, type CalendarKind, type CalendarMonth, type PaymentMethod, type YearBilled } from '../../lib/finance'
import { roundMoney } from '../../utils/amount'

export type OverviewPeriod = { kind: 'year' } | { kind: 'month'; key: string } | { kind: 'today' }

export interface StripMonth {
  key: string
  month: CalendarMonth
  /** Null: not known (only the picked month's summary is read). */
  billed: number | null
  paid: number | null
  percent: number
}

export interface MoneyIn {
  amount: number
  payments: number
  /** Money per method; null when no summary splits the period. */
  byMethod: Record<PaymentMethod, number> | null
}

export interface BilledFigures {
  billed: number
  paid: number
  percent: number
  /** Null when the summary can't count invoices once (see `yearBilledOf`). */
  invoices: number | null
}

export interface OverviewFigures {
  currentKey: string
  strip: StripMonth[]
  /** Null until the year's summary is in. */
  year: BilledFigures | null
  moneyIn: MoneyIn | null
  billed: BilledFigures | null
}

const pct = (paid: number, billed: number) => (billed > 0 ? Math.round((paid / billed) * 100) : 0)
const figures = (b: YearBilled): BilledFigures => ({ ...b, percent: pct(b.paid, b.billed) })

/** Today's money by method from `cashToday`, when it is today's; null otherwise. */
export function methodsToday(cash: DashboardSummary['cashToday'] | undefined, today: string): Record<PaymentMethod, number> | null {
  if (!cash || cash.date !== today || !cash.byMethod) return null
  const out: Record<PaymentMethod, number> = { cash: 0, bank_transfer: 0, cheque: 0, online: 0 }
  for (const [gateway, amount] of Object.entries(cash.byMethod)) if (Number.isFinite(amount)) out[paymentMethod(gateway)] += amount
  for (const m of Object.keys(out) as PaymentMethod[]) out[m] = roundMoney(out[m])
  return out
}

export function buildOverview(input: {
  months: readonly CalendarMonth[]
  /** The year's billed figures (`yearBilledOf` of the year's summary). */
  year: YearBilled | null
  /** The picked month's or today's billed figures, from the summary narrowed to its days. */
  picked: YearBilled | null
  /** The period's payments (`receivedOf` of its payments summary). */
  received: { net: number; count: number } | null
  /** Today's money by method (`methodsToday`); used for today only. */
  todayMethods: Record<PaymentMethod, number> | null
  period: OverviewPeriod
  today: string
  kind: CalendarKind
}): OverviewFigures {
  const { months, period, today, kind } = input
  const pickedKey = period.kind === 'month' ? period.key : null
  const strip = months.map((month) => {
    const key = monthKey(month)
    const known = key === pickedKey && input.picked ? input.picked : null
    return { key, month, billed: known ? known.billed : null, paid: known ? known.paid : null, percent: known ? pct(known.paid, known.billed) : 0 }
  })
  const year = input.year ? figures(input.year) : null
  const moneyIn: MoneyIn | null = input.received
    ? { amount: input.received.net, payments: input.received.count, byMethod: period.kind === 'today' ? input.todayMethods : null }
    : null
  const billed = period.kind === 'year' ? year : input.picked ? figures(input.picked) : null
  return { currentKey: monthKey(monthOf(today, kind)), strip, year, moneyIn, billed }
}
