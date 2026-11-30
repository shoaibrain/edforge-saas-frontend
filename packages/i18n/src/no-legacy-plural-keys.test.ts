/**
 * i18next 25 ignores the v3 `key_plural` suffix without any warning, so a
 * newly added `_plural` key would silently render its singular for every
 * count. Plurals are `key_one` / `key_other`.
 */
import { describe, it, expect } from 'vitest'
import { NAMESPACES, SUPPORTED_LANGUAGES } from './config'
import { I18N_RESOURCES } from './resources'

function legacyPluralKeys(node: unknown, prefix = ''): string[] {
  if (node == null || typeof node !== 'object') return []
  return Object.entries(node).flatMap(([key, value]) => {
    const path = prefix ? `${prefix}.${key}` : key
    return [...(key.endsWith('_plural') ? [path] : []), ...legacyPluralKeys(value, path)]
  })
}

describe('locale files use CLDR plural suffixes', () => {
  it('finds a legacy _plural key, nested or not', () => {
    expect(
      legacyPluralKeys({ a: 'x', a_plural: 'xs', group: { b: 'y', b_plural: 'ys', b_other: 'ys' } }),
    ).toEqual(['a_plural', 'group.b_plural'])
  })

  for (const lng of SUPPORTED_LANGUAGES) {
    for (const ns of NAMESPACES) {
      it(`${lng}/${ns} has no _plural keys`, () => {
        expect(legacyPluralKeys(I18N_RESOURCES[lng][ns])).toEqual([])
      })
    }
  }
})
