import { describe, it, expect } from 'vitest'
import { FINANCE_UI_FLAGS, isFinanceFlagOn, withFinanceFlagOverrides } from '../finance-flags'

describe('finance flag allowlist', () => {
  it('is internal-only, and only when the server says the tenant is internal', () => {
    expect(Object.values(FINANCE_UI_FLAGS).every((v) => v === 'internal')).toBe(true)
    expect(isFinanceFlagOn('finS5Contracts', true)).toBe(true)
    expect(isFinanceFlagOn('finS5Contracts', false)).toBe(false)
    expect(isFinanceFlagOn('finS5Contracts', null)).toBe(false)
    expect(isFinanceFlagOn('finS5Contracts', undefined)).toBe(false)
  })

  it('off stays off for an internal tenant; all is on for everyone', () => {
    const flags = withFinanceFlagOverrides('{"finS5Contracts":"all","finS6Contracts":"off"}', false)
    expect(isFinanceFlagOn('finS5Contracts', false, flags)).toBe(true)
    expect(isFinanceFlagOn('finS6Contracts', true, flags)).toBe(false)
  })

  it('production and bad overrides are ignored', () => {
    expect(withFinanceFlagOverrides('{"finS5Contracts":"all"}', true)).toBe(FINANCE_UI_FLAGS)
    expect(withFinanceFlagOverrides('not json', false)).toBe(FINANCE_UI_FLAGS)
    expect(withFinanceFlagOverrides('{"nope":"all","finS5Contracts":"maybe"}', false).finS5Contracts).toBe('internal')
  })
})
