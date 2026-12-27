/**
 * The Finance overview's figures (design 2.0, modules/finance/overview/home):
 * who to phone, what is at the counter today and today's payments. A figure the
 * server did not send stays absent; nothing here turns it into a 0.
 */
import type { StudentAccount } from '@edforge/types'
import { paymentDay, paymentMethod } from '../finance'

/** A family is phoned once it is more than 30 days late. */
export const CALL_AFTER_DAYS = 30
export const CALL_FIRST = 5
export const LATEST_TODAY = 5

export interface LateFamily {
  key: string
  /** Every late child of the family, for a reminder. */
  studentIds: string[]
  /** The person to phone, when the school holds one. */
  guardian?: string
  phone?: string
  child: string
  amount: number
  days: number
}

const firstName = (full: string) => (full.includes(',') ? full.split(',')[1] : full).trim().split(' ')[0] ?? ''
const cents = (n: number) => Math.round(n * 100) / 100

/**
 * The late accounts as one row a family, longest late first. An account with no
 * family stands alone. A row the server sent without its days or amount is left
 * out of the list, and `whole` says so, so no count is claimed from a short one.
 */
export function lateFamilies(rows: readonly StudentAccount[]): { families: LateFamily[]; total: number; whole: boolean } {
  const byKey = new Map<string, LateFamily>()
  let whole = true
  for (const a of rows) {
    const days = a.oldestDaysLate ?? a.daysLate
    const amount = a.overdueAmount
    if (days === undefined || amount === undefined) {
      whole = false
      continue
    }
    if (days <= CALL_AFTER_DAYS || amount <= 0) continue
    const key = a.familyId ?? a.studentId
    const at = byKey.get(key)
    const longest = !at || days > at.days
    byKey.set(key, {
      key,
      studentIds: [...(at?.studentIds ?? []), a.studentId],
      guardian: (longest ? a.payerContact?.name : at.guardian) ?? at?.guardian,
      phone: (longest ? a.payerContact?.phone : at.phone) ?? at?.phone,
      child: longest ? firstName(a.studentName) : at.child,
      amount: cents((at?.amount ?? 0) + amount),
      days: longest ? days : at.days,
    })
  }
  const families = [...byKey.values()].sort((a, b) => b.days - a.days || b.amount - a.amount)
  return { families, total: cents(families.reduce((n, f) => n + f.amount, 0)), whole }
}

export interface Counter {
  total: number
  count: number
  cash: number
  /** When the first payment of the day was taken; absent on a server that does not send it. */
  since?: string
}

interface CashToday {
  date: string
  total: number
  paymentCount: number
  byMethod: Record<string, number>
  firstPaymentAt?: string | null
}

export function counterToday(cash: CashToday | undefined, today: string): Counter | null {
  if (!cash || cash.date !== today || !cash.byMethod) return null
  const inCash = Object.entries(cash.byMethod).reduce((n, [gateway, amount]) => (paymentMethod(gateway) === 'cash' && Number.isFinite(amount) ? n + amount : n), 0)
  return { total: cash.total, count: cash.paymentCount, cash: cents(inCash), since: cash.firstPaymentAt ?? undefined }
}

const KEPT = new Set(['completed', 'partially_refunded'])

interface TakenPayment {
  status: string
  paidAt?: string | null
  createdAt: string
}

/** Today's payments that kept their money, newest first. */
export function takenToday<T extends TakenPayment>(payments: readonly T[], today: string, timeZone: string | undefined): T[] {
  return payments
    .filter((p) => KEPT.has(p.status) && paymentDay({ paidAt: p.paidAt ?? null, createdAt: p.createdAt }, timeZone) === today)
    .sort((a, b) => (b.paidAt ?? b.createdAt).localeCompare(a.paidAt ?? a.createdAt))
}
