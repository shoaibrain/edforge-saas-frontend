/**
 * One account, as figures for its band: what is owed by how late (previous
 * dues apart), what this year billed against what it collected, the fees
 * billed more than once, and what to check before taking money.
 */
import type { Invoice } from '@edforge/types'
import { ageBuckets, daysPastDue, repeatsOf, type AgeBuckets, type Repeats } from '../../../lib/finance'
import { roundMoney } from '../../../utils/amount'

export interface AccountFigures {
  age: AgeBuckets
  repeats: Repeats
  year: { billed: number; paid: number; invoices: number }
  checks: Array<'repeats' | 'over60' | 'never_paid'>
  /** Open invoices more than 60 days late. */
  over60: number
}

export function accountFigures(input: {
  invoices: readonly Invoice[]
  previousDues: number
  lastPaymentDate: string | null
  balance: number
  yearName?: string
  onceFees: ReadonlySet<string>
  today: string
}): AccountFigures {
  const { invoices, previousDues, lastPaymentDate, balance, yearName, onceFees, today } = input
  const age = ageBuckets(invoices.map((i) => ({ dueDate: i.dueDate, amountDue: i.amountDue, status: i.status })), today, previousDues)
  const repeats = repeatsOf(invoices.map((i) => ({ ...i, lineItems: i.lineItems ?? [] })), onceFees)
  const inYear = invoices.filter((i) => i.status !== 'draft' && i.status !== 'cancelled' && (!yearName || i.academicYear === yearName))
  // What a bill charges, as the server counts it: net of what was taken off; a written-off bill only what was paid.
  const billed = roundMoney(inYear.reduce((n, i) => n + (i.status === 'written_off' ? (i.amountPaid ?? 0) : i.grandTotal - (i.amountCredited ?? 0)), 0))
  const paid = roundMoney(inYear.reduce((n, i) => n + (i.amountPaid ?? 0), 0))
  const checks: AccountFigures['checks'] = []
  if (repeats.count > 0) checks.push('repeats')
  if (age.d60plus > 0) checks.push('over60')
  if (balance > 0 && !lastPaymentDate) checks.push('never_paid')
  const over60 = invoices.filter((i) => ['issued', 'partially_paid', 'overdue'].includes(i.status) && i.amountDue > 0 && daysPastDue(i.dueDate, today) > 60).length
  return { over60, age, repeats, year: { billed, paid, invoices: inYear.length }, checks }
}
