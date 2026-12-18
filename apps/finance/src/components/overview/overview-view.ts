/**
 * The Finance overview's figures (F-3), from the year's dashboard summary and
 * the ranked late accounts:
 *
 * - the lead: accounts more than 30 days late (the server's `overdueAccounts`
 *   count) and the late money past 30 days;
 * - how late the money still to come in is (the owed model's ages);
 * - the families to call first, longest late first;
 * - today's money by method (`cashToday`), for the drawer's cash to count.
 *
 * A figure the server does not send is null, never drawn as 0.
 */
import type { DashboardSummary, StudentAccount } from '@edforge/types'
import type { OwedSummary } from '@edforge/finance-services'
import { paymentMethod, type PaymentMethod } from '../../lib/finance'
import { roundMoney } from '../../utils/amount'

const finite = (n: unknown): n is number => typeof n === 'number' && Number.isFinite(n)

/** The families to call first on the page. */
export const CALL_ROWS = 5

export interface Lead {
  families: number
  amount: number
}

export function leadOf(s: Pick<DashboardSummary, 'overdueAccounts'>, owed: OwedSummary): Lead | null {
  const families = s.overdueAccounts?.over30
  if (!finite(families) || !owed.ok) return null
  return { families, amount: roundMoney(owed.lateAges['31-60'].amount + owed.lateAges['60+'].amount) }
}

export type AgeKey = 'notDue' | 'late30' | 'late60' | 'over60'

export interface Ageing {
  total: number
  bands: Array<{ key: AgeKey; amount: number }>
}

export function ageingOf(owed: OwedSummary): Ageing | null {
  if (!owed.ok) return null
  const bands: Ageing['bands'] = [
    { key: 'notDue', amount: owed.notDue.amount },
    { key: 'late30', amount: owed.lateAges['1-30'].amount },
    { key: 'late60', amount: owed.lateAges['31-60'].amount },
    { key: 'over60', amount: owed.lateAges['60+'].amount },
  ]
  return { total: roundMoney(owed.owed), bands }
}

export interface CallRow {
  accountId: string
  studentId: string
  guardian: string | null
  student: string
  phone: string | null
  amount: number
  daysLate: number
}

/** The ranked late accounts as rows to call, longest late first (the server's order kept), at most `limit`. */
export function callRows(accounts: readonly StudentAccount[], limit = CALL_ROWS): CallRow[] {
  return accounts
    .filter((a) => finite(a.daysLate) && a.daysLate > 0 && finite(a.overdueAmount) && a.overdueAmount > 0)
    .slice(0, limit)
    .map((a) => ({
      accountId: a.id,
      studentId: a.studentId,
      guardian: a.payerContact?.name?.trim() || null,
      student: (a.studentFullName || a.studentName).trim(),
      phone: a.payerContact?.phone?.trim() || null,
      amount: roundMoney(a.overdueAmount ?? 0),
      daysLate: a.daysLate ?? 0,
    }))
}

/** A phone number as a `tel:` link: digits and a leading +, nothing else. */
export function telHref(phone: string): string {
  const plus = phone.trim().startsWith('+') ? '+' : ''
  return `tel:${plus}${phone.replace(/\D/g, '')}`
}

/** Today's money by method from `cashToday`, when it is today's; null otherwise. */
export function methodsToday(cash: DashboardSummary['cashToday'] | undefined, today: string): Record<PaymentMethod, number> | null {
  if (!cash || cash.date !== today || !cash.byMethod) return null
  const out: Record<PaymentMethod, number> = { cash: 0, bank_transfer: 0, cheque: 0, online: 0 }
  for (const [gateway, amount] of Object.entries(cash.byMethod)) if (Number.isFinite(amount)) out[paymentMethod(gateway)] += amount
  for (const m of Object.keys(out) as PaymentMethod[]) out[m] = roundMoney(out[m])
  return out
}

/** Nothing billed and nothing collected this year: the school has not started. */
export function notStarted(s: Pick<DashboardSummary, 'totalInvoiced' | 'totalCollected'>): boolean {
  return s.totalInvoiced === 0 && s.totalCollected === 0
}
