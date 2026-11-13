import type { Payment } from '@edforge/types'

/** The server lowers the charge only for a payment made against one invoice. */
export function canReducePrice(payment: Pick<Payment, 'invoiceId' | 'applications'>): boolean {
  return !!payment.invoiceId && !(payment.applications ?? []).some((a) => a.targetType === 'opening_balance')
}
