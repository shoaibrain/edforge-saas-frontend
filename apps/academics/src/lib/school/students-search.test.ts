import { describe, expect, it } from 'vitest'
import { parseStudentsSearch } from './students-search'

describe('parseStudentsSearch', () => {
  it('keeps the kit keys and the sheet filters, reading numbers as text', () => {
    expect(parseStudentsSearch({ q: '  Aarav ', grade: 4, show: 'review', sort: 'name:desc', view: 'cards' })).toMatchObject({ q: 'Aarav', grade: '4', show: 'review', sort: 'name:desc', view: 'cards' })
  })
  it('drops what does not parse, and the retired tabs', () => {
    const out = parseStudentsSearch({ tab: 'families', show: 'x', sel: 'not-a-uuid', class: 'nope', view: 'grid', q: '   ' })
    expect(out).toEqual(Object.fromEntries(Object.keys(out).map((k) => [k, undefined])))
    expect(out).not.toHaveProperty('tab')
  })
  it('drops a search past 100 characters', () => {
    expect(parseStudentsSearch({ q: 'x'.repeat(101) }).q).toBeUndefined()
  })
})
