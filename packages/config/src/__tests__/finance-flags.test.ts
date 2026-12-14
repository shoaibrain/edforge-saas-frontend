import { describe, it, expect } from 'vitest'
import { FINANCE_UI_FLAGS, isFinanceFlagOn, withFinanceFlagOverrides } from '../finance-flags'

describe('finance flag allowlist', () => {
  it('starts with every flag off', () => {
    expect(Object.values(FINANCE_UI_FLAGS).every((v) => v === 'off')).toBe(true)
    expect(isFinanceFlagOn('finS5Contracts', 't-1', ['t-1'])).toBe(false)
  })

  it('internal means only the listed tenants', () => {
    const flags = withFinanceFlagOverrides('{"finS5Contracts":"internal"}', false)
    expect(isFinanceFlagOn('finS5Contracts', 't-1', ['t-1'], flags)).toBe(true)
    expect(isFinanceFlagOn('finS5Contracts', 't-2', ['t-1'], flags)).toBe(false)
    expect(isFinanceFlagOn('finS6Contracts', 't-1', ['t-1'], flags)).toBe(false)
  })

  it('production and bad overrides are ignored', () => {
    expect(withFinanceFlagOverrides('{"finS5Contracts":"all"}', true)).toBe(FINANCE_UI_FLAGS)
    expect(withFinanceFlagOverrides('not json', false)).toBe(FINANCE_UI_FLAGS)
    expect(withFinanceFlagOverrides('{"nope":"all","finS5Contracts":"maybe"}', false).finS5Contracts).toBe('off')
  })
})
