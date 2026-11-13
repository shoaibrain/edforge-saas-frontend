import { describe, it, expect } from 'vitest'
import en from '../../../../../packages/i18n/src/locales/en/payments.json'
import ne from '../../../../../packages/i18n/src/locales/ne/payments.json'
import { FINANCE_ERROR_KEYS, financeErrorMessage } from '../finance-error-messages'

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

  it('leaves an unlisted code, or no code, to the server message', () => {
    expect(financeErrorMessage(refusal('SOMETHING_ELSE'), (k) => k)).toBeNull()
    expect(financeErrorMessage(new Error('network'), (k) => k)).toBeNull()
  })

  it.each(Object.entries(FINANCE_ERROR_KEYS))('%s has a message in English and Nepali', (_code, key) => {
    expect(typeof lookup(en, key)).toBe('string')
    expect(typeof lookup(ne, key)).toBe('string')
  })
})
