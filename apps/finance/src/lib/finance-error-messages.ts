/**
 * Plain-language messages for the finance domain error codes the backend
 * returns in `response.data.code` (finance-errors.ts). Only codes listed
 * here are translated; any other refusal shows the server's own message.
 */
import { extractApiErrorCode } from './api-validation-errors'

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
}

/** The translated message for a known finance error code, else null. */
export function financeErrorMessage(err: unknown, t: (key: string) => string): string | null {
  const code = extractApiErrorCode(err)
  const key = code ? FINANCE_ERROR_KEYS[code] : undefined
  return key ? t(key) : null
}
