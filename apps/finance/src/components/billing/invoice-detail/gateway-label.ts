import { methodName } from '../../../lib/finance-words'

type Translate = (key: string, options?: Record<string, unknown>) => string

/** A payment method by its name (F-1); "Payment" when the record names none. */
export function formatPaymentGateway(gateway: string | undefined, t: Translate): string {
  if (!gateway) return t('invoiceDetail.paymentHistory.payment')
  const normalized = gateway.toLowerCase().replace(/[-\s]+/g, '_')
  return methodName(normalized === 'connect_ips' ? 'connectips' : normalized, t)
}
