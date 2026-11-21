/**
 * The Finance Overview's figures for a period (the whole academic year, a
 * school month, or today), each with the meaning the other pages give it:
 *
 * - Money in: payments received by payment day, voided out, refunds netted
 *   (Payments' `totalsByMonth`; today's counter nets refunds made today).
 * - Billed: invoices issued in the period, and the share of those invoices
 *   paid so far (Invoices' `figuresByMonth` on the issued view).
 *
 * Money received is never divided by money billed.
 */
import { counterDay, figuresByMonth, isBilled, monthKey, monthOf, paymentDay, totalsByMonth, type CalendarKind, type CalendarMonth, type CounterPayment, type InvoiceFigures, type MonthFigures, type PaymentMethod } from '../../lib/finance'
import { roundMoney } from '../../utils/amount'

export type OverviewPeriod = { kind: 'year' } | { kind: 'month'; key: string } | { kind: 'today' }

export interface OverviewInvoice extends InvoiceFigures {
  lineItems?: readonly { discount?: number }[]
}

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
}

export interface BilledFigures {
  billed: number
  paid: number
  percent: number
  invoices: number
  discounts: number
}

export interface OverviewFigures {
  currentKey: string
  strip: StripMonth[]
  year: BilledFigures
  moneyIn: MoneyIn
  billed: BilledFigures
}

const pct = (paid: number, billed: number) => (billed > 0 ? Math.round((paid / billed) * 100) : 0)

function billedOf(f: MonthFigures | undefined, discounts: number): BilledFigures {
  const billed = roundMoney(f?.billed ?? 0)
  const paid = roundMoney(f?.collected ?? 0)
  return { billed, paid, percent: pct(paid, billed), invoices: f?.billedCount ?? 0, discounts: roundMoney(discounts) }
}

export function buildOverview(input: {
  months: readonly CalendarMonth[]
  invoices: readonly OverviewInvoice[]
  payments: readonly CounterPayment[]
  period: OverviewPeriod
  today: string
  timeZone: string | undefined
  kind: CalendarKind
}): OverviewFigures {
  const { months, invoices, payments, period, today, timeZone, kind } = input
  const keys = new Set(months.map(monthKey))
  const issued = figuresByMonth(invoices, 'issued', kind)
  const received = totalsByMonth(payments, timeZone, kind)
  const discountsIn = (pick: (inv: OverviewInvoice) => boolean) =>
    invoices.filter((i) => isBilled(i) && pick(i)).reduce((n, i) => n + (i.lineItems ?? []).reduce((m, l) => m + (Number(l.discount) || 0), 0), 0)
  const monthOfInvoice = (i: OverviewInvoice) => (i.issuedDate ? monthKey(monthOf(i.issuedDate, kind)) : '')

  const strip = months.map((month) => {
    const key = monthKey(month)
    const f = issued.months.get(key)
    return { key, month, billed: roundMoney(f?.billed ?? 0), paid: roundMoney(f?.collected ?? 0), percent: pct(f?.collected ?? 0, f?.billed ?? 0) }
  })
  const yearFigures = strip.reduce<MonthFigures>((n, m) => {
    const f = issued.months.get(m.key)
    if (!f) return n
    return { ...n, billed: n.billed + f.billed, collected: n.collected + f.collected, billedCount: n.billedCount + f.billedCount }
  }, { billed: 0, collected: 0, credited: 0, owed: 0, billedCount: 0, draftCount: 0, draftTotal: 0 })
  const year = billedOf(yearFigures, discountsIn((i) => keys.has(monthOfInvoice(i))))

  const empty = (): Record<PaymentMethod, number> => ({ cash: 0, bank_transfer: 0, cheque: 0, online: 0 })
  let moneyIn: MoneyIn
  let billed: BilledFigures
  if (period.kind === 'today') {
    const day = counterDay(payments, today, timeZone)
    moneyIn = { amount: day.net, payments: day.payments, refunds: day.refunds, byMethod: day.byMethod }
    const todays = invoices.filter((i) => isBilled(i) && (i.issuedDate ?? '').slice(0, 10) === today)
    const b = todays.reduce((n, i) => n + i.grandTotal, 0)
    const p = todays.reduce((n, i) => n + i.amountPaid, 0)
    billed = { billed: roundMoney(b), paid: roundMoney(p), percent: pct(p, b), invoices: todays.length, discounts: roundMoney(discountsIn((i) => (i.issuedDate ?? '').slice(0, 10) === today)) }
  } else if (period.kind === 'month') {
    const t = received.months.get(period.key)
    moneyIn = { amount: roundMoney(t?.kept ?? 0), payments: t?.count ?? 0, refunds: 0, byMethod: t ? { cash: t.cash, bank_transfer: t.bank_transfer, cheque: t.cheque, online: t.online } : empty() }
    billed = billedOf(issued.months.get(period.key), discountsIn((i) => monthOfInvoice(i) === period.key))
  } else {
    const byMethod = empty()
    let amount = 0
    let count = 0
    for (const key of keys) {
      const t = received.months.get(key)
      if (!t) continue
      amount += t.kept
      count += t.count
      for (const m of Object.keys(byMethod) as PaymentMethod[]) byMethod[m] += t[m]
    }
    moneyIn = { amount: roundMoney(amount), payments: count, refunds: 0, byMethod }
    billed = year
  }
  return { currentKey: monthKey(monthOf(today, kind)), strip, year, moneyIn, billed }
}

/** Payments of the period, newest first: the Latest card and Today's list. */
export function paymentsIn<P extends CounterPayment>(payments: readonly P[], period: OverviewPeriod, months: readonly CalendarMonth[], today: string, timeZone: string | undefined, kind: CalendarKind): P[] {
  const keys = new Set(months.map(monthKey))
  return payments.filter((p) => {
    const day = paymentDay(p, timeZone)
    if (period.kind === 'today') return day === today
    const key = monthKey(monthOf(day, kind))
    return period.kind === 'month' ? key === period.key : keys.has(key)
  })
}
