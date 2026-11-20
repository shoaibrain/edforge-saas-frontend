/**
 * Take a payment, as pure rules: what each child owes as lines (fees billed
 * twice left out by default), what the money pays oldest first, the ledger
 * under the table, the split between children and the receipts a Record
 * makes. The amount sent is always the sum applied, never the cash handed over.
 */
import type { Invoice } from '@edforge/types'
import { daysPastDue, planRequests, repeatedFees, spreadOldestFirst, tender, type PaymentEntry, type PaymentMethod, type PaymentRequest } from '../../../lib/finance'
import { roundMoney } from '../../../utils/amount'

export interface Child {
  studentId: string
  name: string
  grade?: string
  invoices: readonly Invoice[]
  openingBalance: number
}

export interface OwedLine {
  key: string
  studentId: string
  kind: 'invoice' | 'opening'
  invoiceId?: string
  invoiceNumber?: string
  fee: string
  dueDate: string
  owed: number
  daysLate: number
  /** Repeats a fee the child already carries on an older invoice. */
  duplicate: boolean
  partPaid: boolean
}

const openingKey = (studentId: string) => `opening:${studentId}`

/** Each child's owed lines, oldest first; invoices that only repeat an older copy of a fee are marked. */
export function owedLines(children: readonly Child[], onceFees: ReadonlySet<string>, schoolToday: string, describe: (inv: Invoice) => string): OwedLine[] {
  const out: OwedLine[] = []
  for (const child of children) {
    const extras = new Set(repeatedFees(child.invoices.map((i) => ({ ...i, lineItems: i.lineItems ?? [] })), onceFees).flatMap((r) => r.extras.map((e) => e.id)))
    if (child.openingBalance > 0) {
      out.push({ key: openingKey(child.studentId), studentId: child.studentId, kind: 'opening', fee: '', dueDate: '', owed: child.openingBalance, daysLate: 0, duplicate: false, partPaid: false })
    }
    const open = child.invoices.filter((i) => ['issued', 'partially_paid', 'overdue'].includes(i.status) && i.amountDue > 0)
    for (const inv of [...open].sort((a, b) => (a.dueDate === b.dueDate ? a.invoiceNumber.localeCompare(b.invoiceNumber) : a.dueDate < b.dueDate ? -1 : 1))) {
      out.push({
        key: inv.id,
        studentId: child.studentId,
        kind: 'invoice',
        invoiceId: inv.id,
        invoiceNumber: inv.invoiceNumber,
        fee: describe(inv),
        dueDate: inv.dueDate.slice(0, 10),
        owed: inv.amountDue,
        daysLate: Math.max(0, daysPastDue(inv.dueDate, schoolToday)),
        duplicate: extras.has(inv.id),
        partPaid: inv.amountPaid > 0,
      })
    }
  }
  return out
}

/** The lines a page opens with ticked: everything but duplicates and children left out. */
export function defaultIncluded(lines: readonly OwedLine[]): Set<string> {
  return new Set(lines.filter((l) => !l.duplicate).map((l) => l.key))
}

export interface Allocation {
  /** Line key → amount paid now. */
  paying: Map<string, number>
  applied: number
  change: number
  overpaid: boolean
  toCollect: number
  leftAfter: number
  cleared: number
  partPaid: number
  /** Applied per child, in the order the children are listed. */
  byChild: Map<string, number>
}

export function allocate(lines: readonly OwedLine[], included: ReadonlySet<string>, received: number, method: PaymentMethod): Allocation {
  const rows = lines.filter((l) => included.has(l.key))
  const toCollect = roundMoney(rows.reduce((n, l) => n + l.owed, 0))
  const t = tender(received, toCollect, method)
  const paying = spreadOldestFirst(rows.map((l) => ({ key: l.key, owed: l.owed, dueDate: l.dueDate, order: l.invoiceNumber ?? '' })), t.applied)
  const byChild = new Map<string, number>()
  let cleared = 0
  let part = 0
  for (const l of rows) {
    const p = paying.get(l.key) ?? 0
    if (p <= 0) continue
    byChild.set(l.studentId, roundMoney((byChild.get(l.studentId) ?? 0) + p))
    if (p >= l.owed) cleared += 1
    else part += 1
  }
  return { paying, applied: t.applied, change: t.change, overpaid: t.overpaid, toCollect, leftAfter: roundMoney(toCollect - t.applied), cleared, partPaid: part, byChild }
}

/** What Record sends: one request for up to 20 entries, more in chunks of 20. */
export function requestsFor(lines: readonly OwedLine[], paying: ReadonlyMap<string, number>): PaymentRequest[] {
  const entries: PaymentEntry[] = lines
    .filter((l) => (paying.get(l.key) ?? 0) > 0)
    .map((l) => (l.kind === 'invoice' ? { kind: 'invoice', invoiceId: l.invoiceId!, amount: paying.get(l.key)! } : { kind: 'opening_balance', studentId: l.studentId, amount: paying.get(l.key)! }))
  return planRequests(entries).flatMap((req) => splitForeignBalances(req, lines))
}

/**
 * The server keeps a payment of one invoice as that student's payment, so it
 * can't also settle a brother's or sister's earlier balance. Such a request
 * becomes two: the invoice on its own, and the other balances on their own.
 */
function splitForeignBalances(req: PaymentRequest, lines: readonly OwedLine[]): PaymentRequest[] {
  if (!('applications' in req)) return [req]
  type App = (typeof req.applications)[number]
  const isInvoice = (a: App): a is Extract<App, { invoiceId: string }> => 'invoiceId' in a
  const invoices = req.applications.filter(isInvoice)
  if (invoices.length !== 1) return [req]
  const owner = lines.find((l) => l.invoiceId === invoices[0]!.invoiceId)?.studentId
  const foreign = req.applications.filter((a) => !isInvoice(a) && a.studentId !== owner)
  if (foreign.length === 0) return [req]
  const own = req.applications.filter((a) => !foreign.includes(a))
  const sum = (list: readonly App[]) => roundMoney(list.reduce((n, a) => n + a.amount, 0))
  const first: PaymentRequest = own.length === 1 ? { invoiceId: invoices[0]!.invoiceId, amount: sum(own) } : { applications: own, amount: sum(own) }
  return [first, { applications: foreign, amount: sum(foreign) }]
}

export type ReceiptPlan = { kind: 'none' } | { kind: 'own'; studentId: string } | { kind: 'one'; children: number; invoices: number } | { kind: 'several'; count: number }

export function receiptPlan(lines: readonly OwedLine[], paying: ReadonlyMap<string, number>): ReceiptPlan {
  const paid = lines.filter((l) => (paying.get(l.key) ?? 0) > 0)
  if (paid.length === 0) return { kind: 'none' }
  const requests = requestsFor(lines, paying)
  if (requests.length > 1) return { kind: 'several', count: requests.length }
  const children = new Set(paid.map((l) => l.studentId))
  if (children.size === 1) return paid.length === 1 ? { kind: 'own', studentId: paid[0]!.studentId } : { kind: 'one', children: 1, invoices: paid.length }
  return { kind: 'one', children: children.size, invoices: paid.length }
}

/** Amount presets: the oldest line, each child alone when there are a few, and everything ticked. */
export function presets(lines: readonly OwedLine[], included: ReadonlySet<string>, children: readonly Child[]): { id: string; amount: number; studentId?: string }[] {
  const rows = lines.filter((l) => included.has(l.key))
  if (rows.length === 0) return []
  const oldest = [...rows].sort((a, b) => (a.dueDate < b.dueDate ? -1 : a.dueDate > b.dueDate ? 1 : 0))[0]!
  const out: { id: string; amount: number; studentId?: string }[] = [{ id: 'oldest', amount: oldest.owed }]
  if (children.length > 1 && children.length <= 3) {
    for (const c of children) {
      const sum = roundMoney(rows.filter((l) => l.studentId === c.studentId).reduce((n, l) => n + l.owed, 0))
      if (sum > 0) out.push({ id: `child:${c.studentId}`, amount: sum, studentId: c.studentId })
    }
  }
  out.push({ id: 'all', amount: roundMoney(rows.reduce((n, l) => n + l.owed, 0)) })
  return out
}
