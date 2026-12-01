/**
 * Plural forms resolve through i18next, for every plural key in every
 * namespace and language.
 *
 * The locales used i18next v3's `key_plural` suffix. i18next 25 only knows the
 * CLDR suffixes (`key_one`, `key_other`) and ignored `_plural`, so a count of
 * 607 rendered the singular: "607 student". English and Nepali both have the
 * plural categories `one` and `other`; `key_one`, else the base key, serves
 * `one`.
 */
import { describe, it, expect, beforeAll } from 'vitest'
import { initI18n, i18n, SUPPORTED_LANGUAGES, NAMESPACES } from './config'

function leaves(node: unknown, prefix = ''): Array<[string, string]> {
  if (typeof node === 'string') return [[prefix, node]]
  if (node == null || typeof node !== 'object') return []
  return Object.entries(node).flatMap(([k, v]) => leaves(v, prefix ? `${prefix}.${k}` : k))
}

/** `{{count}}` as written; `{{count, number}}` in the language's own digits (१, २ in Nepali). */
const withCount = (template: string, count: number, lng: string) =>
  template.replace(/\{\{count\}\}/g, String(count)).replace(/\{\{count, number\}\}/g, new Intl.NumberFormat(lng).format(count))

describe('plural keys', () => {
  beforeAll(() => {
    initI18n()
  })

  for (const lng of SUPPORTED_LANGUAGES) {
    for (const ns of NAMESPACES) {
      it(`${lng}/${ns}: a count of 1 renders the base string and 2 renders the _other string`, () => {
        const strings = new Map(leaves(i18n.getResourceBundle(lng, ns)))
        const plurals = [...strings.keys()].filter((k) => k.endsWith('_other'))

        for (const pluralKey of plurals) {
          const base = pluralKey.slice(0, -'_other'.length)
          const singular = strings.get(`${base}_one`) ?? strings.get(base)
          expect(singular, `${lng}/${ns}:${base} has no singular`).toBeDefined()
          expect(i18n.t(base, { ns, lng, count: 1 })).toBe(withCount(singular!, 1, lng))
          expect(i18n.t(base, { ns, lng, count: 2 })).toBe(withCount(strings.get(pluralKey)!, 2, lng))
        }
      })
    }
  }

  it('renders the batch student count as a plural at the pilot school size', () => {
    i18n.changeLanguage('en')
    expect(i18n.t('generateInvoices.batch.students', { ns: 'payments', count: 607 })).toMatch(/607 students/)
    expect(i18n.t('generateInvoices.batch.students', { ns: 'payments', count: 1 })).toMatch(/1 student\b(?!s)/)
  })
})
