/**
 * One definition for every payment number on Payments: when money came in,
 * what was kept after refunds, and the cash drawer.
 */
import { schoolIsoDate } from '../../utils/school-date'
import { monthKey, monthOf, type CalendarKind } from './calendar'

export type PaymentMethod = 'cash' | 'bank_transfer' | 'cheque' | 'online'

export interface RefundFigures {
  amount: number
  status: 'pending' | 'completed' | 'failed'
  refundedAt?: string | null
  createdAt: string
}

export interface PaymentFigures {
  id: string
  amount: number
  gateway: string
  status: string
  paidAt: string | null
  createdAt: string
  refunds?: readonly RefundFigures[]
  metadata?: Record<string, unknown>
}

/** Manual gateways map to themselves; every card or wallet gateway is "online". */
export function paymentMethod(gateway: string): PaymentMethod {
  if (gateway === 'cash' || gateway === 'bank_transfer' || gateway === 'cheque') return gateway
  return 'online'
}

/** Voided: cancelled by a person (`metadata.voidedAt`). Voided payments count in no total. */
export function isVoided(p: Pick<PaymentFigures, 'status' | 'metadata'>): boolean {
  return p.status === 'cancelled' && !!p.metadata && typeof p.metadata.voidedAt === 'string'
}

/** Money that reached the school: completed or (partially) refunded payments. */
export function isReceived(p: Pick<PaymentFigures, 'status' | 'metadata'>): boolean {
  return !isVoided(p) && (p.status === 'completed' || p.status === 'refunded' || p.status === 'partially_refunded')
}

export function completedRefunds(p: Pick<PaymentFigures, 'refunds'>): number {
  return (p.refunds ?? []).filter((r) => r.status === 'completed').reduce((n, r) => n + r.amount, 0)
}

/** What the school kept: the amount minus completed refunds; 0 when not received. */
export function keptAmount(p: PaymentFigures): number {
  return isReceived(p) ? Math.max(0, p.amount - completedRefunds(p)) : 0
}

const DATE_ONLY = /^\d{4}-\d{2}-\d{2}$/
const readable = (iso: string | null | undefined): iso is string => !!iso && !Number.isNaN(Date.parse(iso))

/**
 * The school-calendar day the money came in. `paidAt` is usually a bare date
 * (the day typed at the counter) and is that day as it stands; a timestamp is
 * read in the school's time zone; a `paidAt` that can't be read falls back to
 * when the payment was recorded.
 */
export function paymentDay(p: Pick<PaymentFigures, 'paidAt' | 'createdAt'>, timeZone: string | undefined): string {
  const recorded = schoolIsoDate(timeZone, readable(p.createdAt) ? new Date(p.createdAt) : new Date())
  const paid = p.paidAt && DATE_ONLY.test(p.paidAt) && readable(p.paidAt) ? p.paidAt : readable(p.paidAt) ? schoolIsoDate(timeZone, new Date(p.paidAt)) : null
  // A paid day years away from when it was recorded is a typing slip or a probe record ('2099-01-01').
  return paid && Math.abs(Number(paid.slice(0, 4)) - Number(recorded.slice(0, 4))) <= 1 ? paid : recorded
}

/** Whether a day's payments may run past one page of the latest: the server cut the page short, or its oldest payment is still that day. */
export function dayRunsPastPage(page: { items: readonly Pick<PaymentFigures, 'paidAt' | 'createdAt'>[]; hasMore: boolean; partial?: boolean }, day: string, timeZone: string | undefined): boolean {
  if (page.partial) return true
  if (!page.hasMore) return false
  const oldest = page.items.at(-1)
  return !oldest || paymentDay(oldest, timeZone) === day
}

/** When the payment was recorded, for its time of day and for ordering: `createdAt`, else a timestamped `paidAt`. */
export function paymentMoment(p: Pick<PaymentFigures, 'paidAt' | 'createdAt'>): string {
  if (readable(p.createdAt)) return p.createdAt
  return readable(p.paidAt) ? p.paidAt : ''
}

export function paymentMonthKey(p: Pick<PaymentFigures, 'paidAt' | 'createdAt'>, timeZone: string | undefined, kind: CalendarKind): string {
  return monthKey(monthOf(paymentDay(p, timeZone), kind))
}

export interface MethodTotals {
  cash: number
  bank_transfer: number
  cheque: number
  online: number
  kept: number
  count: number
}

export function emptyMethodTotals(): MethodTotals {
  return { cash: 0, bank_transfer: 0, cheque: 0, online: 0, kept: 0, count: 0 }
}

export function addPayment(t: MethodTotals, p: PaymentFigures): void {
  if (!isReceived(p)) return
  const kept = keptAmount(p)
  t[paymentMethod(p.gateway)] += kept
  t.kept += kept
  t.count += 1
}

export function totalsByMonth(payments: readonly PaymentFigures[], timeZone: string | undefined, kind: CalendarKind): { months: Map<string, MethodTotals>; all: MethodTotals } {
  const months = new Map<string, MethodTotals>()
  const all = emptyMethodTotals()
  for (const p of payments) {
    addPayment(all, p)
    if (!isReceived(p)) continue
    const key = paymentMonthKey(p, timeZone, kind)
    let t = months.get(key)
    if (!t) {
      t = emptyMethodTotals()
      months.set(key, t)
    }
    addPayment(t, p)
  }
  return { months, all }
}

export interface DayGroup<P> {
  day: string
  payments: P[]
  totals: MethodTotals
}

/** Payments grouped by the day the money came in, newest day first, newest payment first within a day. */
export function groupByDay<P extends PaymentFigures>(payments: readonly P[], timeZone: string | undefined): DayGroup<P>[] {
  const byDay = new Map<string, P[]>()
  for (const p of payments) {
    const day = paymentDay(p, timeZone)
    const list = byDay.get(day) ?? []
    list.push(p)
    byDay.set(day, list)
  }
  const stamp = (p: P) => Date.parse(paymentMoment(p)) || 0
  return [...byDay.entries()]
    .sort(([a], [b]) => (a < b ? 1 : a > b ? -1 : 0))
    .map(([day, list]) => {
      const sorted = [...list].sort((a, b) => stamp(b) - stamp(a))
      const totals = emptyMethodTotals()
      for (const p of sorted) addPayment(totals, p)
      return { day, payments: sorted, totals }
    })
}

export interface Drawer {
  cashIn: number
  cashRefunded: number
  inDrawer: number
}

/** Cash in the drawer on a school day: cash received that day minus completed cash refunds made that day. */
export function drawerOn(day: string, payments: readonly PaymentFigures[], timeZone: string | undefined): Drawer {
  let cashIn = 0
  let cashRefunded = 0
  for (const p of payments) {
    if (paymentMethod(p.gateway) !== 'cash' || isVoided(p)) continue
    if (isReceived(p) && paymentDay(p, timeZone) === day) cashIn += p.amount
    for (const r of p.refunds ?? []) {
      if (r.status !== 'completed') continue
      if (schoolIsoDate(timeZone, new Date(r.refundedAt ?? r.createdAt)) === day) cashRefunded += r.amount
    }
  }
  return { cashIn, cashRefunded, inDrawer: cashIn - cashRefunded }
}
