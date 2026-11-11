/**
 * Pure validation for the Record Payment drawer. Mirrors the backend
 * recordManualPaymentSchema constraints (gateway enum, positive amount,
 * 10M cap) plus the client-side overpayment block.
 */

export type ManualPaymentGateway = 'cash' | 'bank_transfer' | 'cheque'

/** Backend zod cap: z.number().positive().max(10_000_000). */
export const MANUAL_PAYMENT_MAX = 10_000_000

export interface RecordPaymentDraft {
  /** Amount parsed from the input, to the paisa (0 when empty/invalid). */
  amount: number
  /** The invoice's current amount due. */
  amountDue: number
  gateway: ManualPaymentGateway
  /** Transaction reference — required for non-cash gateways. */
  reference: string
}

export type RecordPaymentValidationError =
  | 'amount_required'
  | 'overpayment'
  | 'over_cap'
  | 'reference_required'

export function validateRecordPayment(
  draft: RecordPaymentDraft
): RecordPaymentValidationError | null {
  if (!Number.isFinite(draft.amount) || draft.amount <= 0) return 'amount_required'
  if (draft.amount > MANUAL_PAYMENT_MAX) return 'over_cap'
  if (draft.amount > draft.amountDue) return 'overpayment'
  if (draft.gateway !== 'cash' && draft.reference.trim().length === 0) {
    return 'reference_required'
  }
  return null
}

/**
 * What the amount field accepts as the operator types: digits and one
 * decimal point with at most two places. Fees and balances carry paisa.
 */
export function sanitizeAmountInput(raw: string): string {
  const cleaned = raw.replace(/[^0-9.]/g, '')
  const dot = cleaned.indexOf('.')
  if (dot < 0) return cleaned
  return cleaned.slice(0, dot + 1) + cleaned.slice(dot + 1).replace(/\./g, '').slice(0, 2)
}

/** The amount the field holds, to the paisa; 0 when empty or not a number. */
export function parseAmountInput(text: string): number {
  const n = Number.parseFloat(text)
  return Number.isFinite(n) ? Math.round(n * 100) / 100 : 0
}
