import { describe, expect, it } from 'vitest'
import { defaultParseSearch, defaultStringifySearch } from '@tanstack/react-router'
import { parseClassroomsSearch } from './classrooms-search'

const ID = '0b6f5f6e-6d0a-4b8c-9d43-6f1e2a3b4c5d'

describe('parseClassroomsSearch', () => {
  it('round-trips the list view state', () => {
    const search = { view: 'list', group: 'grade', grade: '5', focus: 'full', sel: ID, year: 'y-2083' }
    expect(parseClassroomsSearch(search)).toEqual({ tab: undefined, ...search })
  })

  it('keeps a numeric grade from the URL, quoted or not (S-8)', () => {
    expect(parseClassroomsSearch(defaultParseSearch(defaultStringifySearch({ grade: '6' }))).grade).toBe('6')
    expect(parseClassroomsSearch(defaultParseSearch('?grade=6')).grade).toBe('6')
    expect(parseClassroomsSearch(defaultParseSearch('?grade=UKG')).grade).toBe('UKG')
  })

  it('lands old overview links on the Classrooms tab', () => {
    expect(parseClassroomsSearch({ tab: 'overview' }).tab).toBeUndefined()
    expect(parseClassroomsSearch({ tab: 'my-classes' }).tab).toBeUndefined()
    expect(parseClassroomsSearch({ tab: 'gradebook' }).tab).toBe('gradebook')
  })

  it('drops values that do not parse', () => {
    expect(parseClassroomsSearch({ view: 'grid', group: 'teacher', focus: 'half', sel: 'nope' })).toEqual({
      tab: undefined,
      view: undefined,
      group: undefined,
      grade: undefined,
      focus: undefined,
      sel: undefined,
      year: undefined,
    })
  })
})
