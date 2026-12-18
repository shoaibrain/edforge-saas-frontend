/**
 * What the Payments table (F-4b) lists, counted on the school's loaded
 * payments: the persona's views (Today mine, Today everyone, the month,
 * Refunds and voids), the method and taken-by filters, the count line's
 * figures and the facts line. The payment list has no date, taker or
 * reversal filter on the server, so every view is read here from the same
 * rows the page already holds.
 */
import type { Payment } from '@edforge/types'
import { isoDateInTimeZone } from '@edforge/date-utils'
import { completedRefunds, isReceived, keptAmount, monthKey, monthOf, paymentDay, paymentMethod, paymentMoment, type CalendarKind } from '../../../lib/finance'

export type PaymentsPersona = 'accountant' | 'leader'

/** The preset values in the address (`view=`); the persona's opening view is the absence of one. */
export type PaymentsView = 'mine' | 'today' | 'month' | 'reversed'

export const ACCOUNTANT_VIEWS = ['today', 'month', 'reversed'] as const
export const LEADER_VIEWS = ['today', 'month'] as const

export function openingView(persona: PaymentsPersona): PaymentsView {
  return persona === 'accountant' ? 'mine' : 'reversed'
}

export function viewOf(persona: PaymentsPersona, preset: string | undefined): PaymentsView {
  const allowed: readonly string[] = persona === 'accountant' ? ACCOUNTANT_VIEWS : LEADER_VIEWS
  return preset && allowed.includes(preset) ? (preset as PaymentsView) : openingView(persona)
}

export type Reversal = { kind: 'refund' | 'void'; amount: number; reason: string | null; on: string }

const text = (v: unknown): string | null => (typeof v === 'string' && v.trim() ? v.trim() : null)

/**
 * A payment given back: voided (the server stamps `metadata.voidReason` and
 * `voidedAt`), or refunded in whole or part (its completed refunds). A gateway
 * session that was only cancelled is neither.
 */
export function reversalOf(p: Payment, timeZone: string | undefined): Reversal | null {
  const meta = p.metadata ?? {}
  if (p.status === 'cancelled' && (text(meta.voidedAt) || text(meta.voidReason))) {
    const at = text(meta.voidedAt) ?? p.updatedAt
    return { kind: 'void', amount: p.amount, reason: text(meta.voidReason), on: isoDateInTimeZone(timeZone, new Date(at)) }
  }
  const back = (p.refunds ?? []).filter((r) => r.status === 'completed')
  if (back.length === 0) return null
  const last = back.reduce((a, r) => ((r.refundedAt ?? r.createdAt) > (a.refundedAt ?? a.createdAt) ? r : a))
  return { kind: 'refund', amount: completedRefunds(p), reason: text(last.reason), on: isoDateInTimeZone(timeZone, new Date(last.refundedAt ?? last.createdAt)) }
}

export interface PaymentsContext {
  today: string
  timeZone: string | undefined
  calendar: CalendarKind
  /** The signed-in person's user id: "mine" is what they took. */
  me: string | undefined
}

/** The rows of one view, newest first (reversals by when they were reversed). */
export function rowsOfView(all: readonly Payment[], view: PaymentsView, ctx: PaymentsContext): Payment[] {
  const month = monthKey(monthOf(ctx.today, ctx.calendar))
  const day = (p: Payment) => paymentDay(p, ctx.timeZone)
  const newest = (a: Payment, b: Payment) => (paymentMoment(a) < paymentMoment(b) ? 1 : paymentMoment(a) > paymentMoment(b) ? -1 : 0)
  if (view === 'reversed') {
    const rev = all.flatMap((p) => {
      const r = reversalOf(p, ctx.timeZone)
      return r && monthKey(monthOf(r.on, ctx.calendar)) === month ? [{ p, on: r.on }] : []
    })
    return rev.sort((a, b) => (a.on < b.on ? 1 : a.on > b.on ? -1 : newest(a.p, b.p))).map((x) => x.p)
  }
  const shown = all.filter((p) => {
    if (p.status === 'failed' || (p.status === 'cancelled' && !reversalOf(p, ctx.timeZone))) return false
    if (view === 'month') return monthKey(monthOf(day(p), ctx.calendar)) === month
    if (day(p) !== ctx.today) return false
    return view === 'today' || (!!ctx.me && p.paidBy === ctx.me)
  })
  return shown.sort(newest)
}

export interface PaymentsFilters {
  q?: string
  method?: string
  takenBy?: string
}

export function filterRows(rows: readonly Payment[], f: PaymentsFilters, searchText: (p: Payment) => string): Payment[] {
  const q = f.q?.trim().toLowerCase()
  return rows.filter(
    (p) =>
      (!f.method || p.gateway === f.method) &&
      (!f.takenBy || p.paidBy === f.takenBy) &&
      (!q || `${p.receiptNumber ?? ''} ${searchText(p)}`.toLowerCase().includes(q)),
  )
}

export interface CountFigures {
  count: number
  /** Received money kept, or for reversals what went back. */
  amount: number
  /** Everyone who took these payments, by user id, with their name. */
  takers: Map<string, string>
}

export function figuresOf(rows: readonly Payment[], view: PaymentsView, timeZone: string | undefined): CountFigures {
  const takers = new Map<string, string>()
  let amount = 0
  for (const p of rows) {
    if (p.paidBy) takers.set(p.paidBy, p.createdByName ?? takers.get(p.paidBy) ?? '')
    amount += view === 'reversed' ? (reversalOf(p, timeZone)?.amount ?? 0) : keptAmount(p)
  }
  return { count: rows.length, amount, takers }
}

/** The people who took the loaded payments, for the Taken by filter: by name, then id. */
export function takersOf(all: readonly Payment[]): Array<{ value: string; label: string }> {
  const seen = new Map<string, string>()
  for (const p of all) if (p.paidBy && !seen.has(p.paidBy)) seen.set(p.paidBy, p.createdByName ?? '')
  return [...seen.entries()]
    .filter(([, name]) => !!name)
    .map(([value, label]) => ({ value, label }))
    .sort((a, b) => a.label.localeCompare(b.label))
}

/** The methods present in the loaded payments, in the counter's order. */
const METHOD_ORDER = ['cash', 'esewa', 'khalti', 'fonepay', 'connectips', 'bank_transfer', 'cheque', 'stripe'] as const

export function methodsOf(all: readonly Payment[]): string[] {
  const present = new Set(all.map((p) => p.gateway))
  return [...METHOD_ORDER.filter((m) => present.has(m)), ...[...present].filter((m) => !(METHOD_ORDER as readonly string[]).includes(m))]
}

export interface DayFacts {
  /** Received today, every taker. */
  todayCount: number
  todayAmount: number
  /** Kept this school month. */
  monthAmount: number
  /** Cash taken today, less cash given back today. */
  cashToday: number
  /** Everything but cash today, and the methods it came by. */
  otherToday: number
  otherMethods: string[]
}

export function dayFacts(all: readonly Payment[], ctx: PaymentsContext, drawer: number): DayFacts {
  const month = monthKey(monthOf(ctx.today, ctx.calendar))
  let todayCount = 0
  let todayAmount = 0
  let monthAmount = 0
  let otherToday = 0
  const other = new Set<string>()
  for (const p of all) {
    if (!isReceived(p)) continue
    const day = paymentDay(p, ctx.timeZone)
    if (monthKey(monthOf(day, ctx.calendar)) === month) monthAmount += keptAmount(p)
    if (day !== ctx.today) continue
    todayCount += 1
    todayAmount += keptAmount(p)
    if (paymentMethod(p.gateway) !== 'cash') {
      otherToday += keptAmount(p)
      other.add(p.gateway)
    }
  }
  return { todayCount, todayAmount, monthAmount, cashToday: drawer, otherToday, otherMethods: METHOD_ORDER.filter((m) => other.has(m)) }
}
