/**
 * Pure view logic for the Payments page: the month strip, the band, the
 * method chips and the day groups, all from the school's payments through
 * `lib/finance`, so they can never disagree.
 */
import type { Payment } from '@edforge/types'
import {
  completedRefunds,
  drawerOn,
  emptyMethodTotals,
  groupByDay,
  isReceived,
  isVoided,
  keptAmount,
  monthKey,
  paymentMethod,
  paymentMonthKey,
  samePaymentTwice,
  totalsByMonth,
  type CalendarKind,
  type CalendarMonth,
  type DayGroup,
  type Drawer,
  type MethodTotals,
  type PaymentMethod,
  type PaymentsSearch,
} from '../../../lib/finance'

export interface PaymentMonth {
  key: string
  month: CalendarMonth
  totals: MethodTotals
}

export interface PaymentsView {
  months: PaymentMonth[]
  /** The year's months added up. */
  year: MethodTotals
  picked: PaymentMonth | null
  /** A query is typed: the rows are matches across every payment, whatever the month. */
  searching: boolean
  drawer: Drawer
  todayCount: number
  todayOtherMethods: number
  /** Pairs that may be one payment recorded twice, in the scope. */
  twicePairs: number
  partRefunded: number
  voided: number
  methods: Record<PaymentMethod | 'all', number>
  days: DayGroup<Payment>[]
  rowCount: number
}

export function isPartRefunded(p: Payment): boolean {
  return !isVoided(p) && completedRefunds(p) > 0
}

export function buildPaymentsView(args: {
  payments: readonly Payment[]
  months: readonly CalendarMonth[]
  search: PaymentsSearch
  calendar: CalendarKind
  timeZone: string | undefined
  schoolToday: string
  twins: Map<string, string>
  matches: (p: Payment, q: string) => boolean
}): PaymentsView {
  const { payments, search, calendar, timeZone, schoolToday, twins } = args
  const { months: byMonth } = totalsByMonth(payments, timeZone, calendar)
  const months = args.months.map((m) => {
    const key = monthKey(m)
    return { key, month: m, totals: byMonth.get(key) ?? emptyMethodTotals() }
  })
  const year = emptyMethodTotals()
  for (const m of months) for (const field of Object.keys(year) as (keyof MethodTotals)[]) year[field] += m.totals[field]
  const pick = search.month && search.month !== 'all' ? search.month : null
  const picked = pick ? (months.find((m) => m.key === pick) ?? null) : null

  const q = search.q?.trim().toLowerCase()
  const inMonth = picked ? payments.filter((p) => paymentMonthKey(p, timeZone, calendar) === picked.key) : [...payments]
  // A search looks for one receipt, so it must not depend on the month on screen.
  const searched = q ? payments.filter((p) => args.matches(p, q)) : inMonth
  const flagged = searched.filter((p) => {
    if (search.flag === 'twice') return twins.has(p.id)
    if (search.flag === 'refunded') return isPartRefunded(p)
    if (search.flag === 'voided') return isVoided(p)
    return true
  })
  const methods: Record<PaymentMethod | 'all', number> = { all: 0, cash: 0, bank_transfer: 0, cheque: 0, online: 0 }
  for (const p of flagged) {
    methods.all += 1
    methods[paymentMethod(p.gateway)] += 1
  }
  const rows = search.method ? flagged.filter((p) => paymentMethod(p.gateway) === search.method) : flagged

  let days = groupByDay(rows, timeZone)
  if (search.sort === 'largest') days = days.map((d) => ({ ...d, payments: [...d.payments].sort((a, b) => b.amount - a.amount) }))

  const today = payments.filter((p) => isReceived(p) && groupByDay([p], timeZone)[0]?.day === schoolToday)
  return {
    months,
    year,
    picked,
    searching: !!q,
    drawer: drawerOn(schoolToday, payments, timeZone),
    todayCount: today.length,
    todayOtherMethods: today.filter((p) => paymentMethod(p.gateway) !== 'cash').reduce((n, p) => n + keptAmount(p), 0),
    twicePairs: Math.round(inMonth.filter((p) => twins.has(p.id)).length / 2),
    partRefunded: inMonth.filter(isPartRefunded).length,
    voided: inMonth.filter(isVoided).length,
    methods,
    days,
    rowCount: rows.length,
  }
}

export function paymentTwins(payments: readonly Payment[]): Map<string, string> {
  return samePaymentTwice(payments)
}
