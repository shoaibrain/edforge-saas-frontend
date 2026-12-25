/**
 * A parent's Fees (design: finance/parent/fees.html): what each child's card
 * says, the line for the whole family, and the receipts. Pure: it returns
 * values, the page puts them in words. Amounts are the server's; the only sum
 * made here is of what is still due, as Today makes it.
 */
import type { Invoice, Payment } from '@edforge/types'
import { openBills } from '../today/model/parent-today'

export interface FeeChild {
  studentId: string
  firstName: string
  lastName: string
  gradeLevel?: string
  section?: string
}

export interface BillLine {
  key: string
  /** A fee's own name; `paid` and `credit` are worded by the page. */
  what: string
  kind: 'fee' | 'paid' | 'credit'
  amount: number
}

interface OpenBill {
  id: string
  /** The bill's first line, else its month or number. */
  what: string
  lines: BillLine[]
  due: string
  daysLate: number
}

export interface ChildFees {
  child: FeeChild
  bills: OpenBill[]
  total: number
}

const dayNumber = (date: string) => Date.parse(`${date.slice(0, 10)}T00:00:00Z`) / 86_400_000
const byDue = (a: { due: string }, b: { due: string }) => a.due.localeCompare(b.due)

function openBillOf(invoice: Invoice, today: string): OpenBill {
  const lines: BillLine[] = (invoice.lineItems ?? []).map((line, i) => ({ key: line.id ?? String(i), what: line.description, kind: 'fee', amount: line.total }))
  if (invoice.amountPaid > 0) lines.push({ key: 'paid', what: '', kind: 'paid', amount: -invoice.amountPaid })
  if ((invoice.amountCredited ?? 0) > 0) lines.push({ key: 'credit', what: '', kind: 'credit', amount: -(invoice.amountCredited as number) })
  return {
    id: invoice.id,
    what: invoice.lineItems?.[0]?.description || invoice.billingPeriod || invoice.invoiceNumber,
    lines,
    due: invoice.dueDate.slice(0, 10),
    daysLate: Math.max(0, Math.round(dayNumber(today) - dayNumber(invoice.dueDate))),
  }
}

export function childFeesOf(child: FeeChild, invoices: readonly Invoice[], today: string): ChildFees {
  const open = openBills(invoices)
  return {
    child,
    bills: open.map((i) => openBillOf(i, today)).sort(byDue),
    total: open.reduce((sum, i) => sum + i.amountDue, 0),
  }
}

export interface FamilyOwed {
  total: number
  /** The children with something to pay, in the cards' order. */
  children: FeeChild[]
  /** The bill that has waited longest, or is due first, and whose it is. */
  first: { child: FeeChild; bill: OpenBill }
}

export function familyOwedOf(cards: readonly ChildFees[]): FamilyOwed | null {
  const owing = cards.filter((c) => c.bills.length)
  if (!owing.length) return null
  const [first] = owing.flatMap((c) => c.bills.map((bill) => ({ child: c.child, bill }))).sort((a, b) => byDue(a.bill, b.bill))
  return { total: owing.reduce((sum, c) => sum + c.total, 0), children: owing.map((c) => c.child), first }
}

/** The bills something was paid on, newest due first: the ones that can have a receipt. */
export function paidOn(invoices: readonly Invoice[], most: number): Invoice[] {
  return invoices
    .filter((i) => i.amountPaid > 0 && i.status !== 'draft')
    .sort((a, b) => b.dueDate.localeCompare(a.dueDate))
    .slice(0, most)
}

export interface ReceiptRow {
  paymentId: string
  receiptNumber: string
  amount: number
  paidAt: string
  gateway: Payment['gateway']
  /** Whose bills it paid. */
  studentIds: string[]
}

const RECEIPTED = new Set<Payment['status']>(['completed', 'refunded', 'partially_refunded'])

/** One row per receipt, newest first. A payment over two children's bills is one receipt. */
export function receiptsOf(reads: readonly { studentId: string; payments: readonly Payment[] }[]): ReceiptRow[] {
  const rows = new Map<string, ReceiptRow>()
  for (const { studentId, payments } of reads) {
    for (const p of payments) {
      if (!p.receiptNumber || !p.paidAt || !RECEIPTED.has(p.status)) continue
      const row = rows.get(p.id)
      if (!row) rows.set(p.id, { paymentId: p.id, receiptNumber: p.receiptNumber, amount: p.amount, paidAt: p.paidAt, gateway: p.gateway, studentIds: [studentId] })
      else if (!row.studentIds.includes(studentId)) row.studentIds.push(studentId)
    }
  }
  return [...rows.values()].sort((a, b) => b.paidAt.localeCompare(a.paidAt))
}
