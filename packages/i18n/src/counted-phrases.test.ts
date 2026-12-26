/**
 * A phrase that counts something needs its singular ("1 student", not
 * "1 students"). i18next picks it from `count`: `key_one`, else the base key
 * when there is a `key_other`. This finds counted phrases that have neither,
 * from the English text: a number placeholder followed by a plural noun or a
 * plural verb. Nepali is held to the same keys by locale-parity.test.ts.
 */
import { describe, it, expect, beforeAll } from 'vitest'
import { initI18n, i18n, SUPPORTED_LANGUAGES, NAMESPACES } from './config'
import { I18N_RESOURCES } from './resources'
import waiting from './counted-phrases.waiting.json'

const NUMBER_NAMES =
  'count|n|num|total|value|days|students|minutes|classrooms|schools|seats|lines|blanks|slots|target|placed|left|enrolled|size|marked|taken'
const NOUNS =
  'students|classes|classrooms|days|invoices|payments|families|children|subjects|marks|exams|teachers|periods|weeks|months|years|hours|minutes|rows|files|errors|items|people|parents|guardians|seats|rooms|notices|messages|requests|fees|routes|stops|events|holidays|grades|courses|assignments|results|records|changes|problems|schools|terms|sections|refunds|receipts|cards|documents|letters|copies|pages|entries|accounts|lines|sessions|roles|units|lessons|topics|questions|replies|drafts|duplicates|columns|logins|PDFs'
/** "{{count}} students", "{{total}} unpaid school invoices". */
const PLURAL_NOUN = new RegExp(`\\{\\{\\s*(?:${NUMBER_NAMES})(?:\\s*,[^}]*)?\\}\\}\\s+(?:[a-z’'-]+\\s+){0,2}?(?:${NOUNS})\\b`, 'i')
/** "{{count}} already have it", "{{n}} more are approved". */
const PLURAL_VERB = /\{\{\s*(?:count|n)(?:\s*,[^}]*)?\}\}\s+(?:(?:more|already)\s+)?(?:are|were|have|need)\b/

const isCounted = (text: string) => PLURAL_NOUN.test(text) || PLURAL_VERB.test(text)

const NO_SINGULAR_YET = new Set(Object.values(waiting).flat())

function leaves(node: unknown, prefix = ''): Array<[string, string]> {
  if (typeof node === 'string') return [[prefix, node]]
  if (node == null || typeof node !== 'object') return []
  return Object.entries(node).flatMap(([k, v]) => leaves(v, prefix ? `${prefix}.${k}` : k))
}

describe('counted phrases', () => {
  beforeAll(() => {
    initI18n()
  })

  it('tells a counted phrase from one that reads the same for any number', () => {
    expect(['{{count}} students', '{{total}} unpaid school invoices', '{{count}} already have it'].every(isCounted)).toBe(true)
    expect(['{{count}} selected', 'Year {{year}} holidays', 'Keep it under {{max}} characters'].some(isCounted)).toBe(false)
  })

  it('has a singular for every counted phrase', () => {
    const missing = NAMESPACES.flatMap((ns) => {
      const strings = new Map(leaves(I18N_RESOURCES.en[ns]))
      return [...strings]
        .filter(([key, text]) => !/_(one|other)$/.test(key) && isCounted(text))
        .filter(([key]) => !strings.has(`${key}_one`) && !strings.has(`${key}_other`))
        .map(([key]) => `${ns}:${key}`)
        .filter((id) => !NO_SINGULAR_YET.has(id))
    })
    expect(missing).toEqual([])
  })

  for (const lng of SUPPORTED_LANGUAGES) {
    it(`${lng}: every _one string is what a count of 1 renders`, () => {
      for (const ns of NAMESPACES) {
        for (const [key, text] of leaves(I18N_RESOURCES[lng][ns])) {
          if (!key.endsWith('_one')) continue
          const rendered = i18n.t(key.slice(0, -'_one'.length), { ns, lng, count: 1 })
          const expected = text.replace(/\{\{count\}\}/g, '1').replace(/\{\{count, number\}\}/g, new Intl.NumberFormat(lng).format(1))
          expect(rendered, `${lng}/${ns}:${key}`).toBe(expected)
        }
      }
    })
  }
})
