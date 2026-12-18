import type { Payment } from '@edforge/types'
import { paymentShareRows } from '../receipt-detail/receipt-shape'
import type { RefundTarget } from './RefundSheet'

/** The invoices a payment paid, with what it paid to each (a previous balance cannot be asked back). */
export function refundTargetsOf(payment: Payment): RefundTarget[] {
  const rows = paymentShareRows(payment)
  return rows.flatMap((r) =>
    r.kind === 'invoice' && r.invoiceId
      ? [{ invoiceId: r.invoiceId, label: r.invoiceNumber ?? (rows.length === 1 ? payment.invoiceNumber : null) ?? r.invoiceId, amount: r.amount }]
      : [],
  )
}
