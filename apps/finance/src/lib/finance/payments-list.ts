/**
 * The Payments list's rules: which payments each preset holds, what was taken
 * back, and what a row is. The page reads the server; this only sorts it.
 */
import type { Payment } from '@edforge/types'
import { isReceived, isVoided, keptAmount, paymentDay, paymentMoment, type RefundFigures } from './payments'
import { roundMoney } from '../../utils/amount'

/** `mine` and `reversed` are each a person's own first preset, and so carry no value in the address. */
export const PAYMENT_PRESETS = ['mine', 'today', 'month', 'reversed', 'waiting', 'unsent', 'all'] as const
export type PaymentPreset = (typeof PAYMENT_PRESETS)[number]

/** "Paid by" anything but cash: what the band's second link adds up. */
export const NOT_CASH = 'not-cash'

/** A refund or a void that waits for the principal. */
export interface WaitingMoney {
  id: string
  what: 'refund' | 'void'
  amount: number
  reason: string
  askedBy: string
  askedAt: string
  paymentId: string
  studentId?: string
}

export type PaymentRow = { id: string; payment: Payment; waiting?: undefined } | { id: string; payment?: Payment; waiting: WaitingMoney }

/** The server puts the request's id in front of an approved refund's reason; a person reads only the reason. */
export const refundReason = (reason?: string) => reason?.replace(/^Refund request [0-9a-f]{8}-[0-9a-f-]{27}:\s*/i, '')

export interface TakenBack {
  what: 'voided' | 'refunded'
  at: string
  amount: number
  reason?: string
}

const refundedAt = (r: RefundFigures) => r.refundedAt ?? r.createdAt

/** What was taken back from a payment, and why; null when nothing was. */
export function takenBack(p: Payment): TakenBack | null {
  if (isVoided(p)) return { what: 'voided', at: String(p.metadata?.voidedAt), amount: p.amount, reason: typeof p.metadata?.voidReason === 'string' ? p.metadata.voidReason : undefined }
  const refunds = (p.refunds ?? []).filter((r) => r.status === 'completed').sort((a, b) => refundedAt(a).localeCompare(refundedAt(b)))
  const last = refunds.at(-1)
  if (!last) return null
  return { what: 'refunded', at: refundedAt(last), amount: roundMoney(refunds.reduce((n, r) => n + r.amount, 0)), reason: refundReason(last.reason) }
}

export interface Span {
  from: string
  to: string
}

const within = (day: string, span: Span) => day >= span.from && day <= span.to
const latestFirst = (a: Payment, b: Payment) => paymentMoment(b).localeCompare(paymentMoment(a))

/** The money that came in over `span`, the latest first; `by` keeps what one person took. */
export function receivedIn(payments: readonly Payment[], span: Span, timeZone: string | undefined, by?: string): Payment[] {
  return payments.filter((p) => isReceived(p) && within(paymentDay(p, timeZone), span) && (by === undefined || p.paidBy === by)).sort(latestFirst)
}

/** The payments of `span` that came in, one since voided included, the latest first. */
export function listedIn(payments: readonly Payment[], span: Span, timeZone: string | undefined): Payment[] {
  return payments.filter((p) => (isReceived(p) || isVoided(p)) && within(paymentDay(p, timeZone), span)).sort(latestFirst)
}

/** Every payment that came in, whatever its day, one since voided included, the latest first. */
export function everReceived(payments: readonly Payment[]): Payment[] {
  return payments.filter((p) => isReceived(p) || isVoided(p)).sort(latestFirst)
}

/** The payments of `span` that were voided or refunded, the latest taken back first. */
export function takenBackIn(payments: readonly Payment[], span: Span, timeZone: string | undefined): Payment[] {
  const byId = new Map(payments.map((p) => [p.id, p]))
  return [...byId.values()]
    .filter((p) => within(paymentDay(p, timeZone), span))
    .flatMap((p) => {
      const back = takenBack(p)
      return back ? [{ p, at: back.at }] : []
    })
    .sort((a, b) => b.at.localeCompare(a.at))
    .map(({ p }) => p)
}

/** The rows the pills leave: how it was paid, and who took it. */
export function paidAndTakenBy(payments: readonly Payment[], method: string | undefined, by: string | undefined): Payment[] {
  return payments.filter((p) => (!method || (method === NOT_CASH ? p.gateway !== 'cash' : p.gateway === method)) && (!by || p.paidBy === by))
}

export function moneyIn(payments: readonly Payment[]): number {
  return roundMoney(payments.reduce((n, p) => n + keptAmount(p), 0))
}

/**
 * Whether the last row read is from before `day` by every date it carries: the
 * server's order goes by the day a payment was taken, or voided, and either can
 * be later than the day it was recorded.
 */
export function reachesPast(payments: readonly Payment[], day: string, timeZone: string | undefined): boolean {
  const last = payments.at(-1)
  if (!last) return false
  const voidedAt = last.metadata?.voidedAt
  const dates = [last.paidAt, last.createdAt, typeof voidedAt === 'string' ? voidedAt : null]
  return dates.every((at) => !at || paymentDay({ paidAt: at, createdAt: at }, timeZone) < day)
}
