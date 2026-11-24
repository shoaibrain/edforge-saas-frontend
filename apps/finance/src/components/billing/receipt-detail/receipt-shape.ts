/**
 * What a receipt is for: one invoice (the receipt lists that invoice's line
 * items), or an allocation (the money went to several invoices and/or a
 * previous balance, and the receipt lists each share).
 *
 * The server's resolved `targets` on the payment decide it and name each
 * share. Without them (the server could not resolve a referenced row) the
 * shares come from the payment's applications, unnamed.
 */

import { readPaymentTargets, type Payment, type PaymentTarget } from '@edforge/types'

export interface ReceiptShareRow {
  kind: 'invoice' | 'previous'
  invoiceId?: string
  invoiceNumber?: string
  studentId?: string
  studentName?: string
  /** A previous balance's as-of day (YYYY-MM-DD). */
  asOf?: string
  amount: number
}

export type ReceiptShape =
  | { kind: 'invoice'; invoiceId: string | null }
  | { kind: 'allocation'; rows: ReceiptShareRow[] }

function targetRow(target: PaymentTarget): ReceiptShareRow {
  return target.kind === 'invoice'
    ? {
        kind: 'invoice',
        invoiceId: target.invoiceId,
        invoiceNumber: target.invoiceNumber || undefined,
        studentId: target.studentId || undefined,
        studentName: target.studentName || undefined,
        amount: target.amount,
      }
    : {
        kind: 'previous',
        studentId: target.studentId || undefined,
        studentName: target.studentName || undefined,
        asOf: target.asOf,
        amount: target.amount,
      }
}

/** What the payment went to, from the payment record alone. */
export function paymentShareRows(payment: Payment): ReceiptShareRow[] {
  const targets = readPaymentTargets(payment)
  if (targets) return targets.map(targetRow)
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

export function receiptShape(
  payment: Payment | null | undefined,
  fallbackInvoiceId: string | null = null,
): ReceiptShape {
  if (!payment) return { kind: 'invoice', invoiceId: fallbackInvoiceId }
  const rows = paymentShareRows(payment)
  return rows.length === 1 && rows[0].kind === 'invoice' && rows[0].invoiceId
    ? { kind: 'invoice', invoiceId: rows[0].invoiceId }
    : { kind: 'allocation', rows }
}
