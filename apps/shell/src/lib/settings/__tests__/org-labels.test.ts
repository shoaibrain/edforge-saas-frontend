import { describe, expect, it } from 'vitest'
import en from '../../../../../../packages/i18n/src/locales/en/settings.json'
import ne from '../../../../../../packages/i18n/src/locales/ne/settings.json'
import { orgLabelKeys } from '../org-labels'

const at = (dict: unknown, key: string) => key.split('.').reduce<unknown>((o, k) => (o as Record<string, unknown> | undefined)?.[k], dict)

describe('orgLabelKeys', () => {
  it('PABSON reads Education authority, District and Group (N1 default)', () => {
    const keys = orgLabelKeys(true)
    expect(at(en, keys.authority)).toBe('Education authority')
    expect(at(en, keys.local)).toBe('District')
    expect(at(en, keys.group)).toBe('Group')
  })

  it('GENERIC keeps the Ed-Fi words', () => {
    const keys = orgLabelKeys(false)
    expect(at(en, keys.authority)).toBe('State education agency')
    expect(at(en, keys.local)).toBe('Local education agency')
    expect(at(en, keys.group)).toBe('Network')
  })

  it('has every label in English and Nepali', () => {
    for (const isPabson of [true, false]) {
      for (const key of Object.values(orgLabelKeys(isPabson))) {
        expect(at(en, key), key).toBeTruthy()
        expect(at(ne, key), key).toBeTruthy()
      }
    }
  })
})
