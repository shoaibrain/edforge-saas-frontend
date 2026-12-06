/**
 * Pure validation for the Record Payment drawer. Mirrors the backend
 * recordManualPaymentSchema constraints (gateway enum, positive amount,
 * 10M cap) plus the client-side overpayment block.
 */

import { isFuturePaidDate } from '../../../utils/school-date'
import { referenceRequired, type ManualMethod } from '../../../lib/finance/manual-methods'

/** cash | bank_transfer | cheque, and the Nepal wallets on PABSON schools (FIT-6). */
export type ManualPaymentGateway = ManualMethod

/** Backend zod cap: z.number().positive().max(10_000_000). */
export const MANUAL_PAYMENT_MAX = 10_000_000

export interface RecordPaymentDraft {
  /** Amount parsed from the input, to the paisa (0 when empty/invalid). */
  amount: number
  /** The invoice's current amount due. */
  amountDue: number
  gateway: ManualPaymentGateway
  /** Transaction reference — required for a bank transfer or cheque; optional for a wallet. */
  reference: string
  /** ISO paid date and the school's today; a later paid date is refused. */
  paidDate?: string
  schoolToday?: string
}

export type RecordPaymentValidationError =
  | 'amount_required'
  | 'overpayment'
  | 'over_cap'
  | 'reference_required'
  | 'paid_date_required'
  | 'paid_date_future'

export function validateRecordPayment(
  draft: RecordPaymentDraft
): RecordPaymentValidationError | null {
  if (!Number.isFinite(draft.amount) || draft.amount <= 0) return 'amount_required'
  if (draft.amount > MANUAL_PAYMENT_MAX) return 'over_cap'
  if (draft.amount > draft.amountDue) return 'overpayment'
  if (referenceRequired(draft.gateway) && draft.reference.trim().length === 0) {
    return 'reference_required'
  }
  if (draft.paidDate !== undefined && draft.paidDate.trim() === '') return 'paid_date_required'
  if (draft.paidDate && draft.schoolToday && isFuturePaidDate(draft.paidDate, draft.schoolToday)) {
    return 'paid_date_future'
  }
  return null
}
