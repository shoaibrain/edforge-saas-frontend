import type { Payment } from '@edforge/types'
import { roundMoney } from '../../../utils/amount'
import { paymentShareRows } from '../receipt-detail/receipt-shape'
import type { RefundTarget } from './RefundSheet'

export const REFUSAL_KEYS: Record<string, string> = {
  PAYMENT_REFUND_EXCEEDS_AMOUNT: 'paymentsList.refundRefused.exceeds',
  PAYMENT_REFUND_NOT_ELIGIBLE: 'paymentsList.refundRefused.notEligible',
  PAYMENT_REFUND_SPLIT_PARTIAL_UNSUPPORTED: 'paymentsList.refundRefused.splitPartial',
  PAYMENT_REFUND_MULTI_TARGET_PARTIAL_UNSUPPORTED: 'paymentsList.refundRefused.multiTargetPartial',
  PAYMENT_REFUND_PREVIOUS_BALANCE_UNSUPPORTED: 'paymentsList.refundRefused.previousBalance',
  REFUND_ADJUSTMENT_SINGLE_INVOICE_ONLY: 'paymentsList.refundRefused.singleInvoiceOnly',
  INVOICE_NOT_ADJUSTABLE: 'paymentsList.refundRefused.notAdjustable',
  CHARGE_ADJUSTMENTS_DISABLED: 'paymentsList.refundRefused.adjustmentsDisabled',
  APPROVER_REQUIRED: 'paymentsList.refundRefused.approverRequired',
  REFUND_REQUEST_EXCEEDS_REFUNDABLE: 'paymentsList.refundRefused.requestExceeds',
  INVALID_REFUND_TARGET: 'paymentsList.refundRefused.invalidTarget',
}

/** What the server says is left to give back: a direct refund names it refundableAmount, a request refundable. */
export function refusalAmountOf(params: unknown): number | null {
  const p = (params ?? {}) as { refundableAmount?: unknown; refundable?: unknown }
  if (typeof p.refundableAmount === 'number') return p.refundableAmount
  if (typeof p.refundable === 'number') return p.refundable
  return null
}

/** What is left to give back: the amount less completed refunds. */
export function refundableOf(payment: Pick<Payment, 'amount' | 'refunds'>): number {
  const refunded = (payment.refunds ?? [])
    .filter((r) => r.status === 'completed')
    .reduce((sum, r) => sum + r.amount, 0)
  return Math.max(0, roundMoney(payment.amount - refunded))
}

/** The invoices a payment paid, with what it paid to each (a previous balance cannot be asked back). */
export function refundTargetsOf(payment: Payment): RefundTarget[] {
  const rows = paymentShareRows(payment)
  return rows.flatMap((r) =>
    r.kind === 'invoice' && r.invoiceId
      ? [{ invoiceId: r.invoiceId, label: r.invoiceNumber ?? (rows.length === 1 ? payment.invoiceNumber : null) ?? r.invoiceId, amount: r.amount }]
      : [],
  )
}
