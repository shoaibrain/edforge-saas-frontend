import { describe, it, expect } from 'vitest'
import { renderHook } from '@testing-library/react'
import type { ResolvedSettings } from '@edforge/config/resolved-settings'
import { SYSTEM_DEFAULTS } from '@edforge/config/resolved-settings'
import { useCurrency } from './use-currency'

const money = (settings: ResolvedSettings) => renderHook(() => useCurrency(settings, { bareWhenUnknown: true })).result.current

describe('money while the school currency is not known', () => {
  it('is a figure alone, never a guessed symbol', () => {
    expect(money(SYSTEM_DEFAULTS).format(5100)).toBe('5,100.00')
    expect(money(SYSTEM_DEFAULTS).formatWhole(5100)).toBe('5,100')
  })

  it('names the currency once the school has said it', () => {
    expect(money({ ...SYSTEM_DEFAULTS, currency: 'NPR', currencyConfigured: true }).formatWhole(5100)).toBe('NPR 5,100')
  })
})
