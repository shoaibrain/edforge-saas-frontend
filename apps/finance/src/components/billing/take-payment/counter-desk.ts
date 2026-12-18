/**
 * The counter's workspace, as pure rules: who is expected today (a plan part
 * due, a promise to pay today), who owes, what is in the drawer, and whether
 * the same payer paid in the last ten minutes.
 */
import type { Payment, StudentAccount } from '@edforge/types'
import { isReceived, isVoided, keptAmount, paymentDay, paymentMoment } from '../../../lib/finance'
import { roundMoney } from '../../../utils/amount'

export interface CounterPerson {
  studentId: string
  name: string
  grade?: string
  guardian?: string
  phone?: string
  familyId?: string
}

export type ExpectedWhy = { kind: 'plan'; part: number; of: number } | { kind: 'promise' }

export interface ExpectedRow extends CounterPerson {
  why: ExpectedWhy
  amount: number
}

const personOf = (a: StudentAccount): CounterPerson => ({
  studentId: a.studentId,
  name: a.studentFullName ?? a.studentName,
  ...(a.gradeLevel ? { grade: a.gradeLevel } : {}),
  ...(a.payerContact?.name ? { guardian: a.payerContact.name } : {}),
  ...(a.payerContact?.phone ? { phone: a.payerContact.phone } : {}),
  ...(a.familyId ? { familyId: a.familyId } : {}),
})

/**
 * The accounts expected at the counter on `today`: a live plan with a part due
 * that day, then a pending promise to pay that day. One row per student; a plan
 * part comes before a promise.
 */
export function expectedToday(accounts: readonly StudentAccount[], today: string): ExpectedRow[] {
  const plans: ExpectedRow[] = []
  const promises: ExpectedRow[] = []
  for (const a of accounts) {
    const plan = a.instalmentPlan
    const part = plan?.state === 'active' ? plan.instalments.find((i) => i.dueDate === today && i.state !== 'kept') : undefined
    if (plan && part) {
      plans.push({ ...personOf(a), why: { kind: 'plan', part: part.seq, of: plan.instalments.length }, amount: part.owed ?? part.amount })
      continue
    }
    if (a.promise?.state === 'pending' && a.promise.promisedDate === today) promises.push({ ...personOf(a), why: { kind: 'promise' }, amount: a.promise.amount })
  }
  return [...plans, ...promises].filter((r) => r.amount > 0)
}

export interface OweRow extends CounterPerson {
  owed: number
  daysLate: number
}

/** Who owes money, the most recent at the counter first (last payment, newest first; never paid last). */
export function owingRows(accounts: readonly StudentAccount[], limit: number): OweRow[] {
  return accounts
    .filter((a) => a.balance > 0)
    .sort((a, b) => (b.lastPaymentDate ?? '').localeCompare(a.lastPaymentDate ?? '') || (a.studentFullName ?? a.studentName).localeCompare(b.studentFullName ?? b.studentName))
    .slice(0, limit)
    .map((a) => ({ ...personOf(a), owed: a.balance, daysLate: a.daysLate ?? a.oldestDaysLate ?? 0 }))
}

export interface DrawerFigures {
  total: number
  count: number
  /** Each way of paying, the largest first. */
  methods: { gateway: string; count: number; amount: number }[]
  /** Cash received that day less cash refunded that day. */
  cash: number
  /** The day's first payment, for "since 9:10 AM". */
  since: string | null
  last: Payment | null
  /** The day's payments in this drawer, newest first. */
  rows: Payment[]
}

/** The drawer on `day`: payments received that day, by `by` when given (a cashier's own drawer). */
export function drawerFigures(payments: readonly Payment[], day: string, timeZone: string | undefined, by?: string): DrawerFigures {
  const mine = payments.filter((p) => isReceived(p) && paymentDay(p, timeZone) === day && (!by || p.paidBy === by))
  const methods = new Map<string, { count: number; amount: number }>()
  let cash = 0
  for (const p of mine) {
    const kept = keptAmount(p)
    const m = methods.get(p.gateway) ?? { count: 0, amount: 0 }
    methods.set(p.gateway, { count: m.count + 1, amount: roundMoney(m.amount + kept) })
    if (p.gateway === 'cash') cash += kept
  }
  const order = [...mine].sort((a, b) => paymentMoment(a).localeCompare(paymentMoment(b)))
  return {
    total: roundMoney(mine.reduce((n, p) => n + keptAmount(p), 0)),
    count: mine.length,
    methods: [...methods].map(([gateway, m]) => ({ gateway, ...m })).sort((a, b) => b.amount - a.amount),
    cash: roundMoney(cash),
    since: order[0] ? paymentMoment(order[0]) : null,
    last: order.at(-1) ?? null,
    rows: order.reverse(),
  }
}

const DUPLICATE_MINUTES = 10

/** The payer's payment made less than ten minutes before `now`, newest first; voided and failed ones don't count. */
export function recentPayment(history: readonly Payment[] | undefined, now: number): { payment: Payment; minutes: number } | null {
  for (const p of history ?? []) {
    if (isVoided(p) || p.status === 'failed' || p.status === 'cancelled') continue
    const at = Date.parse(paymentMoment(p))
    if (Number.isNaN(at)) continue
    const minutes = Math.floor((now - at) / 60_000)
    if (minutes >= 0 && minutes < DUPLICATE_MINUTES) return { payment: p, minutes }
  }
  return null
}
