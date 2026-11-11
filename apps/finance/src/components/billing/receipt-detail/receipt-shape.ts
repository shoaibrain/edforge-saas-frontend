/**
 * What a receipt is for: one invoice (the receipt lists that invoice's line
 * items), or an allocation (the money went to several invoices and/or a
 * previous balance, and the receipt lists each share).
 *
 * The payment record decides it, by the same rule the server uses to build
 * the receipt (`receiptIsAllocation`: no top-level invoice, or any
 * previous-balance share). Without the payment record, the receipt's own
 * lines are the only evidence, and nothing can be linked.
 */

import type { Payment, Receipt } from '@edforge/types'

export interface ReceiptShareRow {
  kind: 'invoice' | 'previous'
  invoiceId?: string
  studentId?: string
  amount: number
  /** The receipt's own line for this share, e.g. "Invoice INV-… — Asha Thakur". */
  line?: string
}

export type ReceiptShape =
  | { kind: 'invoice'; invoiceId: string | null }
  | { kind: 'allocation'; rows: ReceiptShareRow[] }

const INVOICE_LINE = /^Invoice /
// The server writes previous-balance lines in the receipt's language.
const PREVIOUS_LINE = /^(Previous balance|अघिल्लो बाँकी)/

export function receiptShape(
  receipt: Receipt,
  payment: Payment | null | undefined,
  fallbackInvoiceId: string | null = null,
): ReceiptShape {
  if (!payment) {
    const looksAllocated =
      receipt.lineItems.length > 0
      && receipt.lineItems.every(
        (line) => INVOICE_LINE.test(line.description) || PREVIOUS_LINE.test(line.description),
      )
    return looksAllocated
      ? {
          kind: 'allocation',
          rows: receipt.lineItems.map((line) => ({
            kind: INVOICE_LINE.test(line.description) ? 'invoice' : 'previous',
            amount: line.total,
            line: line.description,
          })),
        }
      : { kind: 'invoice', invoiceId: fallbackInvoiceId }
  }

  const applications = payment.applications ?? []
  const allocated =
    !payment.invoiceId || applications.some((a) => a.targetType === 'opening_balance')
  if (!allocated) return { kind: 'invoice', invoiceId: payment.invoiceId }

  const invoiceLines = receipt.lineItems.filter((line) => INVOICE_LINE.test(line.description))
  const previousLines = receipt.lineItems.filter((line) => !INVOICE_LINE.test(line.description))
  const rows: ReceiptShareRow[] = []
  for (const app of applications) {
    if (app.targetType === 'invoice') {
      rows.push({
        kind: 'invoice',
        invoiceId: app.invoiceId,
        amount: app.amount,
        line: invoiceLines[rows.filter((r) => r.kind === 'invoice').length]?.description,
      })
    }
  }
  // A one-invoice payment whose overflow went to the previous balance keeps
  // its invoice at the top level, not in `applications`.
  if (payment.invoiceId && !rows.some((r) => r.invoiceId === payment.invoiceId)) {
    const previousTotal = applications
      .filter((a) => a.targetType === 'opening_balance')
      .reduce((sum, a) => sum + a.amount, 0)
    rows.unshift({
      kind: 'invoice',
      invoiceId: payment.invoiceId,
      amount: Math.round((payment.amount - previousTotal) * 100) / 100,
      line: invoiceLines[0]?.description,
    })
  }
  let previousIndex = 0
  for (const app of applications) {
    if (app.targetType === 'opening_balance') {
      rows.push({
        kind: 'previous',
        studentId: app.studentId,
        amount: app.amount,
        line: previousLines[previousIndex++]?.description,
      })
    }
  }
  return { kind: 'allocation', rows }
}

/** What the payment went to, from the payment record alone. */
export function paymentShareRows(payment: Payment): ReceiptShareRow[] {
  const applications = payment.applications ?? []
  const rows: ReceiptShareRow[] = applications.map((app) =>
    app.targetType === 'invoice'
      ? { kind: 'invoice', invoiceId: app.invoiceId, amount: app.amount }
      : { kind: 'previous', studentId: app.studentId, amount: app.amount },
  )
  if (payment.invoiceId && !rows.some((r) => r.invoiceId === payment.invoiceId)) {
    const elsewhere = rows.reduce((sum, r) => sum + r.amount, 0)
    rows.unshift({
      kind: 'invoice',
      invoiceId: payment.invoiceId,
      amount: Math.round((payment.amount - elsewhere) * 100) / 100,
    })
  }
  return rows
}
