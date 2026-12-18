import { describe, it, expect } from 'vitest'
import en from '../../../../../packages/i18n/src/locales/en/payments.json'
import ne from '../../../../../packages/i18n/src/locales/ne/payments.json'
import { FINANCE_ERROR_KEYS, cancelRefusal, chequeClearanceRefusal, currencyRefusal, financeErrorMessage, paidDateRefusal } from '../finance-error-messages'

const refusal = (code: string) => Object.assign(new Error('x'), { response: { status: 400, data: { code, message: 'raw' } } })
const lookup = (bundle: unknown, key: string): unknown =>
  key.split('.').reduce<unknown>((node, part) => (node as Record<string, unknown> | undefined)?.[part], bundle)

describe('finance error messages', () => {
  it('maps every Sprint 2 backend code it lists to its message key', () => {
    const t = (k: string) => `T:${k}`
    expect(financeErrorMessage(refusal('INVOICE_HAS_PAYMENTS'), t)).toBe('T:financeErrors.invoiceHasPayments')
    expect(financeErrorMessage(refusal('BILLED_BEFORE_JOINING'), t)).toBe('T:financeErrors.billedBeforeJoining')
    expect(financeErrorMessage(refusal('IDENTITY_UNAVAILABLE'), t)).toBe('T:financeErrors.identityUnavailable')
  })

  it("reads the school-currency refusals (#2212) in plain words", () => {
    const t = (k: string) => `T:${k}`
    const unknown = Object.assign(new Error('x'), { response: { status: 503, data: { code: 'TENANT_CURRENCY_UNKNOWN', message: 'raw' } } })
    expect(financeErrorMessage(unknown, t)).toBe('T:financeErrors.tenantCurrencyUnknown')
    expect(financeErrorMessage(refusal('TENANT_CURRENCY_MISMATCH'), t)).toBe('T:financeErrors.tenantCurrencyMismatch')
    expect(financeErrorMessage(refusal('PAYMENT_CURRENCY_MISMATCH'), t)).toBe('T:financeErrors.paymentCurrencyMismatch')
    expect(currencyRefusal(refusal('PAYMENT_CURRENCY_MISMATCH'), t)).toBe('T:financeErrors.paymentCurrencyMismatch')
    expect(currencyRefusal(refusal('INVOICE_HAS_PAYMENTS'), t)).toBeNull()
  })

  it('a refused cheque clearance (#1505) reads in plain words, in English and Nepali', () => {
    const at = (status: number, code?: string) => Object.assign(new Error('x'), { response: { status, data: { code, message: 'raw' } } })
    const cases: Array<[Error, string]> = [
      [at(409, 'CHEQUE_ALREADY_SETTLED'), 'financeErrors.chequeAlreadySettled'],
      [at(400, 'PAYMENT_NOT_A_CHEQUE'), 'financeErrors.paymentNotACheque'],
      [at(404, 'FEATURE_DISABLED'), 'financeErrors.chequeClearance.off'],
      [at(400, 'PAYMENT_VOID_NOT_COMPLETED'), 'financeErrors.chequeClearance.notCompleted'],
      [at(403), 'financeErrors.chequeClearance.notAllowed'],
      [at(404, 'PAYMENT_NOT_FOUND'), 'financeErrors.chequeClearance.gone'],
      [at(409, 'CONCURRENT_UPDATE'), 'financeErrors.chequeClearance.changed'],
      [new Error('network'), 'financeErrors.chequeClearance.failed'],
    ]
    for (const [err, key] of cases) {
      expect(chequeClearanceRefusal(err, (k) => k)).toBe(key)
      expect(typeof lookup(en, key)).toBe('string')
      expect(typeof lookup(ne, key)).toBe('string')
    }
  })

  it('leaves an unlisted code, or no code, to the server message', () => {
    expect(financeErrorMessage(refusal('SOMETHING_ELSE'), (k) => k)).toBeNull()
    expect(financeErrorMessage(new Error('network'), (k) => k)).toBeNull()
  })

  it.each(Object.entries(FINANCE_ERROR_KEYS))('%s has a message in English and Nepali', (_code, key) => {
    expect(typeof lookup(en, key)).toBe('string')
    expect(typeof lookup(ne, key)).toBe('string')
  })

  it('maps the Sprint 4/5 codes (backend finance-errors.ts + idempotency interceptor)', () => {
    const t = (k: string) => k
    const codes = [
      'FEE_STRUCTURE_NOT_BILLABLE', 'IDEMPOTENCY_KEY_REQUIRED', 'IDEMPOTENCY_KEY_REUSED', 'IDEMPOTENCY_REQUEST_COMMITTED',
      'STATUS_CHANGE_REASON_REQUIRED', 'APPROVER_REQUIRED', 'REFUND_ADJUSTMENT_SINGLE_INVOICE_ONLY',
      'CHARGE_ADJUSTMENTS_DISABLED', 'ADJUSTMENT_EXCEEDS_AMOUNT_DUE', 'INVOICE_NOT_ADJUSTABLE', 'CREDIT_NOTE_NOT_ACTIVE',
      'CREDIT_NOTE_BALANCE_EXCEEDED', 'CREDIT_NOTE_STUDENT_MISMATCH', 'CREDIT_NOTE_CURRENCY_MISMATCH',
      'CREDIT_NOTE_NOT_EFFECTIVE', 'CREDIT_NOTE_EXPIRED', 'CREDIT_NOTE_TYPE_NOT_APPLICABLE', 'TRANSACTION_TOO_LARGE',
      'INVALID_CURSOR', 'PAYMENT_PAID_DATE_BEFORE_OPENING_AS_OF',
    ]
    for (const code of codes) expect(financeErrorMessage(refusal(code), t)).toMatch(/^financeErrors\./)
    expect(FINANCE_ERROR_KEYS).not.toHaveProperty('WRITE_OFF_APPROVER_REQUIRED')
  })

  it.each(['write_off', 'cancel_overdue', 'charge_adjustment', 'price_reduced_refund', 'credit_note_create', 'reversal_on_written_off'])(
    'APPROVER_REQUIRED for %s names the concession, in English and Nepali',
    (action) => {
      const err = Object.assign(new Error('x'), { response: { status: 403, data: { code: 'APPROVER_REQUIRED', params: { action } } } })
      const key = financeErrorMessage(err, (k) => k)
      expect(key).toBe(`financeErrors.approverRequiredFor.${action}`)
      expect(typeof lookup(en, key!)).toBe('string')
      expect(typeof lookup(ne, key!)).toBe('string')
    },
  )

  it('APPROVER_REQUIRED with an unknown action falls back to the general message', () => {
    const err = Object.assign(new Error('x'), { response: { status: 403, data: { code: 'APPROVER_REQUIRED', params: { action: 'new_thing' } } } })
    expect(financeErrorMessage(err, (k) => k)).toBe('financeErrors.approverRequired')
  })

  it('the payment forms translate only the paid-date refusal', () => {
    expect(paidDateRefusal(refusal('PAYMENT_PAID_DATE_BEFORE_OPENING_AS_OF'), (k) => k)).toBe('financeErrors.paymentPaidDateBeforeOpeningAsOf')
    expect(paidDateRefusal(refusal('IDEMPOTENCY_KEY_REUSED'), (k) => k)).toBeNull()
  })

  it('a refused cancel reads in plain words for every documented refusal, in English and Nepali', () => {
    const envelope = (status: number, code?: string) => Object.assign(new Error('x'), { response: { status, data: { statusCode: status, errorCode: 'X', ...(code ? { code } : {}), message: 'raw' } } })
    const cases: [unknown, string][] = [
      [envelope(409, 'INVOICE_HAS_PAYMENTS'), 'financeErrors.invoiceHasPayments'],
      [envelope(403, 'APPROVER_REQUIRED'), 'financeErrors.approverRequired'],
      [envelope(400, 'INVOICE_STATUS_TRANSITION'), 'financeErrors.cancelRefused.statusChanged'],
      [envelope(500, 'ACCOUNT_MISSING_FOR_POSTED_INVOICE'), 'financeErrors.cancelRefused.accountMissing'],
      [envelope(403, 'FINANCE_STAFF_REQUIRED'), 'financeErrors.cancelRefused.notAllowed'],
      [envelope(404), 'financeErrors.cancelRefused.gone'],
      [envelope(409, 'CONCURRENT_UPDATE'), 'financeErrors.cancelRefused.changed'],
      [new Error('network'), 'financeErrors.cancelRefused.failed'],
    ]
    for (const [err, key] of cases) {
      expect(cancelRefusal(err, (k) => k)).toBe(key)
      expect(typeof lookup(en, key)).toBe('string')
      expect(typeof lookup(ne, key)).toBe('string')
    }
  })
})
