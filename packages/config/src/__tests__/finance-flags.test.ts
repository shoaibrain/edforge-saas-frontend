import { describe, it, expect } from 'vitest'
import { FINANCE_UI_FLAGS, isFinanceFlagOn, withFinanceFlagOverrides } from '../finance-flags'
import { tenantHash } from '../tenant-hash'

describe('finance flag allowlist', () => {
  it('is internal-only until the tenant list names a school', () => {
    expect(Object.values(FINANCE_UI_FLAGS).every((v) => v === 'internal' || v === 'sample')).toBe(true)
    expect(isFinanceFlagOn('finS5Contracts', 't-1', [])).toBe(false)
    expect(isFinanceFlagOn('finS5Contracts', 't-1', [tenantHash('t-1')])).toBe(true)
    expect(isFinanceFlagOn('finS5Contracts', 't-2', [tenantHash('t-1')])).toBe(false)
    expect(isFinanceFlagOn('finCheques', 't-1', [tenantHash('t-1')])).toBe(false) // the server answers no cheques switch yet
    expect(isFinanceFlagOn('finCheques', 't-1', [tenantHash('t-1')], FINANCE_UI_FLAGS, false, { finCheques: true })).toBe(true)
    expect(isFinanceFlagOn('finCheques', 't-2', [tenantHash('t-1')])).toBe(false)
  })

  it('internal means only the listed tenants', () => {
    const flags = withFinanceFlagOverrides('{"finS5Contracts":"internal","finS6Contracts":"off"}', false)
    expect(isFinanceFlagOn('finS5Contracts', 't-1', [tenantHash('t-1')], flags)).toBe(true)
    expect(isFinanceFlagOn('finS5Contracts', 't-2', [tenantHash('t-1')], flags)).toBe(false)
    expect(isFinanceFlagOn('finS6Contracts', 't-1', [tenantHash('t-1')], flags)).toBe(false)
  })

  it('production and bad overrides are ignored', () => {
    expect(withFinanceFlagOverrides('{"finS5Contracts":"all"}', true)).toBe(FINANCE_UI_FLAGS)
    expect(withFinanceFlagOverrides('not json', false)).toBe(FINANCE_UI_FLAGS)
    expect(withFinanceFlagOverrides('{"nope":"all","finS5Contracts":"maybe"}', false).finS5Contracts).toBe('internal')
  })
})
