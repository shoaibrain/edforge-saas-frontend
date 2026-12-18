/**
 * The Cheques page's reading of the school's cheque payments (#1505): which
 * are still at the bank, how long each has waited, and which settled this
 * week. The list API has no clearance filter, so this runs on the device.
 */
import type { Payment } from '@edforge/types'
import { paymentDay } from '../../../lib/finance/payments'

/** Fee setup's wording: a cheque is usually back from the bank in 2 days; longer reads "longer than usual". */
const USUAL_BANK_DAYS = 2

/** From this many waiting cheques the slips shrink to their edge and group by how long they have waited. */
export const BIG_AT = 12

/** How many days back "Settled this week" reads. */
const WEEK_DAYS = 7

export interface WaitingCheque {
  payment: Payment
  /** The school day it was received, YYYY-MM-DD. */
  received: string
  /** Whole days from the received day to today (0 = today). */
  days: number
  late: boolean
}

export interface SettledCheque {
  payment: Payment
  outcome: 'cleared' | 'bounced'
  /** The school day it was settled, YYYY-MM-DD. */
  settled: string
}

export type WaitGroup = 'late' | 'usual' | 'recent'

function dayNumber(isoDay: string): number {
  return Math.round(Date.parse(`${isoDay.slice(0, 10)}T00:00:00Z`) / 86_400_000)
}

export function daysBetween(from: string, to: string): number {
  return Math.max(0, dayNumber(to) - dayNumber(from))
}

/**
 * A cheque still at the bank: a completed cheque payment whose clearance is
 * pending. A cheque taken before the switch was on carries no clearance and
 * counted when it was taken, so it is not waiting.
 */
export function isWaiting(p: Payment): boolean {
  return p.gateway === 'cheque' && p.status === 'completed' && p.clearance === 'pending'
}

/** Waiting cheques, oldest first (the oldest carries the page's one filled button). */
export function waitingCheques(payments: readonly Payment[], today: string, timeZone: string | undefined): WaitingCheque[] {
  return payments
    .filter(isWaiting)
    .map((payment) => {
      const received = paymentDay(payment, timeZone)
      const days = daysBetween(received, today)
      return { payment, received, days, late: days > USUAL_BANK_DAYS }
    })
    .sort((a, b) => b.days - a.days || a.received.localeCompare(b.received) || (a.payment.receiptNumber ?? '').localeCompare(b.payment.receiptNumber ?? ''))
}

/** Cheques the bank answered in the last seven days, newest first. */
export function settledThisWeek(payments: readonly Payment[], today: string, timeZone: string | undefined): SettledCheque[] {
  const out: SettledCheque[] = []
  for (const payment of payments) {
    if (payment.gateway !== 'cheque' || (payment.clearance !== 'cleared' && payment.clearance !== 'bounced') || !payment.clearanceAt) continue
    const settled = paymentDay({ paidAt: payment.clearanceAt, createdAt: payment.clearanceAt }, timeZone)
    if (daysBetween(settled, today) >= WEEK_DAYS) continue
    out.push({ payment, outcome: payment.clearance, settled })
  }
  return out.sort((a, b) => (b.payment.clearanceAt ?? '').localeCompare(a.payment.clearanceAt ?? ''))
}

export function waitGroupOf(c: Pick<WaitingCheque, 'days' | 'late'>): WaitGroup {
  if (c.late) return 'late'
  return c.days >= USUAL_BANK_DAYS ? 'usual' : 'recent'
}

export function totalOf(cheques: readonly WaitingCheque[]): number {
  return cheques.reduce((sum, c) => sum + c.payment.amount, 0)
}

/** The counter's free-text reference (the bank and cheque number as typed), never parsed. */
export function chequeReference(p: Pick<Payment, 'gatewayTransactionId'>): string | undefined {
  const ref = p.gatewayTransactionId?.trim()
  return ref ? ref : undefined
}

/** The bills a bounce opens again: the payment's invoice codes, as issued. */
export function billsOf(p: Pick<Payment, 'invoiceNumber' | 'targets'>): string[] {
  const fromTargets = (p.targets ?? []).flatMap((target) => (target.kind === 'invoice' ? [target.invoiceNumber] : []))
  if (fromTargets.length > 0) return [...new Set(fromTargets)]
  return p.invoiceNumber ? [p.invoiceNumber] : []
}

/** Search over what the page shows: the student, the payer, the reference and the receipt. */
export function matchesCheque(p: Payment, query: string): boolean {
  const q = query.trim().toLowerCase()
  if (!q) return true
  return [p.studentName, p.payerName, chequeReference(p), p.receiptNumber, p.invoiceNumber].some((v) => !!v && v.toLowerCase().includes(q))
}
