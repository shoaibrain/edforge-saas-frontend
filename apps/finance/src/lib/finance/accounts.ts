/**
 * Student accounts, as pure rules: what a child owes by how late it is (the
 * previous dues kept apart), and the fees billed to them more than once.
 */
import { owedAges, pastNeedsYou } from '@edforge/finance-services'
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
  /** Late more than the one Needs-you threshold (`NEEDS_YOU_LATE_DAYS`, S3-09). */
  lateForNeedsYou: number
  oldestDaysLate: number
  previousDues: number
  total: number
}

const OPEN = new Set(['issued', 'partially_paid', 'overdue'])

/** What a child owes by how late it is, by the one age rule (`owedAges`, S3-09); previous dues kept apart. */
export function ageBuckets(invoices: readonly OwedInvoice[], today: string, previousDues = 0): AgeBuckets {
  const open = invoices.filter((inv) => OPEN.has(inv.status) && inv.amountDue > 0).map((inv) => ({ days: daysPastDue(inv.dueDate, today), amount: inv.amountDue }))
  const ages = owedAges(open)
  const late = roundMoney(ages['1-30'].amount + ages['31-60'].amount + ages['60+'].amount)
  const prev = roundMoney(Math.max(0, previousDues))
  return {
    notDue: ages.notDue.amount,
    d1_30: ages['1-30'].amount,
    d31_60: ages['31-60'].amount,
    d60plus: ages['60+'].amount,
    late,
    lateForNeedsYou: roundMoney(open.filter((i) => pastNeedsYou(i.days)).reduce((n, i) => n + i.amount, 0)),
    oldestDaysLate: Math.max(0, ...open.map((i) => i.days)),
    previousDues: prev,
    total: roundMoney(ages.notDue.amount + late + prev),
  }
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
export function repeatsOf(invoices: readonly (InvoiceForCopies & { amountDue: number })[], onceFees: ReadonlySet<string>): Repeats {
  const fees = repeatedFees(invoices, onceFees)
  const due = new Map(invoices.map((i) => [i.id, i.amountDue]))
  const extras = fees.flatMap((f) => f.extras)
  const unique = [...new Map(extras.map((i) => [i.id, i])).values()]
  // A draft copy is still a repeat to cancel, but nobody owes it until it is issued.
  const owed = unique.filter((i) => i.status !== 'draft').reduce((n, i) => n + Math.max(0, due.get(i.id) ?? 0), 0)
  return { fees, count: unique.length, owed: roundMoney(owed), invoiceIds: unique.map((i) => i.id) }
}
