/**
 * What a payment went to: each invoice and previous balance it settled. The
 * server's resolved `targets` name each share; without them they come from the
 * payment's applications, unnamed.
 */
import { readPaymentTargets, type Payment, type PaymentTarget } from '@edforge/types'

interface ReceiptShareRow {
  kind: 'invoice' | 'previous'
  invoiceId?: string
  invoiceNumber?: string
  studentId?: string
  studentName?: string
  /** A previous balance's as-of day (YYYY-MM-DD). */
  asOf?: string
  amount: number
}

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
