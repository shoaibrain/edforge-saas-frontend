import { describe, expect, it } from 'vitest'
import { currencyEnum } from '@aibrains/shared-types'
import en from '../../../../../../packages/i18n/src/locales/en/settings.json'
import ne from '../../../../../../packages/i18n/src/locales/ne/settings.json'
import { CURRENCIES } from '../workspace-form'

type Bundle = { workspace: { page: { currencies: Record<string, string> } } }

describe('workspace currency choices', () => {
  it('offers exactly the currencies Finance can bill in', () => {
    expect([...CURRENCIES].sort()).toEqual([...currencyEnum.options].sort())
    expect(CURRENCIES).not.toContain('EUR')
  })

  it('names each one in English and Nepali', () => {
    for (const c of CURRENCIES) {
      expect(typeof (en as unknown as Bundle).workspace.page.currencies[c]).toBe('string')
      expect(typeof (ne as unknown as Bundle).workspace.page.currencies[c]).toBe('string')
    }
  })
})
