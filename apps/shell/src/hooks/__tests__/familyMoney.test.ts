import { describe, expect, it } from 'vitest'
import { familyMoney } from '../familyMoney'

describe('familyMoney', () => {
  it('is in the school’s currency', () => {
    expect(familyMoney({ currency: 'NPR', currencyConfigured: true }, 'USD')(4500)).toContain('NPR')
  })

  it('is in the bills’ currency when the school’s can’t be read', () => {
    expect(familyMoney({ currency: 'USD', currencyConfigured: false }, 'NPR')(4500)).toContain('NPR')
  })

  it('has no symbol when neither is known, never the seed currency', () => {
    expect(familyMoney({ currency: 'USD', currencyConfigured: false })(4500)).toBe('4,500')
    expect(familyMoney({ currency: 'USD', currencyConfigured: false })(-12.5)).toBe('-12.50')
  })
})
