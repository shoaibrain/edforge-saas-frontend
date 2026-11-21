/**
 * Student accounts, as pure rules: what a child owes by how late it is (the
 * previous dues kept apart), and the fees billed to them more than once.
 */
import { roundMoney } from '../../utils/amount'
import { repeatedFees, type InvoiceForCopies, type RepeatedFee } from './bill'
import { daysPastDue } from './invoices'

export interface OwedInvoice {
  dueDate: string
  amountDue: number
  status: string
}

export interface AgeBuckets {
  notDue: number
  d1_30: number
  d31_60: number
  d60plus: number
  /** Late: everything past its due date. */
  late: number
  oldestDaysLate: number
  previousDues: number
  total: number
}

const OPEN = new Set(['issued', 'partially_paid', 'overdue'])

export function ageBuckets(invoices: readonly OwedInvoice[], today: string, previousDues = 0): AgeBuckets {
  const out = { notDue: 0, d1_30: 0, d31_60: 0, d60plus: 0, late: 0, oldestDaysLate: 0, previousDues: roundMoney(Math.max(0, previousDues)), total: 0 }
  for (const inv of invoices) {
    if (!OPEN.has(inv.status) || !(inv.amountDue > 0)) continue
    const days = daysPastDue(inv.dueDate, today)
    if (days <= 0) out.notDue += inv.amountDue
    else if (days <= 30) out.d1_30 += inv.amountDue
    else if (days <= 60) out.d31_60 += inv.amountDue
    else out.d60plus += inv.amountDue
    if (days > out.oldestDaysLate) out.oldestDaysLate = days
  }
  out.notDue = roundMoney(out.notDue)
  out.d1_30 = roundMoney(out.d1_30)
  out.d31_60 = roundMoney(out.d31_60)
  out.d60plus = roundMoney(out.d60plus)
  out.late = roundMoney(out.d1_30 + out.d31_60 + out.d60plus)
  out.total = roundMoney(out.notDue + out.late + out.previousDues)
  return out
}

export interface Repeats {
  fees: RepeatedFee[]
  /** Extra copies across every fee billed more than once. */
  count: number
  /** What the issued extra copies still owe (drafts owe nothing yet). */
  owed: number
  invoiceIds: string[]
}

/** The extra copies of fees a child carries (a once-a-year fee billed again, a fee twice in one period). */
export function repeatsOf(invoices: readonly InvoiceForCopies[], onceFees: ReadonlySet<string>): Repeats {
  const fees = repeatedFees(invoices, onceFees)
  const extras = fees.flatMap((f) => f.extras)
  const unique = [...new Map(extras.map((i) => [i.id, i])).values()]
  // A draft copy is still a repeat to cancel, but nobody owes it until it is issued.
  const owed = unique.filter((i) => i.status !== 'draft').reduce((n, i) => n + Math.max(0, i.grandTotal - i.amountPaid), 0)
  return { fees, count: unique.length, owed: roundMoney(owed), invoiceIds: unique.map((i) => i.id) }
}
