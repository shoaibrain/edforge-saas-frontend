import { describe, expect, it } from 'vitest'
import { defaultParseSearch, defaultStringifySearch } from '@tanstack/react-router'
import { parseClassroomsSearch } from './classrooms-search'

const ID = '0b6f5f6e-6d0a-4b8c-9d43-6f1e2a3b4c5d'

describe('parseClassroomsSearch', () => {
  it('round-trips the Classes table state', () => {
    const search = { q: '7 b', today: 'not', grade: '7', view: 'cards', open: ID }
    expect(parseClassroomsSearch(search)).toEqual(search)
  })

  it('keeps a numeric grade from the URL, quoted or not (S-8)', () => {
    expect(parseClassroomsSearch(defaultParseSearch(defaultStringifySearch({ grade: '6' }))).grade).toBe('6')
    expect(parseClassroomsSearch(defaultParseSearch('?grade=6')).grade).toBe('6')
    expect(parseClassroomsSearch(defaultParseSearch('?grade=UKG')).grade).toBe('UKG')
  })

  it('keeps grading policies and the monthly report reachable without a tab strip', () => {
    expect(parseClassroomsSearch({ tab: 'policies', mode: 'edit', policy: 'p-1' })).toEqual({ tab: 'policies', mode: 'edit', policy: 'p-1' })
    expect(parseClassroomsSearch({ tab: 'attendance', mode: 'report', month: '2026-12' })).toEqual({ tab: 'attendance', mode: 'report', month: '2026-12' })
  })

  it('lands old gradebook and overview links on the list', () => {
    expect(parseClassroomsSearch({ tab: 'gradebook' }).tab).toBeUndefined()
    expect(parseClassroomsSearch({ tab: 'overview' }).tab).toBeUndefined()
  })

  it('drops values that do not parse', () => {
    expect(parseClassroomsSearch({ view: 'grid', today: 'not_marked', open: 'nope', sort: 'grade' })).toEqual({})
  })
})
