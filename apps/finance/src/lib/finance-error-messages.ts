/**
 * Plain-language messages for the finance domain error codes the backend
 * returns in `response.data.code` (finance-errors.ts). Only codes listed
 * here are translated; any other refusal shows the server's own message.
 */
import { readApiError } from '@edforge/api-client/errors'
import { extractApiErrorBody, extractApiErrorCode } from './api-validation-errors'

export const FINANCE_ERROR_KEYS: Readonly<Record<string, string>> = {
  INVOICE_HAS_PAYMENTS: 'financeErrors.invoiceHasPayments',
  DUPLICATE_INVOICE_NUMBER: 'financeErrors.duplicateInvoiceNumber',
  INVOICE_TOTAL_NEGATIVE: 'financeErrors.invoiceTotalNegative',
  BILLING_PERIOD_REQUIRED: 'financeErrors.billingPeriodRequired',
  DISCOUNT_RULE_TYPE_NOT_SUPPORTED: 'financeErrors.discountRuleTypeNotSupported',
  DISCOUNT_EXCEEDS_LINE: 'financeErrors.discountExceedsLine',
  BILLED_BEFORE_JOINING: 'financeErrors.billedBeforeJoining',
  JOIN_DATE_OUTSIDE_YEAR: 'financeErrors.joinDateOutsideYear',
  BILLING_PERIOD_NOT_MAPPED: 'financeErrors.billingPeriodNotMapped',
  PRO_RATE_LOOKUP_UNAVAILABLE: 'financeErrors.proRateLookupUnavailable',
  STUDENT_NOT_IN_SCHOOL: 'financeErrors.studentNotInSchool',
  IDENTITY_UNAVAILABLE: 'financeErrors.identityUnavailable',
  FEE_STRUCTURE_NOT_BILLABLE: 'financeErrors.feeStructureNotBillable',
  IDEMPOTENCY_KEY_REQUIRED: 'financeErrors.idempotencyKeyRequired',
  IDEMPOTENCY_KEY_REUSED: 'financeErrors.idempotencyKeyReused',
  IDEMPOTENCY_REQUEST_COMMITTED: 'financeErrors.idempotencyRequestCommitted',
  STATUS_CHANGE_REASON_REQUIRED: 'financeErrors.statusChangeReasonRequired',
  APPROVER_REQUIRED: 'financeErrors.approverRequired',
  REFUND_ADJUSTMENT_SINGLE_INVOICE_ONLY: 'financeErrors.refundAdjustmentSingleInvoiceOnly',
  CHARGE_ADJUSTMENTS_DISABLED: 'financeErrors.chargeAdjustmentsDisabled',
  ADJUSTMENT_EXCEEDS_AMOUNT_DUE: 'financeErrors.adjustmentExceedsAmountDue',
  PAYMENT_EXCEEDS_ALLOCATABLE: 'financeErrors.paymentExceedsAllocatable',
  INVOICE_NOT_ADJUSTABLE: 'financeErrors.invoiceNotAdjustable',
  CREDIT_NOTE_NOT_ACTIVE: 'financeErrors.creditNoteNotActive',
  CREDIT_NOTE_BALANCE_EXCEEDED: 'financeErrors.creditNoteBalanceExceeded',
  CREDIT_NOTE_STUDENT_MISMATCH: 'financeErrors.creditNoteStudentMismatch',
  CREDIT_NOTE_CURRENCY_MISMATCH: 'financeErrors.creditNoteCurrencyMismatch',
  CREDIT_NOTE_NOT_EFFECTIVE: 'financeErrors.creditNoteNotEffective',
  CREDIT_NOTE_EXPIRED: 'financeErrors.creditNoteExpired',
  CREDIT_NOTE_TYPE_NOT_APPLICABLE: 'financeErrors.creditNoteTypeNotApplicable',
  TRANSACTION_TOO_LARGE: 'financeErrors.transactionTooLarge',
  INVALID_CURSOR: 'financeErrors.invalidCursor',
  PAYMENT_PAID_DATE_BEFORE_OPENING_AS_OF: 'financeErrors.paymentPaidDateBeforeOpeningAsOf',
  AGREEMENT_OVERRIDE_REASON_REQUIRED: 'financeErrors.agreementOverrideReasonRequired',
  AGREEMENT_ALREADY_PRICED: 'financeErrors.agreementAlreadyPriced',
  FEE_PRICED_BY_AGREEMENT: 'financeErrors.feePricedByAgreement',
  AGREEMENT_ACTIVATION_TENANT_ADMIN_ONLY: 'financeErrors.agreementActivationTenantAdminOnly',
  AGREEMENT_COVERS_TAXED_FEE: 'financeErrors.agreementCoversTaxedFee',
  AGREEMENT_COVERS_DRAFT: 'financeErrors.agreementCoversDraft',
  FEE_NOT_OPT_IN: 'financeErrors.feeNotOptIn',
  FEE_NOT_ASSIGNED: 'financeErrors.feeNotAssigned',
  FEE_ASSIGNMENT_NOT_FOUND: 'financeErrors.feeAssignmentNotFound',
  DRAWER_ALREADY_CLOSED: 'financeErrors.drawerAlreadyClosed',
  DRAWER_DAY_IN_FUTURE: 'financeErrors.drawerDayInFuture',
  AGREEMENT_HAS_OPEN_BALANCE: 'financeErrors.agreementHasOpenBalance',
  AGREEMENT_MISTAKE_AFTER_BILLING: 'financeErrors.agreementMistakeAfterBilling',
  PAID_AHEAD_DECISION_REQUIRED: 'financeErrors.paidAheadDecisionRequired',
  STANDARD_FEES_UNAVAILABLE: 'financeErrors.standardFeesUnavailable',
  ACADEMIC_YEAR_NOT_FOUND: 'financeErrors.academicYearNotFound',
  INVALID_YEAR_COPY: 'financeErrors.invalidYearCopy',
  INVALID_MONTH: 'financeErrors.invalidMonth',
  INVALID_DATE_RANGE: 'financeErrors.invalidDateRange',
  FEE_STRUCTURE_BILLED: 'financeErrors.feeStructureBilled',
  BILLING_HISTORY_TOO_LARGE: 'financeErrors.billingHistoryTooLarge',
  DUE_DATE_REQUIRED: 'financeErrors.dueDateRequired',
  INVALID_TARGET_KIND: 'financeErrors.invalidTargetKind',
  PAYMENT_REFUND_PREVIOUS_BALANCE_UNSUPPORTED: 'financeErrors.refundPreviousBalanceUnsupported',
  TENANT_CURRENCY_UNKNOWN: 'financeErrors.tenantCurrencyUnknown',
  TENANT_CURRENCY_MISMATCH: 'financeErrors.tenantCurrencyMismatch',
  PAYMENT_CURRENCY_MISMATCH: 'financeErrors.paymentCurrencyMismatch',
  CHEQUE_ALREADY_SETTLED: 'financeErrors.chequeAlreadySettled',
  PAYMENT_NOT_A_CHEQUE: 'financeErrors.paymentNotACheque',
}

/** The concession an APPROVER_REQUIRED refusal names in `params.action`. */
const APPROVER_ACTIONS = new Set([
  'write_off',
  'cancel_overdue',
  'charge_adjustment',
  'price_reduced_refund',
  'credit_note_create',
  'reversal_on_written_off',
])

/** The translated message for a known finance error code, else null. */
export function financeErrorMessage(err: unknown, t: (key: string) => string): string | null {
  const code = extractApiErrorCode(err)
  if (code === 'APPROVER_REQUIRED') {
    const action = (extractApiErrorBody(err)?.params as { action?: unknown } | undefined)?.action
    if (typeof action === 'string' && APPROVER_ACTIONS.has(action)) return t(`financeErrors.approverRequiredFor.${action}`)
  }
  const key = code ? FINANCE_ERROR_KEYS[code] : undefined
  return key ? t(key) : null
}

/**
 * The payment forms keep the server's own text for most refusals (their
 * retry wording depends on it); a paid date before the previous balance's
 * as-of date reads better in plain language.
 */
export function paidDateRefusal(err: unknown, t: (key: string) => string): string | null {
  return extractApiErrorCode(err) === 'PAYMENT_PAID_DATE_BEFORE_OPENING_AS_OF' ? financeErrorMessage(err, t) : null
}

const CURRENCY_CODES = new Set(['TENANT_CURRENCY_UNKNOWN', 'TENANT_CURRENCY_MISMATCH', 'PAYMENT_CURRENCY_MISMATCH'])

/** A currency refusal (#2212) in plain words, for forms that otherwise keep the server's text. */
export function currencyRefusal(err: unknown, t: (key: string) => string): string | null {
  return CURRENCY_CODES.has(extractApiErrorCode(err) ?? '') ? financeErrorMessage(err, t) : null
}

/** Why one invoice of a cancel run was not cancelled, in plain words. */
export function cancelRefusal(err: unknown, t: (key: string) => string): string {
  const known = financeErrorMessage(err, t)
  if (known) return known
  const { status, code } = readApiError(err)
  if (code === 'INVOICE_STATUS_TRANSITION') return t('financeErrors.cancelRefused.statusChanged')
  if (code === 'ACCOUNT_MISSING_FOR_POSTED_INVOICE') return t('financeErrors.cancelRefused.accountMissing')
  if (status === 403) return t('financeErrors.cancelRefused.notAllowed')
  if (status === 404) return t('financeErrors.cancelRefused.gone')
  if (status === 409) return t('financeErrors.cancelRefused.changed')
  return t('financeErrors.cancelRefused.failed')
}

/**
 * Why a cheque could not be marked cleared or bounced (#1505), in plain words.
 * FEATURE_DISABLED and a not-completed payment mean something only here.
 */
export function chequeClearanceRefusal(err: unknown, t: (key: string) => string): string {
  const known = financeErrorMessage(err, t)
  if (known) return known
  const { status, code } = readApiError(err)
  if (code === 'FEATURE_DISABLED') return t('financeErrors.chequeClearance.off')
  if (code === 'PAYMENT_VOID_NOT_COMPLETED') return t('financeErrors.chequeClearance.notCompleted')
  if (status === 403) return t('financeErrors.chequeClearance.notAllowed')
  if (status === 404) return t('financeErrors.chequeClearance.gone')
  if (status === 409) return t('financeErrors.chequeClearance.changed')
  return t('financeErrors.chequeClearance.failed')
}
