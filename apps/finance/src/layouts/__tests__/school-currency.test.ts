import { describe, expect, it } from 'vitest'
import { SYSTEM_DEFAULTS } from '@edforge/config/resolved-settings'
import { schoolCurrencyOf } from '../FinanceLayout'

describe('schoolCurrencyOf', () => {
  it("is the school's currency once settings are ready and the school set one", () => {
    expect(schoolCurrencyOf({ ...SYSTEM_DEFAULTS, currency: 'NPR', currencyConfigured: true }, true)).toBe('NPR')
    expect(schoolCurrencyOf({ ...SYSTEM_DEFAULTS, currency: 'USD', currencyConfigured: true }, true)).toBe('USD')
  })

  it('never offers the SYSTEM_DEFAULTS seed for a write', () => {
    expect(schoolCurrencyOf(SYSTEM_DEFAULTS, true)).toBeUndefined()
    expect(schoolCurrencyOf({ ...SYSTEM_DEFAULTS, currency: 'NPR' }, true)).toBeUndefined()
  })

  it('is unknown while settings are still loading', () => {
    expect(schoolCurrencyOf({ ...SYSTEM_DEFAULTS, currency: 'NPR', currencyConfigured: true }, false)).toBeUndefined()
  })

  it('is unknown for a currency the finance service does not take', () => {
    expect(schoolCurrencyOf({ ...SYSTEM_DEFAULTS, currency: 'EUR', currencyConfigured: true }, true)).toBeUndefined()
  })
})
