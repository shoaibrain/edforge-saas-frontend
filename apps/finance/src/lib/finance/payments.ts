/**
 * One definition for every payment number on Payments: when money came in,
 * what was kept after refunds, and the cash drawer.
 */
import { isoDateInTimeZone, schoolDayOf } from '@edforge/date-utils'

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

const readable = (iso: string | null | undefined): iso is string => !!iso && !Number.isNaN(Date.parse(iso))

/**
 * The school-calendar day the money came in. `paidAt` is usually a bare date
 * (the day typed at the counter) and is that day as it stands; a timestamp is
 * read in the school's time zone; a `paidAt` that can't be read falls back to
 * when the payment was recorded.
 */
export function paymentDay(p: Pick<PaymentFigures, 'paidAt' | 'createdAt'>, timeZone: string | undefined): string {
  const recorded = isoDateInTimeZone(timeZone, readable(p.createdAt) ? new Date(p.createdAt) : new Date())
  const paid = readable(p.paidAt) ? schoolDayOf(p.paidAt, timeZone) : null
  // A paid day years away from when it was recorded is a typing slip or a probe record ('2099-01-01').
  return paid && Math.abs(Number(paid.slice(0, 4)) - Number(recorded.slice(0, 4))) <= 1 ? paid : recorded
}

/** When the payment was recorded, for its time of day and for ordering: `createdAt`, else a timestamped `paidAt`. */
export function paymentMoment(p: Pick<PaymentFigures, 'paidAt' | 'createdAt'>): string {
  if (readable(p.createdAt)) return p.createdAt
  return readable(p.paidAt) ? p.paidAt : ''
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
      if (isoDateInTimeZone(timeZone, new Date(r.refundedAt ?? r.createdAt)) === day) cashRefunded += r.amount
    }
  }
  return { cashIn, cashRefunded, inDrawer: cashIn - cashRefunded }
}
