/** The short words and grade order the Finance phone lists share with the desktop ones. */
import { compareGrades } from '../components/billing/generate-invoice/selection'
import { isWalletMethod, paymentMethod, type PaymentMethod } from './finance'

type T = (key: string, options?: Record<string, unknown>) => string

// ---------------------------------------------------------------------------
// Payments
// ---------------------------------------------------------------------------

const METHOD_LABEL: Record<PaymentMethod, string> = { cash: 'cash', bank_transfer: 'bank', cheque: 'cheque', online: 'online' }

/**
 * How a payment was made, in the phone's short words (Cash, Bank, Cheque,
 * Online). A wallet recorded at the counter (FIT-6) shows its own name
 * (eSewa, FonePay QR, …).
 */
export function phoneMethodLabel(t: T, gateway: string): string {
  const g = gateway.toLowerCase()
  if (isWalletMethod(g)) return t(`gateway.${g}`)
  return t(`phoneLists.payments.${METHOD_LABEL[paymentMethod(gateway)]}`)
}

// ---------------------------------------------------------------------------
// Accounts
// ---------------------------------------------------------------------------

/** The finance grade order (S3-13), so the phone lists match the desktop ones. */
export const byGrade = compareGrades
