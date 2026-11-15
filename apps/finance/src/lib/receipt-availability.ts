import type { PaymentStatus } from '@edforge/types'

/**
 * Statuses whose payment has a receipt: completed, and also voided
 * (`cancelled`) or refunded, whose receipt shows that state (Sprint 11
 * Phase 2). Pending and failed payments never had one.
 */
export function hasReceiptStatus(status: PaymentStatus | string): boolean {
  return status === 'completed' || status === 'cancelled' || status === 'refunded' || status === 'partially_refunded'
}

/** A payment with a receipt to view and download. */
export function hasViewableReceipt(payment: { status: PaymentStatus; receiptNumber?: string | null }): boolean {
  return !!payment.receiptNumber && hasReceiptStatus(payment.status)
}
